export type UserRole = 'fan' | 'admin';
export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: string;
  stats?: {
    totalPredictions: number;
    correctPredictions: number;
    totalPoints: number;
    chatMessages: number;
  };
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

export interface RecentBallChip {
  seq: number;
  label: string;
  runs: number;
  wicket: boolean;
  extraType: string | null;
  isLegal: boolean;
  over: number;
  ball: number;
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
  recentBalls: RecentBallChip[];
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

export interface MatchItem {
  id: string;
  name: string;
  status: string;
  format: string;
  oversPerInnings: number;
  currentCycle: number;
  currentInnings: number;
  teamA: string;
  teamB: string;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  result: string | null;
  createdAt: string;
  scoreboard?: ScoreboardSnapshot;
}

export interface BallEvent {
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

export interface PredictionItem {
  id: string;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  displayOver: number;
  bucket: PredictionBucket;
  points: number | null;
  actualRuns: number | null;
  scoredAt: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  moderationSource: string;
  createdAt: string;
}

export interface AskMatchResponse {
  answer: string;
  grounded: boolean;
  source: 'backend_calculation' | 'gemini_grounded' | 'refused';
  model: string | null;
}

export interface AdminStatusResponse {
  simulator: {
    matchId: string;
    running: boolean;
    inFlight: boolean;
    intervalMs: number;
    activeSimulators: string[];
  };
  gemini: {
    configured: boolean;
    model: string;
  };
  totals: {
    users: number;
    balls: number;
    predictions: number;
    chatMessages: number;
  };
  auditLogs: Array<{
    id: string;
    action: string;
    payload: string | null;
    adminName: string;
    adminEmail: string;
    createdAt: string;
  }>;
}

export type WsStatus = 'connecting' | 'replaying' | 'live' | 'reconnecting' | 'offline';

