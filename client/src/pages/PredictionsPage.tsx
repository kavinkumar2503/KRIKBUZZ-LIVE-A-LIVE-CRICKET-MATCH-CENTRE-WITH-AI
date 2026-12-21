import React from 'react';
import { Info } from 'lucide-react';
import { useMatchContext } from '../context/MatchContext';
import { Scoreboard } from '../components/Scoreboard';
import { PredictionPanel } from '../components/PredictionPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';

export const PredictionsPage: React.FC = () => {
  const { match, scoreboard, leaderboard, isLoading, refreshAll } = useMatchContext();

  return (
    <div className="space-y-5">
      <Scoreboard match={match} scoreboard={scoreboard} isLoading={isLoading} compact />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <PredictionPanel
            matchId="demo"
            scoreboard={scoreboard}
            onPredicted={() => void refreshAll()}
            showHistory
          />

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Info className="h-4 w-4 text-sky-400" />
              How Over Prediction Scoring Works
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-300">
              <li>
                • Pick a run bucket for the next unstarted over:{' '}
                <strong className="font-mono text-white">0-5</strong>,{' '}
                <strong className="font-mono text-white">6-10</strong>, or{' '}
                <strong className="font-mono text-white">11+</strong>.
              </li>
              <li>• One prediction per user per innings and over.</li>
              <li>• Predictions lock automatically as soon as the first ball of that over is bowled.</li>
              <li>
                • <strong className="text-emerald-400">10 points</strong> for exact bucket,{' '}
                <strong className="text-sky-400">3 points</strong> for adjacent bucket,{' '}
                <strong className="text-slate-400">0 points</strong> otherwise.
              </li>
            </ul>
          </div>
        </div>

        <div className="lg:col-span-5">
          <LeaderboardPanel entries={leaderboard} isLoading={isLoading} limit={20} />
        </div>
      </div>
    </div>
  );
};

