import React from 'react';

export const ScoreboardSkeleton: React.FC = () => (
  <div className="glass-panel rounded-2xl p-5 sm:p-6 animate-pulse">
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-3">
        <div className="h-4 w-36 rounded bg-slate-800" />
        <div className="h-12 w-48 rounded bg-slate-800" />
        <div className="h-4 w-56 rounded bg-slate-800/70" />
      </div>
      <div className="hidden sm:grid grid-cols-3 gap-3">
        <div className="h-16 w-24 rounded-xl bg-slate-800/70" />
        <div className="h-16 w-24 rounded-xl bg-slate-800/70" />
        <div className="h-16 w-24 rounded-xl bg-slate-800/70" />
      </div>
    </div>
    <div className="mt-5 flex gap-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="h-7 w-7 rounded-full bg-slate-800" />
      ))}
    </div>
  </div>
);

export const ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="space-y-3 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 rounded-xl bg-slate-800/40 p-3">
        <div className="h-8 w-8 rounded-full bg-slate-800 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-3/4 rounded bg-slate-800" />
          <div className="h-3 w-1/2 rounded bg-slate-800/70" />
        </div>
      </div>
    ))}
  </div>
);

