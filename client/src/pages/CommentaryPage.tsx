import React from 'react';
import { useMatchContext } from '../context/MatchContext';
import { Scoreboard } from '../components/Scoreboard';
import { BallFeed } from '../components/BallFeed';

export const CommentaryPage: React.FC = () => {
  const { match, scoreboard, balls, isLoading } = useMatchContext();

  return (
    <div className="space-y-5">
      <Scoreboard match={match} scoreboard={scoreboard} isLoading={isLoading} compact />
      <BallFeed balls={balls} isLoading={isLoading} limit={250} showFilters />
    </div>
  );
};

