import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Scoreboard } from './Scoreboard';
import { BallBadge } from './BallBadge';
import type { MatchItem, ScoreboardSnapshot } from '../types';

const mockMatch: MatchItem = {
  id: 'demo',
  name: 'India XI vs Australia XI — T20 Live',
  status: 'live',
  format: 'T20',
  oversPerInnings: 20,
  currentCycle: 1,
  currentInnings: 1,
  teamA: 'India XI',
  teamB: 'Australia XI',
  battingTeam: 'India XI',
  bowlingTeam: 'Australia XI',
  target: null,
  result: null,
  createdAt: '2026-12-21T08:00:00.000Z',
};

const mockScoreboard: ScoreboardSnapshot = {
  matchId: 'demo',
  cycle: 1,
  status: 'live',
  currentInnings: 1,
  battingTeam: 'India XI',
  bowlingTeam: 'Australia XI',
  runs: 86,
  wickets: 2,
  legalBalls: 58,
  overs: '9.4',
  currentOver: 9,
  currentBallInOver: 4,
  runRate: 8.9,
  target: null,
  requiredRuns: null,
  requiredRunRate: null,
  extras: 5,
  fours: 8,
  sixes: 4,
  result: null,
  oversPerInnings: 20,
  lastSeq: 61,
  recentBalls: [
    { seq: 59, label: '4', runs: 4, wicket: false, extraType: null, isLegal: true, over: 9, ball: 2 },
    { seq: 60, label: '6', runs: 6, wicket: false, extraType: null, isLegal: true, over: 9, ball: 3 },
    { seq: 61, label: 'W', runs: 0, wicket: true, extraType: null, isLegal: true, over: 9, ball: 4 },
  ],
  currentBatters: [
    {
      name: 'V. Kohli',
      runs: 42,
      balls: 28,
      fours: 4,
      sixes: 2,
      strikeRate: 150,
      isOut: false,
      dismissal: null,
    },
  ],
  currentBowler: {
    name: 'M. Starc',
    legalBalls: 16,
    overs: '2.4',
    runsConceded: 24,
    wickets: 1,
    wides: 1,
    noBalls: 0,
    economy: 9,
  },
  innings1: null,
  innings2: null,
  openPredictionOver: { innings: 1, over: 10, displayOver: 11 },
};

describe('Scoreboard & BallBadge Components', () => {
  it('renders live score, overs, run rate, and active batters', () => {
    render(<Scoreboard match={mockMatch} scoreboard={mockScoreboard} isLoading={false} />);

    expect(screen.getByTestId('live-score')).toHaveTextContent('86/2');
    expect(screen.getByTestId('live-overs')).toHaveTextContent('(9.4 / 20)');
    expect(screen.getByText('India XI')).toBeInTheDocument();
    expect(screen.getByText('8.90')).toBeInTheDocument();
    expect(screen.getByText('V. Kohli')).toBeInTheDocument();
    expect(screen.getByText('M. Starc')).toBeInTheDocument();
  });

  it('renders BallBadge labels correctly', () => {
    render(<BallBadge label="6" runs={6} wicket={false} extraType={null} />);
    expect(screen.getByText('6')).toBeInTheDocument();
  });
});

