import React, { createContext, useContext } from 'react';
import { useLiveMatch, type LiveMatchState } from '../hooks/useMatchSocket';

const MatchContext = createContext<LiveMatchState | null>(null);

export const MatchProvider: React.FC<{ matchId?: string; children: React.ReactNode }> = ({
  matchId = 'demo',
  children,
}) => {
  const liveMatch = useLiveMatch(matchId);
  return <MatchContext.Provider value={liveMatch}>{children}</MatchContext.Provider>;
};

export function useMatchContext(): LiveMatchState {
  const ctx = useContext(MatchContext);
  if (!ctx) throw new Error('useMatchContext must be used inside MatchProvider');
  return ctx;
}

