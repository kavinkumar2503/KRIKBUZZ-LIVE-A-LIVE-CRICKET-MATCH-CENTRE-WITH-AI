import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Radio,
  Shield,
  Sparkles,
  Target,
  Trophy,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatchContext } from '../context/MatchContext';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { OfflineBanner } from '../components/OfflineBanner';

const NAV_ITEMS = [
  { to: '/', label: 'Match Centre', icon: LayoutDashboard, end: true },
  { to: '/match', label: 'Scorecard', icon: BarChart3 },
  { to: '/commentary', label: 'Commentary', icon: Radio },
  { to: '/predictions', label: 'Predictions', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask AI', icon: Sparkles },
];

export const MainLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { wsStatus } = useMatchContext();

  return (
    <div className="min-h-screen bg-[#060b14] text-slate-100">
      <header className="glass-header sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {/* Top row */}
          <div className="flex h-14 items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 font-black shadow-[0_0_20px_rgba(16,185,129,0.35)]">
                K
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-white">
                  KRIKBUZZ
                </span>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-400">
                  LIVE
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2.5">
              <ConnectionBadge status={wsStatus} />

              {user ? (
                <div className="flex items-center gap-2">
                  {user.role === 'admin' && (
                    <Link
                      to="/admin"
                      className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      Admin
                    </Link>
                  )}
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
                  >
                    <User className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="hidden sm:inline max-w-[110px] truncate">{user.name}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    title="Log out"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Link
                    to="/login"
                    className="rounded-lg border border-slate-700/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:text-white"
                  >
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    className="hidden sm:inline-flex rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Navigation strip (horizontally scrollable on mobile) */}
          <nav
            aria-label="Primary Navigation"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-slate-800/60 py-1.5"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-white'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </NavLink>
            ))}
            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `inline-flex sm:hidden shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'text-amber-400/80 border border-transparent hover:text-amber-300'
                  }`
                }
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </NavLink>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">
        <OfflineBanner />
        <Outlet />
      </main>

      <footer className="mt-10 border-t border-slate-800/60 py-5 text-center text-[11px] text-slate-500">
        KRIKBUZZ LIVE — Real-Time Cricket Match Centre with AI • Live PostgreSQL + WebSocket stream
      </footer>
    </div>
  );
};

