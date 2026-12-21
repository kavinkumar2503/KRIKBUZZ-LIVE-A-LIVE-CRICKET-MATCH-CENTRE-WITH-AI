import React from 'react';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { WsStatus } from '../types';

export const ConnectionBadge: React.FC<{ status: WsStatus }> = ({ status }) => {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-emerald-400">
        <span className="h-2 w-2 rounded-full bg-emerald-400 live-dot" />
        LIVE
      </span>
    );
  }

  if (status === 'replaying') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-sky-400">
        <RefreshCw className="h-3 w-3 animate-spin" />
        SYNCING
      </span>
    );
  }

  if (status === 'reconnecting' || status === 'connecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-amber-400">
        <Wifi className="h-3 w-3 animate-pulse" />
        {status === 'connecting' ? 'CONNECTING' : 'RECONNECTING'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-rose-400">
      <WifiOff className="h-3 w-3" />
      OFFLINE
    </span>
  );
};

