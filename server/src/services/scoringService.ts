import { prisma } from '../config/db.js';
import { buildFallbackCommentary, generateBallCommentary } from '../ai/commentary.js';
import {
  buildScoreboardSnapshot,
  computeOverAndBall,
  type DismissalType,
  type ExtraType,
  type ScoreboardSnapshot,
} from '../utils/cricket.js';
import { formatBall, type FormattedBall } from './matchService.js';
import { getLeaderboard, scoreOverPredictions } from './predictionService.js';
import { logger } from '../utils/logger.js';

export interface DeliveryInput {
  matchId: string;
  runs: number; // total runs added to team score (including extras)
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  dismissalType: DismissalType;
  batsman: string;
  nonStriker: string | null;
  bowler: string;
  skipAiCommentary?: boolean;
}

export interface RecordedDeliveryResult {
  ball: FormattedBall;
  scoreboard: ScoreboardSnapshot;
  overCompleted: boolean;
  inningsEnded: boolean;
  matchCompleted: boolean;
  scoredPredictionsCount: number;
}

type WsBroadcaster = {
  broadcastBall: (matchId: string, payload: FormattedBall & { scoreboard: ScoreboardSnapshot }) => void;
  broadcastCommentary: (
    matchId: string,
    payload: { seq: number; matchId: string; commentary: string; aiGenerated: boolean }
  ) => void;
  broadcastLeaderboard: (matchId: string, leaderboard: unknown[]) => void;
};

let broadcaster: WsBroadcaster | null = null;

export function registerScoringBroadcaster(b: WsBroadcaster): void {
  broadcaster = b;
}

/**
 * Record a single delivery inside a PostgreSQL transaction:
 * 1. Computes strictly increasing sequence number.
 * 2. Computes legal/illegal over & ball notation.
 * 3. Persists delivery with instant fallback commentary.
 * 4. Scores predictions if the over (or innings) completed.
 * 5. Handles innings transitions and match completion.
 * 6. Broadcasts immediately via WebSocket and schedules async AI commentary.
 */
export async function recordDelivery(input: DeliveryInput): Promise<RecordedDeliveryResult> {
  const txResult = await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: input.matchId } });
    if (!match) {
      throw new Error(`Match "${input.matchId}" not found`);
    }

    const cycle = match.currentCycle;
    const innings = match.currentInnings;

    const [lastBall, cycleBallsBefore] = await Promise.all([
      tx.ball.findFirst({
        where: { matchId: input.matchId },
        orderBy: { seq: 'desc' },
        select: { seq: true },
      }),
      tx.ball.findMany({
        where: { matchId: input.matchId, cycle },
        orderBy: { seq: 'asc' },
      }),
    ]);

    const inningsBallsBefore = cycleBallsBefore.filter((b) => b.innings === innings);
    const legalBallsBefore = inningsBallsBefore.filter((b) => b.isLegal).length;
    const runsBefore = inningsBallsBefore.reduce((sum, b) => sum + b.runs, 0);
    const wicketsBefore = inningsBallsBefore.filter((b) => b.wicket).length;

    const { over, ball, isLegal } = computeOverAndBall(legalBallsBefore, input.extraType);
    const seq = (lastBall?.seq ?? 0) + 1;

    const fallbackCommentary = buildFallbackCommentary({
      innings,
      over,
      ball,
      runs: input.runs,
      extras: input.extras,
      extraType: input.extraType,
      wicket: input.wicket,
      dismissalType: input.dismissalType,
      batsman: input.batsman,
      bowler: input.bowler,
    });

    const created = await tx.ball.create({
      data: {
        matchId: input.matchId,
        cycle,
        seq,
        innings,
        over,
        ball,
        isLegal,
        runs: input.runs,
        extras: input.extras,
        extraType: input.extraType,
        wicket: input.wicket,
        dismissalType: input.dismissalType,
        batsman: input.batsman,
        nonStriker: input.nonStriker,
        bowler: input.bowler,
        commentary: fallbackCommentary,
        aiGenerated: false,
      },
    });

    const legalBallsAfter = legalBallsBefore + (isLegal ? 1 : 0);
    const runsAfter = runsBefore + input.runs;
    const wicketsAfter = wicketsBefore + (input.wicket ? 1 : 0);
    const legalBallsInOverAfter =
      inningsBallsBefore.filter((b) => b.over === over && b.isLegal).length + (isLegal ? 1 : 0);

    const maxLegalBalls = match.oversPerInnings * 6;
    const overCompleted = legalBallsInOverAfter >= 6;
    const targetReached = innings === 2 && match.target !== null && runsAfter >= match.target;
    const inningsEnded = legalBallsAfter >= maxLegalBalls || wicketsAfter >= 10 || targetReached;

    let scoredPredictionsCount = 0;
    if (overCompleted || inningsEnded) {
      scoredPredictionsCount = await scoreOverPredictions(tx, input.matchId, cycle, innings, over);
    }

    let updatedMatch = match;
    let matchCompleted = false;

    if (inningsEnded && innings === 1) {
      updatedMatch = await tx.match.update({
        where: { id: match.id },
        data: {
          currentInnings: 2,
          battingTeam: match.teamB,
          bowlingTeam: match.teamA,
          target: runsAfter + 1,
          status: 'live',
          result: null,
        },
      });
    } else if (inningsEnded && innings === 2) {
      const target = match.target ?? 0;
      let result: string;
      if (runsAfter >= target) {
        const wicketsRemaining = Math.max(0, 10 - wicketsAfter);
        result = `${match.teamB} won by ${wicketsRemaining} wicket${
          wicketsRemaining === 1 ? '' : 's'
        }`;
      } else if (runsAfter === target - 1) {
        result = 'Match tied!';
      } else {
        const runMargin = target - 1 - runsAfter;
        result = `${match.teamA} won by ${runMargin} run${runMargin === 1 ? '' : 's'}`;
      }
      matchCompleted = true;
      updatedMatch = await tx.match.update({
        where: { id: match.id },
        data: {
          status: 'completed',
          result,
        },
      });
    } else if (match.status !== 'live') {
      updatedMatch = await tx.match.update({
        where: { id: match.id },
        data: { status: 'live' },
      });
    }

    const cycleBallsAfter = [...cycleBallsBefore, created];
    const scoreboard = buildScoreboardSnapshot(updatedMatch, cycleBallsAfter, seq);

    return {
      created,
      scoreboard,
      overCompleted,
      inningsEnded,
      matchCompleted,
      scoredPredictionsCount,
    };
  });

  const formattedBall = formatBall(txResult.created);

  // Immediately broadcast the new ball to all connected WebSocket viewers (never blocked by AI)
  if (broadcaster) {
    broadcaster.broadcastBall(input.matchId, {
      ...formattedBall,
      scoreboard: txResult.scoreboard,
    });
  }

  // If predictions were scored, broadcast fresh leaderboard
  if (txResult.scoredPredictionsCount > 0 && broadcaster) {
    getLeaderboard(input.matchId)
      .then((lb) => broadcaster?.broadcastLeaderboard(input.matchId, lb))
      .catch((err) =>
        logger.warn('Failed to broadcast leaderboard update', {
          error: err instanceof Error ? err.message : String(err),
        })
      );
  }

  // Generate AI commentary asynchronously so scoreboard & WS broadcasts stay instant
  if (!input.skipAiCommentary) {
    void (async () => {
      try {
        const ai = await generateBallCommentary({
          innings: formattedBall.innings,
          over: formattedBall.over,
          ball: formattedBall.ball,
          runs: formattedBall.runs,
          extras: formattedBall.extras,
          extraType: formattedBall.extraType,
          wicket: formattedBall.wicket,
          dismissalType: formattedBall.dismissalType,
          batsman: formattedBall.batsman,
          bowler: formattedBall.bowler,
        });

        if (ai.aiGenerated) {
          await prisma.ball.update({
            where: { id: txResult.created.id },
            data: { commentary: ai.commentary, aiGenerated: true },
          });
          broadcaster?.broadcastCommentary(input.matchId, {
            seq: formattedBall.seq,
            matchId: input.matchId,
            commentary: ai.commentary,
            aiGenerated: true,
          });
        }
      } catch (err) {
        logger.warn('Async AI commentary failed', {
          seq: formattedBall.seq,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
  }

  return {
    ball: formattedBall,
    scoreboard: txResult.scoreboard,
    overCompleted: txResult.overCompleted,
    inningsEnded: txResult.inningsEnded,
    matchCompleted: txResult.matchCompleted,
    scoredPredictionsCount: txResult.scoredPredictionsCount,
  };
}

/**
 * Start a fresh T20 match cycle for continuous live demo operation.
 * Preserves ALL historical balls with strictly increasing sequence numbers.
 */
export async function startNextMatchCycle(matchId: string) {
  return prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) throw new Error(`Match "${matchId}" not found`);

    return tx.match.update({
      where: { id: matchId },
      data: {
        currentCycle: match.currentCycle + 1,
        currentInnings: 1,
        battingTeam: match.teamA,
        bowlingTeam: match.teamB,
        target: null,
        result: null,
        status: 'live',
      },
    });
  });
}

