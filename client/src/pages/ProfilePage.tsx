import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, MessageSquare, Shield, Target, Trophy, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfilePage: React.FC = () => {
  const { user, logout, refreshUser } = useAuth();

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  if (!user) return null;

  const stats = user.stats ?? {
    totalPredictions: 0,
    correctPredictions: 0,
    totalPoints: 0,
    chatMessages: 0,
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/30 to-sky-500/20 border border-emerald-500/30 text-emerald-300">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white">{user.name}</h1>
              <p className="text-xs text-slate-400">{user.email}</p>
              <span
                className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  user.role === 'admin'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                {user.role === 'admin' && <Shield className="h-3 w-3" />}
                {user.role}
              </span>
            </div>
          </div>

          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log out
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <Trophy className="h-4 w-4 text-amber-400" />
            <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {stats.totalPoints}
            </div>
            <div className="text-[11px] text-slate-400">Total Points</div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <Target className="h-4 w-4 text-emerald-400" />
            <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {stats.correctPredictions}
            </div>
            <div className="text-[11px] text-slate-400">Exact Picks</div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <Target className="h-4 w-4 text-sky-400" />
            <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {stats.totalPredictions}
            </div>
            <div className="text-[11px] text-slate-400">Predictions</div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <MessageSquare className="h-4 w-4 text-indigo-400" />
            <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {stats.chatMessages}
            </div>
            <div className="text-[11px] text-slate-400">Chat Messages</div>
          </div>
        </div>

        {user.role === 'admin' && (
          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500/20 border border-amber-500/40 px-4 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/30"
            >
              <Shield className="h-4 w-4" />
              Open Admin Simulator Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

