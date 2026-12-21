export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye' | null;
export type DismissalType = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | null;
export type PredictionBucket = '0-5' | '6-10' | '11+';

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;

export interface BallRecord {
  seq: number;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  ball: number;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: string | null;
  wicket: boolean;
  dismissalType: string | null;
  batsman: string;
  nonStriker: string | null;
  bowler: string;
  commentary: string;
  aiGenerated: boolean;
  createdAt: Date;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface InningsSummary {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  fours: number;
  sixes: number;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overRuns: Record<number, number>;
  overLegalBalls: Record<number, number>;
  lastOverRuns: number | null;
  isComplete: boolean;
}

export interface ScoreboardSnapshot {
  matchId: string;
  cycle: number;
  status: string;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  currentOver: number;
  currentBallInOver: number;
  runRate: number;
  target: number | null;
  requiredRuns: number | null;
  requiredRunRate: number | null;
  extras: number;
  fours: number;
  sixes: number;
  result: string | null;
  oversPerInnings: number;
  lastSeq: number;
  recentBalls: Array<{
    seq: number;
    label: string;
    runs: number;
    wicket: boolean;
    extraType: string | null;
    isLegal: boolean;
    over: number;
    ball: number;
  }>;
  currentBatters: BatterStats[];
  currentBowler: BowlerStats | null;
  innings1: InningsSummary | null;
  innings2: InningsSummary | null;
  openPredictionOver: {
    innings: number;
    over: number;
    displayOver: number;
  } | null;
}

/**
 * Determine whether a delivery counts as a legal ball toward the 6-ball over.
 * Wides and no-balls do NOT increment legal deliveries.
 * Byes and leg-byes ARE legal deliveries.
 */
export function isLegalDelivery(extraType: ExtraType | string | null | undefined): boolean {
  return extraType !== 'wide' && extraType !== 'no_ball';
}

/**
 * Format total legal balls into standard cricket over notation (e.g., 34 -> "5.4", 72 -> "12.0").
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Compute run rate = total runs / (legal balls / 6).
 */
export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number((totalRuns / (legalBalls / 6)).toFixed(2));
}

/**
 * Map a delivery's position given the count of legal balls BEFORE it.
 */
export function computeOverAndBall(
  legalBallsBefore: number,
  extraType: ExtraType | string | null | undefined
): { over: number; ball: number; isLegal: boolean } {
  const legal = isLegalDelivery(extraType);
  const over = Math.floor(legalBallsBefore / 6);
  const ball = legal ? (legalBallsBefore % 6) + 1 : legalBallsBefore % 6;
  return { over, ball, isLegal: legal };
}

/**
 * Short display pill label for a ball (e.g. "0", "1", "4", "6", "W", "1Wd", "5Nb", "1Lb", "2B").
 */
export function getBallShortLabel(ball: {
  runs: number;
  wicket: boolean;
  extraType: string | null;
  extras: number;
}): string {
  if (ball.wicket) {
    return ball.runs > 0 ? `W+${ball.runs}` : 'W';
  }
  if (ball.extraType === 'wide') return ball.runs > 1 ? `${ball.runs}Wd` : 'Wd';
  if (ball.extraType === 'no_ball') return ball.runs > 1 ? `${ball.runs}Nb` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.runs}B`;
  if (ball.extraType === 'leg_bye') return `${ball.runs}Lb`;
  return String(ball.runs);
}

/**
 * Map actual runs scored in an over to its prediction bucket.
 */
export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Score a prediction bucket against actual runs scored in an over:
 * - Exact bucket: 10 points
 * - Adjacent bucket: 3 points
 * - Non-adjacent bucket: 0 points
 */
export function scorePrediction(predicted: PredictionBucket | string, actualRuns: number): number {
  const actualBucket = getBucketForRuns(actualRuns);
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predicted as PredictionBucket);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (predictedIdx === -1 || actualIdx === -1) return 0;
  const distance = Math.abs(predictedIdx - actualIdx);
  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}

/**
 * Aggregate an innings summary from persisted deliveries (single source of truth).
 */
export function computeInningsSummary(
  balls: BallRecord[],
  innings: number,
  battingTeam: string,
  bowlingTeam: string,
  oversPerInnings: number
): InningsSummary {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  const extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const battersMap = new Map<string, BatterStats>();
  const bowlersMap = new Map<string, BowlerStats>();
  const overRuns: Record<number, number> = {};
  const overLegalBalls: Record<number, number> = {};

  for (const b of balls) {
    runs += b.runs;
    overRuns[b.over] = (overRuns[b.over] ?? 0) + b.runs;

    const legal = isLegalDelivery(b.extraType);
    if (legal) {
      legalBalls += 1;
      overLegalBalls[b.over] = (overLegalBalls[b.over] ?? 0) + 1;
    }

    extras.total += b.extras;
    if (b.extraType === 'wide') extras.wides += b.extras;
    else if (b.extraType === 'no_ball') extras.noBalls += b.extras;
    else if (b.extraType === 'bye') extras.byes += b.extras;
    else if (b.extraType === 'leg_bye') extras.legByes += b.extras;

    // Batter runs (excluding extras)
    const batterRuns =
      b.extraType === 'wide' || b.extraType === 'bye' || b.extraType === 'leg_bye'
        ? 0
        : Math.max(0, b.runs - b.extras);

    if (!battersMap.has(b.batsman)) {
      battersMap.set(b.batsman, {
        name: b.batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: null,
      });
    }
    const batter = battersMap.get(b.batsman)!;
    batter.runs += batterRuns;
    // Wides do not count as a ball faced by the batter
    if (b.extraType !== 'wide') {
      batter.balls += 1;
    }
    if (batterRuns === 4) {
      batter.fours += 1;
      fours += 1;
    } else if (batterRuns === 6) {
      batter.sixes += 1;
      sixes += 1;
    }
    if (b.wicket) {
      wickets += 1;
      batter.isOut = true;
      batter.dismissal = `${b.dismissalType ?? 'out'} b ${b.bowler}`;
    }

    // Bowler stats (byes/leg-byes are NOT charged to the bowler)
    if (!bowlersMap.has(b.bowler)) {
      bowlersMap.set(b.bowler, {
        name: b.bowler,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      });
    }
    const bowler = bowlersMap.get(b.bowler)!;
    if (legal) bowler.legalBalls += 1;
    if (b.extraType === 'wide') bowler.wides += 1;
    if (b.extraType === 'no_ball') bowler.noBalls += 1;

    const runsChargedToBowler =
      b.extraType === 'bye' || b.extraType === 'leg_bye' ? 0 : b.runs;
    bowler.runsConceded += runsChargedToBowler;
    // Run-outs are not credited to the bowler
    if (b.wicket && b.dismissalType !== 'run_out') {
      bowler.wickets += 1;
    }
  }

  const batters = Array.from(battersMap.values()).map((bt) => ({
    ...bt,
    strikeRate: bt.balls > 0 ? Number(((bt.runs / bt.balls) * 100).toFixed(1)) : 0,
  }));

  const bowlers = Array.from(bowlersMap.values()).map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
  }));

  const completedOversKeys = Object.keys(overLegalBalls)
    .map(Number)
    .filter((ov) => overLegalBalls[ov] >= 6)
    .sort((a, b) => a - b);

  const lastOverRuns =
    completedOversKeys.length > 0
      ? overRuns[completedOversKeys[completedOversKeys.length - 1]] ?? 0
      : Object.keys(overRuns).length > 0
        ? overRuns[Math.max(...Object.keys(overRuns).map(Number))] ?? 0
        : null;

  const maxLegalBalls = oversPerInnings * 6;
  const isComplete = legalBalls >= maxLegalBalls || wickets >= 10;

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
    extras,
    fours,
    sixes,
    batters,
    bowlers,
    overRuns,
    overLegalBalls,
    lastOverRuns,
    isComplete,
  };
}

/**
 * Compute full live scoreboard snapshot from persisted match & cycle balls.
 */
export function buildScoreboardSnapshot(
  match: {
    id: string;
    currentCycle: number;
    status: string;
    currentInnings: number;
    teamA: string;
    teamB: string;
    battingTeam: string;
    bowlingTeam: string;
    target: number | null;
    result: string | null;
    oversPerInnings: number;
  },
  cycleBalls: BallRecord[],
  lastSeq: number
): ScoreboardSnapshot {
  const inn1Balls = cycleBalls.filter((b) => b.innings === 1);
  const inn2Balls = cycleBalls.filter((b) => b.innings === 2);

  const innings1 =
    inn1Balls.length > 0 || match.currentInnings === 1
      ? computeInningsSummary(inn1Balls, 1, match.teamA, match.teamB, match.oversPerInnings)
      : null;

  const innings2 =
    inn2Balls.length > 0 || match.currentInnings === 2
      ? computeInningsSummary(inn2Balls, 2, match.teamB, match.teamA, match.oversPerInnings)
      : null;

  const active = match.currentInnings === 2 && innings2 ? innings2 : innings1;
  const activeBalls = match.currentInnings === 2 ? inn2Balls : inn1Balls;

  const runs = active?.runs ?? 0;
  const wickets = active?.wickets ?? 0;
  const legalBalls = active?.legalBalls ?? 0;
  const maxLegalBalls = match.oversPerInnings * 6;
  const currentOver = Math.floor(legalBalls / 6);
  const currentBallInOver = legalBalls % 6;

  let requiredRuns: number | null = null;
  let requiredRunRate: number | null = null;
  if (match.currentInnings === 2 && match.target !== null) {
    requiredRuns = Math.max(0, match.target - runs);
    const remainingBalls = Math.max(0, maxLegalBalls - legalBalls);
    requiredRunRate =
      requiredRuns === 0
        ? 0
        : remainingBalls > 0
          ? Number((requiredRuns / (remainingBalls / 6)).toFixed(2))
          : null;
  }

  // Determine the next over open for prediction (first over that hasn't had any delivery yet)
  let openPredictionOver: ScoreboardSnapshot['openPredictionOver'] = null;
  if (match.status === 'live') {
    const startedOvers = new Set(activeBalls.map((b) => b.over));
    let candidate = currentOver;
    while (startedOvers.has(candidate) && candidate < match.oversPerInnings) {
      candidate += 1;
    }
    if (candidate < match.oversPerInnings) {
      openPredictionOver = {
        innings: match.currentInnings,
        over: candidate,
        displayOver: candidate + 1,
      };
    }
  }

  const lastBall = activeBalls[activeBalls.length - 1];
  const currentBatters = (active?.batters ?? []).filter((bt) => !bt.isOut).slice(-2);
  const currentBowler = lastBall
    ? active?.bowlers.find((bw) => bw.name === lastBall.bowler) ?? null
    : active?.bowlers[active.bowlers.length - 1] ?? null;

  const recentBalls = activeBalls.slice(-12).map((b) => ({
    seq: b.seq,
    label: getBallShortLabel(b),
    runs: b.runs,
    wicket: b.wicket,
    extraType: b.extraType,
    isLegal: b.isLegal,
    over: b.over,
    ball: b.ball,
  }));

  return {
    matchId: match.id,
    cycle: match.currentCycle,
    status: match.status,
    currentInnings: match.currentInnings,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    currentOver,
    currentBallInOver,
    runRate: calculateRunRate(runs, legalBalls),
    target: match.target,
    requiredRuns,
    requiredRunRate,
    extras: active?.extras.total ?? 0,
    fours: active?.fours ?? 0,
    sixes: active?.sixes ?? 0,
    result: match.result,
    oversPerInnings: match.oversPerInnings,
    lastSeq,
    recentBalls,
    currentBatters,
    currentBowler,
    innings1,
    innings2,
    openPredictionOver,
  };
}

