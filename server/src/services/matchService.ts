import { prisma } from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';
import {
  buildScoreboardSnapshot,
  type BallRecord,
  type ScoreboardSnapshot,
} from '../utils/cricket.js';

export interface FormattedBall {
  seq: number;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  ball: number;
  isLegal: boolean;
  runs: number;
  wicket: boolean;
  extras: number;
  extraType: string | null;
  dismissalType: string | null;
  batsman: string;
  nonStriker: string | null;
  bowler: string;
  commentary: string;
  aiGenerated: boolean;
  createdAt: string;
}

export function formatBall(ball: BallRecord): FormattedBall {
  return {
    seq: ball.seq,
    matchId: ball.matchId,
    cycle: ball.cycle,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    isLegal: ball.isLegal,
    runs: ball.runs,
    wicket: ball.wicket,
    extras: ball.extras,
    extraType: ball.extraType,
    dismissalType: ball.dismissalType,
    batsman: ball.batsman,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    commentary: ball.commentary,
    aiGenerated: ball.aiGenerated,
    createdAt: ball.createdAt.toISOString(),
  };
}

export async function getMatchOrThrow(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }
  return match;
}

export async function getMatchScoreboard(matchId: string): Promise<{
  match: Awaited<ReturnType<typeof getMatchOrThrow>>;
  scoreboard: ScoreboardSnapshot;
  cycleBalls: BallRecord[];
}> {
  const match = await getMatchOrThrow(matchId);

  const [cycleBalls, lastBall] = await Promise.all([
    prisma.ball.findMany({
      where: { matchId, cycle: match.currentCycle },
      orderBy: { seq: 'asc' },
    }),
    prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
      select: { seq: true },
    }),
  ]);

  const scoreboard = buildScoreboardSnapshot(match, cycleBalls, lastBall?.seq ?? 0);
  return { match, scoreboard, cycleBalls };
}

export async function listMatchesWithScoreboards() {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: 'asc' },
  });

  const results = await Promise.all(
    matches.map(async (m) => {
      const { scoreboard } = await getMatchScoreboard(m.id);
      return {
        id: m.id,
        name: m.name,
        status: m.status,
        format: m.format,
        oversPerInnings: m.oversPerInnings,
        currentCycle: m.currentCycle,
        currentInnings: m.currentInnings,
        teamA: m.teamA,
        teamB: m.teamB,
        battingTeam: m.battingTeam,
        bowlingTeam: m.bowlingTeam,
        target: m.target,
        result: m.result,
        createdAt: m.createdAt.toISOString(),
        scoreboard,
      };
    })
  );

  return results;
}

export async function getBallsSince(
  matchId: string,
  since = 0,
  limit?: number
): Promise<FormattedBall[]> {
  await getMatchOrThrow(matchId);
  const safeSince = Number.isFinite(since) && since >= 0 ? Math.floor(since) : 0;
  // No limit means every ball after `since`, as the API contract requires
  const take =
    limit !== undefined && Number.isFinite(limit)
      ? Math.min(Math.max(1, Math.floor(limit)), 1000)
      : undefined;

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: safeSince },
    },
    orderBy: { seq: 'asc' },
    take,
  });

  return balls.map(formatBall);
}

