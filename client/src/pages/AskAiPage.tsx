import React from 'react';
import { useMatchContext } from '../context/MatchContext';
import { Scoreboard } from '../components/Scoreboard';
import { AskMatchPanel } from '../components/AskMatchPanel';

export const AskAiPage: React.FC = () => {
  const { match, scoreboard, isLoading } = useMatchContext();

  return (
    <div className="space-y-5">
      <Scoreboard match={match} scoreboard={scoreboard} isLoading={isLoading} compact />
      <AskMatchPanel matchId="demo" heightClass="h-[500px]" />
    </div>
  );
};

