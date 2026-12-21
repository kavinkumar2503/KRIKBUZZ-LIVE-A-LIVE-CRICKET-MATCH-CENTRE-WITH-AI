import type { BallEvent } from '../types';

export function formatBallOver(ball: Pick<BallEvent, 'over' | 'ball'>): string {
  return `${ball.over}.${ball.ball}`;
}

export function getBallChipLabel(ball: {
  runs: number;
  wicket: boolean;
  extraType: string | null;
}): string {
  if (ball.wicket) return ball.runs > 0 ? `W+${ball.runs}` : 'W';
  if (ball.extraType === 'wide') return ball.runs > 1 ? `${ball.runs}Wd` : 'Wd';
  if (ball.extraType === 'no_ball') return ball.runs > 1 ? `${ball.runs}Nb` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.runs}B`;
  if (ball.extraType === 'leg_bye') return `${ball.runs}Lb`;
  return String(ball.runs);
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function formatRelativeDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (typeof err === 'object' && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { error?: string; message?: string } };
      message?: string;
    };
    if (maybeAxios.response?.data?.error) return maybeAxios.response.data.error;
    if (maybeAxios.response?.data?.message) return maybeAxios.response.data.message;
    if (maybeAxios.message) return maybeAxios.message;
  }
  return fallback;
}

