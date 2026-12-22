import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { useMatchContext } from '../context/MatchContext';
import { Scoreboard } from '../components/Scoreboard';
import { BallFeed } from '../components/BallFeed';
import { PredictionPanel } from '../components/PredictionPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { FanChatPanel } from '../components/FanChatPanel';
import { AskMatchPanel } from '../components/AskMatchPanel';

export const HomePage: React.FC = () => {
  const {
    match,
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    isLoading,
    error,
    refreshAll,
    appendChatMessage,
  } = useMatchContext();

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>Unable to sync live match: {error}</span>
          </div>
          <button
            onClick={() => void refreshAll()}
            className="shrink-0 rounded-lg bg-rose-500/20 px-3 py-1 font-semibold text-rose-200 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* Hero Scoreboard */}
      <Scoreboard match={match} scoreboard={scoreboard} isLoading={isLoading} />

      {/* Main Broadcast Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <BallFeed balls={balls} isLoading={isLoading} limit={18} />
          <div className="flex justify-end">
            <Link
              to="/commentary"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
            >
              View full ball-by-ball commentary <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <PredictionPanel
            matchId="demo"
            scoreboard={scoreboard}
            onPredicted={() => void refreshAll()}
          />
          <LeaderboardPanel entries={leaderboard} isLoading={isLoading} limit={5} />
        </aside>
      </div>

      {/* Interactive Social + AI Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <FanChatPanel
          matchId="demo"
          messages={chatMessages}
          onSent={appendChatMessage}
          heightClass="h-[320px]"
        />
        <AskMatchPanel matchId="demo" heightClass="h-[320px]" />
      </div>
    </div>
  );
};

