import React from 'react';

interface BallBadgeProps {
  label: string;
  runs: number;
  wicket: boolean;
  extraType: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export const BallBadge: React.FC<BallBadgeProps> = ({
  label,
  runs,
  wicket,
  extraType,
  size = 'md',
}) => {
  let colorClass = 'bg-slate-800/90 text-slate-300 border-slate-700/80';

  if (wicket) {
    colorClass = 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-[0_0_12px_rgba(244,63,94,0.2)]';
  } else if (extraType === 'wide' || extraType === 'no_ball' || extraType === 'bye' || extraType === 'leg_bye') {
    colorClass = 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  } else if (runs >= 6) {
    colorClass =
      'bg-emerald-500/25 text-emerald-300 border-emerald-400/60 shadow-[0_0_14px_rgba(16,185,129,0.28)]';
  } else if (runs === 4) {
    colorClass =
      'bg-sky-500/20 text-sky-300 border-sky-400/50 shadow-[0_0_12px_rgba(56,189,248,0.22)]';
  } else if (runs > 0) {
    colorClass = 'bg-slate-700/70 text-white border-slate-600/80';
  }

  const sizeClass =
    size === 'sm'
      ? 'h-6 min-w-6 px-1.5 text-[10px]'
      : size === 'lg'
        ? 'h-9 min-w-9 px-2.5 text-sm'
        : 'h-7 min-w-7 px-2 text-xs';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border font-mono font-bold tracking-tight tabular-nums ${sizeClass} ${colorClass}`}
    >
      {label}
    </span>
  );
};

