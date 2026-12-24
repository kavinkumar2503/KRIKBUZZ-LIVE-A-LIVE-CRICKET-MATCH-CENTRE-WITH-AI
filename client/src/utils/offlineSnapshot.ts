import type { BallEvent, MatchItem, ScoreboardSnapshot } from '../types';

export interface MatchSnapshot {
  match: MatchItem;
  scoreboard: ScoreboardSnapshot;
  balls: BallEvent[];
}

const key = (matchId: string) => `krikbuzz:scorecard:${matchId}`;

export function saveSnapshot(matchId: string, snapshot: MatchSnapshot): void {
  try {
    localStorage.setItem(key(matchId), JSON.stringify(snapshot));
  } catch {
    // Storage full or blocked: the live app still works
  }
}

export function loadSnapshot(matchId: string): MatchSnapshot | null {
  try {
    const data = JSON.parse(localStorage.getItem(key(matchId)) ?? 'null') as MatchSnapshot | null;
    return data?.match && data.scoreboard && Array.isArray(data.balls) ? data : null;
  } catch {
    return null;
  }
}
