import { describe, expect, it } from 'vitest';
import {
  buildScoreboardSnapshot,
  calculateRunRate,
  computeInningsSummary,
  computeOverAndBall,
  formatOvers,
  getBallShortLabel,
  getBucketForRuns,
  isLegalDelivery,
  scorePrediction,
  type BallRecord,
} from './cricket.js';

function makeBall(overrides: Partial<BallRecord>): BallRecord {
  const extraType = overrides.extraType ?? null;
  return {
    seq: 1,
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    over: 0,
    ball: 1,
    isLegal: isLegalDelivery(extraType),
    runs: 0,
    extras: 0,
    extraType,
    wicket: false,
    dismissalType: null,
    batsman: 'R. Sharma',
    nonStriker: 'S. Gill',
    bowler: 'M. Starc',
    commentary: 'Dot ball',
    aiGenerated: false,
    createdAt: new Date('2026-12-21T08:00:00.000Z'),
    ...overrides,
  };
}

describe('Cricket Scoring Engine Utilities', () => {
  it('identifies legal and illegal deliveries correctly', () => {
    expect(isLegalDelivery(null)).toBe(true);
    expect(isLegalDelivery('bye')).toBe(true);
    expect(isLegalDelivery('leg_bye')).toBe(true);
    expect(isLegalDelivery('wide')).toBe(false);
    expect(isLegalDelivery('no_ball')).toBe(false);
  });

  it('formats over notation accurately (e.g. 5.4 and 12.0)', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(34)).toBe('5.4');
    expect(formatOvers(72)).toBe('12.0');
  });

  it('calculates run rate = total runs / (legal balls / 6)', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(10, 0)).toBe(0);
    expect(calculateRunRate(60, 60)).toBe(6);
    expect(calculateRunRate(50, 30)).toBe(10);
    expect(calculateRunRate(17, 12)).toBe(8.5);
  });

  it('computes over and ball numbers without advancing on wides or no-balls', () => {
    expect(computeOverAndBall(0, null)).toEqual({ over: 0, ball: 1, isLegal: true });
    expect(computeOverAndBall(5, null)).toEqual({ over: 0, ball: 6, isLegal: true });
    expect(computeOverAndBall(6, null)).toEqual({ over: 1, ball: 1, isLegal: true });
    expect(computeOverAndBall(2, 'wide')).toEqual({ over: 0, ball: 2, isLegal: false });
    expect(computeOverAndBall(2, 'no_ball')).toEqual({ over: 0, ball: 2, isLegal: false });
    expect(computeOverAndBall(2, 'bye')).toEqual({ over: 0, ball: 3, isLegal: true });
    expect(computeOverAndBall(2, 'leg_bye')).toEqual({ over: 0, ball: 3, isLegal: true });
  });

  it('generates readable short ball labels', () => {
    expect(getBallShortLabel({ runs: 0, wicket: false, extraType: null, extras: 0 })).toBe('0');
    expect(getBallShortLabel({ runs: 4, wicket: false, extraType: null, extras: 0 })).toBe('4');
    expect(getBallShortLabel({ runs: 6, wicket: false, extraType: null, extras: 0 })).toBe('6');
    expect(getBallShortLabel({ runs: 0, wicket: true, extraType: null, extras: 0 })).toBe('W');
    expect(getBallShortLabel({ runs: 1, wicket: false, extraType: 'wide', extras: 1 })).toBe('Wd');
    expect(getBallShortLabel({ runs: 5, wicket: false, extraType: 'no_ball', extras: 1 })).toBe('5Nb');
    expect(getBallShortLabel({ runs: 1, wicket: false, extraType: 'leg_bye', extras: 1 })).toBe('1Lb');
    expect(getBallShortLabel({ runs: 2, wicket: false, extraType: 'bye', extras: 2 })).toBe('2B');
  });

  it('scores prediction buckets correctly (10 exact, 3 adjacent, 0 non-adjacent)', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
    expect(getBucketForRuns(24)).toBe('11+');

    expect(scorePrediction('0-5', 4)).toBe(10);
    expect(scorePrediction('0-5', 8)).toBe(3);
    expect(scorePrediction('0-5', 14)).toBe(0);

    expect(scorePrediction('6-10', 7)).toBe(10);
    expect(scorePrediction('6-10', 2)).toBe(3);
    expect(scorePrediction('6-10', 18)).toBe(3);

    expect(scorePrediction('11+', 15)).toBe(10);
    expect(scorePrediction('11+', 9)).toBe(3);
    expect(scorePrediction('11+', 3)).toBe(0);
  });

  it('accurately calculates batting, bowling, extras, wides, no-balls, byes, and run-outs', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 0, ball: 1, runs: 4, batsman: 'R. Sharma' }),
      makeBall({ seq: 2, over: 0, ball: 1, runs: 1, extras: 1, extraType: 'wide', batsman: 'R. Sharma' }),
      makeBall({ seq: 3, over: 0, ball: 1, runs: 5, extras: 1, extraType: 'no_ball', batsman: 'R. Sharma' }), // nb + 4 off bat
      makeBall({ seq: 4, over: 0, ball: 2, runs: 2, extras: 2, extraType: 'bye', batsman: 'R. Sharma' }),
      makeBall({ seq: 5, over: 0, ball: 3, runs: 1, extras: 1, extraType: 'leg_bye', batsman: 'R. Sharma' }),
      makeBall({ seq: 6, over: 0, ball: 4, runs: 6, batsman: 'R. Sharma' }),
      makeBall({ seq: 7, over: 0, ball: 5, runs: 0, wicket: true, dismissalType: 'bowled', batsman: 'R. Sharma' }),
      makeBall({ seq: 8, over: 0, ball: 6, runs: 0, wicket: true, dismissalType: 'run_out', batsman: 'S. Gill' }),
    ];

    const summary = computeInningsSummary(balls, 1, 'India XI', 'Australia XI', 20);
    expect(summary.runs).toBe(19); // 4+1+5+2+1+6+0+0
    expect(summary.wickets).toBe(2);
    expect(summary.legalBalls).toBe(6); // wide and no_ball excluded
    expect(summary.overs).toBe('1.0');
    expect(summary.runRate).toBe(19);
    expect(summary.extras).toEqual({
      total: 5,
      wides: 1,
      noBalls: 1,
      byes: 2,
      legByes: 1,
    });
    expect(summary.fours).toBe(2); // legal 4 + 4 off no_ball
    expect(summary.sixes).toBe(1);

    const sharma = summary.batters.find((b) => b.name === 'R. Sharma')!;
    expect(sharma.runs).toBe(14); // 4 + 4(nb) + 6
    expect(sharma.balls).toBe(6); // wide excluded; nb, bye, lb, wicket included
    expect(sharma.isOut).toBe(true);

    const starc = summary.bowlers.find((b) => b.name === 'M. Starc')!;
    expect(starc.legalBalls).toBe(6);
    expect(starc.overs).toBe('1.0');
    // byes (2) and leg-byes (1) are NOT charged to the bowler -> 19 - 3 = 16
    expect(starc.runsConceded).toBe(16);
    // run-out NOT credited to bowler -> only 1 wicket (bowled)
    expect(starc.wickets).toBe(1);
    expect(starc.wides).toBe(1);
    expect(starc.noBalls).toBe(1);
  });

  it('computes open prediction over and required run rate during a chase', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, innings: 1, over: 0, ball: 1, runs: 6 }),
      makeBall({ seq: 2, innings: 2, over: 0, ball: 1, runs: 1 }),
    ];

    const sb = buildScoreboardSnapshot(
      {
        id: 'demo',
        currentCycle: 1,
        status: 'live',
        currentInnings: 2,
        teamA: 'India XI',
        teamB: 'Australia XI',
        battingTeam: 'Australia XI',
        bowlingTeam: 'India XI',
        target: 7,
        result: null,
        oversPerInnings: 2,
      },
      balls,
      2
    );

    expect(sb.runs).toBe(1);
    expect(sb.target).toBe(7);
    expect(sb.requiredRuns).toBe(6);
    expect(sb.overs).toBe('0.1');
    expect(sb.openPredictionOver).toEqual({
      innings: 2,
      over: 1,
      displayOver: 2,
    });
  });
});

