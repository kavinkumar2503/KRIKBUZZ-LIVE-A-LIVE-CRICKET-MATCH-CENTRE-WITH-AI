import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { recordDelivery, startNextMatchCycle } from '../services/scoringService.js';
import { isLegalDelivery, type DismissalType, type ExtraType } from '../utils/cricket.js';
import { logger } from '../utils/logger.js';

export type ForcedOutcome =
  | 'dot'
  | 'single'
  | 'double'
  | 'triple'
  | 'four'
  | 'six'
  | 'wicket'
  | 'wide'
  | 'no_ball'
  | 'bye'
  | 'leg_bye';

const SQUADS: Record<string, { batters: string[]; bowlers: string[] }> = {
  'India XI': {
    batters: [
      'R. Sharma',
      'S. Gill',
      'V. Kohli',
      'S. Yadav',
      'R. Pant',
      'H. Pandya',
      'R. Jadeja',
      'A. Patel',
      'K. Yadav',
      'J. Bumrah',
      'M. Siraj',
    ],
    bowlers: ['J. Bumrah', 'M. Siraj', 'H. Pandya', 'R. Jadeja', 'K. Yadav'],
  },
  'Australia XI': {
    batters: [
      'T. Head',
      'D. Warner',
      'M. Marsh',
      'S. Smith',
      'G. Maxwell',
      'M. Stoinis',
      'J. Inglis',
      'P. Cummins',
      'M. Starc',
      'A. Zampa',
      'J. Hazlewood',
    ],
    bowlers: ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell'],
  },
};

const DISMISSAL_TYPES: Exclude<DismissalType, null>[] = [
  'caught',
  'bowled',
  'lbw',
  'run_out',
  'stumped',
];

function getSquad(teamName: string) {
  return SQUADS[teamName] ?? SQUADS['India XI'];
}

function pickRandomOutcome(): {
  runs: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  dismissalType: DismissalType;
} {
  const r = Math.random();
  if (r < 0.28) return { runs: 0, extras: 0, extraType: null, wicket: false, dismissalType: null };
  if (r < 0.56) return { runs: 1, extras: 0, extraType: null, wicket: false, dismissalType: null };
  if (r < 0.68) return { runs: 2, extras: 0, extraType: null, wicket: false, dismissalType: null };
  if (r < 0.71) return { runs: 3, extras: 0, extraType: null, wicket: false, dismissalType: null };
  if (r < 0.82) return { runs: 4, extras: 0, extraType: null, wicket: false, dismissalType: null };
  if (r < 0.88) return { runs: 6, extras: 0, extraType: null, wicket: false, dismissalType: null };
  if (r < 0.925) {
    const dismissalType = DISMISSAL_TYPES[Math.floor(Math.random() * DISMISSAL_TYPES.length)];
    return { runs: 0, extras: 0, extraType: null, wicket: true, dismissalType };
  }
  if (r < 0.95) return { runs: 1, extras: 1, extraType: 'wide', wicket: false, dismissalType: null };
  if (r < 0.97) {
    const bonus = Math.random() < 0.3 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return {
      runs: 1 + bonus,
      extras: 1,
      extraType: 'no_ball',
      wicket: false,
      dismissalType: null,
    };
  }
  if (r < 0.985) return { runs: 1, extras: 1, extraType: 'leg_bye', wicket: false, dismissalType: null };
  return { runs: 2, extras: 2, extraType: 'bye', wicket: false, dismissalType: null };
}

function buildForcedOutcome(outcome: ForcedOutcome): {
  runs: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  dismissalType: DismissalType;
} {
  switch (outcome) {
    case 'dot':
      return { runs: 0, extras: 0, extraType: null, wicket: false, dismissalType: null };
    case 'single':
      return { runs: 1, extras: 0, extraType: null, wicket: false, dismissalType: null };
    case 'double':
      return { runs: 2, extras: 0, extraType: null, wicket: false, dismissalType: null };
    case 'triple':
      return { runs: 3, extras: 0, extraType: null, wicket: false, dismissalType: null };
    case 'four':
      return { runs: 4, extras: 0, extraType: null, wicket: false, dismissalType: null };
    case 'six':
      return { runs: 6, extras: 0, extraType: null, wicket: false, dismissalType: null };
    case 'wicket':
      return { runs: 0, extras: 0, extraType: null, wicket: true, dismissalType: 'caught' };
    case 'wide':
      return { runs: 1, extras: 1, extraType: 'wide', wicket: false, dismissalType: null };
    case 'no_ball':
      return { runs: 1, extras: 1, extraType: 'no_ball', wicket: false, dismissalType: null };
    case 'bye':
      return { runs: 1, extras: 1, extraType: 'bye', wicket: false, dismissalType: null };
    case 'leg_bye':
      return { runs: 1, extras: 1, extraType: 'leg_bye', wicket: false, dismissalType: null };
  }
}

/**
 * Reconstruct striker, non-striker, and bowler deterministically from persisted cycle balls
 * so simulator state stays consistent even after backend restarts.
 */
async function resolveCreaseState(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) throw new Error(`Match "${matchId}" not found`);

  const battingSquad = getSquad(match.battingTeam);
  const bowlingSquad = getSquad(match.bowlingTeam);

  const inningsBalls = await prisma.ball.findMany({
    where: { matchId, cycle: match.currentCycle, innings: match.currentInnings },
    orderBy: { seq: 'asc' },
  });

  let strikerIdx = 0;
  let nonStrikerIdx = 1;
  let nextBatterIdx = 2;
  let legalBalls = 0;

  for (const b of inningsBalls) {
    if (b.wicket) {
      if (nextBatterIdx < battingSquad.batters.length) {
        strikerIdx = nextBatterIdx;
        nextBatterIdx += 1;
      }
    } else {
      // Rotate strike on odd runs scored (excluding lone wides)
      const effectiveRuns = b.extraType === 'wide' ? b.runs - 1 : b.runs;
      if (effectiveRuns % 2 === 1) {
        [strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx];
      }
    }

    if (isLegalDelivery(b.extraType)) {
      legalBalls += 1;
      // Rotate strike at end of every completed over
      if (legalBalls % 6 === 0) {
        [strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx];
      }
    }
  }

  const currentOver = Math.floor(legalBalls / 6);
  const bowler = bowlingSquad.bowlers[currentOver % bowlingSquad.bowlers.length];
  const batsman = battingSquad.batters[strikerIdx] ?? battingSquad.batters[0];
  const nonStriker = battingSquad.batters[nonStrikerIdx] ?? battingSquad.batters[1] ?? null;

  return { match, batsman, nonStriker, bowler };
}

class MatchSimulatorManager {
  private timers = new Map<string, NodeJS.Timeout>();
  private inFlight = new Set<string>();
  private completedAt = new Map<string, number>();

  public isRunning(matchId: string): boolean {
    return this.timers.has(matchId);
  }

  public getStatus(matchId: string) {
    return {
      matchId,
      running: this.isRunning(matchId),
      inFlight: this.inFlight.has(matchId),
      intervalMs: env.SIMULATOR_INTERVAL_MS,
      activeSimulators: Array.from(this.timers.keys()),
    };
  }

  public start(matchId: string, intervalMs = env.SIMULATOR_INTERVAL_MS): boolean {
    if (this.timers.has(matchId)) {
      // Prevent duplicate simulator processes for the same match
      return false;
    }

    logger.info('Starting match simulator', { matchId, intervalMs });
    const timer = setInterval(() => {
      void this.tick(matchId).catch((err) => {
        logger.error('Simulator tick failed', {
          matchId,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, intervalMs);

    this.timers.set(matchId, timer);
    return true;
  }

  public stop(matchId: string): boolean {
    const timer = this.timers.get(matchId);
    if (!timer) return false;
    clearInterval(timer);
    this.timers.delete(matchId);
    logger.info('Stopped match simulator', { matchId });
    return true;
  }

  public stopAll(): void {
    for (const matchId of Array.from(this.timers.keys())) {
      this.stop(matchId);
    }
  }

  public async tick(matchId: string, forcedOutcome?: ForcedOutcome) {
    if (this.inFlight.has(matchId)) {
      return null;
    }
    this.inFlight.add(matchId);

    try {
      const state = await resolveCreaseState(matchId);

      // If previous T20 cycle completed, wait ~9s then seamlessly launch a new cycle
      // so the always-live demo match runs indefinitely while keeping all historical balls.
      if (state.match.status === 'completed') {
        const finishedTime = this.completedAt.get(matchId) ?? Date.now();
        this.completedAt.set(matchId, finishedTime);

        if (forcedOutcome || Date.now() - finishedTime >= 9000) {
          this.completedAt.delete(matchId);
          await startNextMatchCycle(matchId);
        } else {
          return null;
        }
      }

      const fresh =
        state.match.status === 'completed' ? await resolveCreaseState(matchId) : state;
      const outcome = forcedOutcome ? buildForcedOutcome(forcedOutcome) : pickRandomOutcome();

      const result = await recordDelivery({
        matchId,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        wicket: outcome.wicket,
        dismissalType: outcome.dismissalType,
        batsman: fresh.batsman,
        nonStriker: fresh.nonStriker,
        bowler: fresh.bowler,
      });

      if (result.matchCompleted) {
        this.completedAt.set(matchId, Date.now());
      }

      return result;
    } finally {
      this.inFlight.delete(matchId);
    }
  }
}

export const matchSimulator = new MatchSimulatorManager();

