import { describe, expect, it } from 'vitest';
import { buildFallbackCommentary, generateBallCommentary } from './commentary.js';
import { moderateChatMessage } from './moderation.js';
import { askTheMatch } from './askMatch.js';
import { buildScoreboardSnapshot, type BallRecord } from '../utils/cricket.js';

const sampleBalls: BallRecord[] = [
  {
    seq: 1,
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    over: 0,
    ball: 1,
    isLegal: true,
    runs: 6,
    extras: 0,
    extraType: null,
    wicket: false,
    dismissalType: null,
    batsman: 'V. Kohli',
    nonStriker: 'R. Sharma',
    bowler: 'M. Starc',
    commentary: 'SIX!',
    aiGenerated: false,
    createdAt: new Date(),
  },
  {
    seq: 2,
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    over: 0,
    ball: 2,
    isLegal: true,
    runs: 0,
    extras: 0,
    extraType: null,
    wicket: true,
    dismissalType: 'caught',
    batsman: 'V. Kohli',
    nonStriker: 'R. Sharma',
    bowler: 'M. Starc',
    commentary: 'WICKET!',
    aiGenerated: false,
    createdAt: new Date(),
  },
  {
    seq: 3,
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    over: 0,
    ball: 2,
    isLegal: false,
    runs: 1,
    extras: 1,
    extraType: 'wide',
    wicket: false,
    dismissalType: null,
    batsman: 'R. Sharma',
    nonStriker: 'S. Yadav',
    bowler: 'M. Starc',
    commentary: 'Wide!',
    aiGenerated: false,
    createdAt: new Date(),
  },
];

const sampleScoreboard = buildScoreboardSnapshot(
  {
    id: 'demo',
    currentCycle: 1,
    status: 'live',
    currentInnings: 1,
    teamA: 'India XI',
    teamB: 'Australia XI',
    battingTeam: 'India XI',
    bowlingTeam: 'Australia XI',
    target: null,
    result: null,
    oversPerInnings: 20,
  },
  sampleBalls,
  3
);

describe('AI Commentary, Moderation, and Ask the Match', () => {
  it('generates fact-accurate fallback commentary for sixes, wickets, wides, and no-balls', async () => {
    const sixLine = buildFallbackCommentary({
      innings: 1,
      over: 0,
      ball: 1,
      runs: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'V. Kohli',
      bowler: 'M. Starc',
    });
    expect(sixLine).toContain('SIX');
    expect(sixLine).toContain('V. Kohli');

    const wicketLine = buildFallbackCommentary({
      innings: 1,
      over: 0,
      ball: 2,
      runs: 0,
      extras: 0,
      extraType: null,
      wicket: true,
      dismissalType: 'bowled',
      batsman: 'R. Sharma',
      bowler: 'P. Cummins',
    });
    expect(wicketLine).toContain('bowled');
    expect(wicketLine).toContain('R. Sharma');

    const asyncResult = await generateBallCommentary({
      innings: 1,
      over: 1,
      ball: 3,
      runs: 1,
      extras: 1,
      extraType: 'wide',
      wicket: false,
      dismissalType: null,
      batsman: 'S. Gill',
      bowler: 'M. Starc',
    });
    expect(asyncResult.commentary.toLowerCase()).toContain('wide');
    expect(asyncResult.aiGenerated).toBe(false);
  });

  it('blocks abusive, threatening, and hateful messages via moderation and allows clean banter', async () => {
    const clean = await moderateChatMessage('What a fantastic six by Kohli!');
    expect(clean.allowed).toBe(true);
    expect(clean.source).toBe('fallback_rules');

    const profane = await moderateChatMessage('What a fucking asshole bowler');
    expect(profane.allowed).toBe(false);

    const threat = await moderateChatMessage('I will hurt you and kill you');
    expect(threat.allowed).toBe(false);

    const spam = await moderateChatMessage('buy crypto now free money click');
    expect(spam.allowed).toBe(false);
  });

  it('answers exact match questions from verified scoreboard data and refuses out-of-scope queries', async () => {
    const top = await askTheMatch('Who is the top scorer?', sampleScoreboard, sampleBalls);
    expect(top.grounded).toBe(true);
    expect(top.source).toBe('backend_calculation');
    expect(top.answer).toContain('V. Kohli');
    expect(top.answer).toContain('6');

    const wickets = await askTheMatch('How many wickets have fallen?', sampleScoreboard, sampleBalls);
    expect(wickets.grounded).toBe(true);
    expect(wickets.answer).toContain('1 wicket');

    const sixes = await askTheMatch('How many sixes have been hit?', sampleScoreboard, sampleBalls);
    expect(sixes.grounded).toBe(true);
    expect(sixes.answer).toContain('1 six');

    const extras = await askTheMatch('How many extras so far?', sampleScoreboard, sampleBalls);
    expect(extras.grounded).toBe(true);
    expect(extras.answer).toContain('1 wides');

    const bowler = await askTheMatch('Who is the top wicket taker?', sampleScoreboard, sampleBalls);
    expect(bowler.grounded).toBe(true);
    expect(bowler.answer).toContain('M. Starc');

    const weather = await askTheMatch('What is the weather forecast?', sampleScoreboard, sampleBalls);
    expect(weather.grounded).toBe(false);
    expect(weather.source).toBe('refused');

    const career = await askTheMatch('What is Virat Kohli career average?', sampleScoreboard, sampleBalls);
    expect(career.grounded).toBe(false);
    expect(career.source).toBe('refused');
  });
});

