import axios from 'axios';
import type {
  AdminStatusResponse,
  AskMatchResponse,
  AuthUser,
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchItem,
  PredictionBucket,
  PredictionItem,
  ScoreboardSnapshot,
} from '../types';

const TOKEN_STORAGE_KEY = 'krikbuzz_auth_token';

const baseURL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

export const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
}

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth APIs
export async function signupApi(input: { email: string; password: string; name: string }) {
  const { data } = await api.post<{ token: string; user: AuthUser }>('/auth/signup', input);
  return data;
}

export async function loginApi(input: { email: string; password: string }) {
  const { data } = await api.post<{ token: string; user: AuthUser }>('/auth/login', input);
  return data;
}

export async function getMeApi() {
  const { data } = await api.get<{ user: AuthUser }>('/auth/me');
  return data.user;
}

// Match APIs
export async function getMatchesApi() {
  const { data } = await api.get<{ matches: MatchItem[] }>('/matches');
  return data.matches;
}

export async function getMatchDetailApi(matchId: string) {
  const { data } = await api.get<{ match: MatchItem; scoreboard: ScoreboardSnapshot }>(
    `/matches/${matchId}`
  );
  return data;
}

export async function getBallsSinceApi(matchId: string, since = 0, limit = 300) {
  const { data } = await api.get<{ balls: BallEvent[] }>(`/matches/${matchId}/balls`, {
    params: { since, limit },
  });
  return data.balls;
}

// Predictions & Leaderboard APIs
export async function submitPredictionApi(
  matchId: string,
  input: { innings: number; over: number; bucket: PredictionBucket }
) {
  const { data } = await api.post<{ prediction: PredictionItem }>(
    `/matches/${matchId}/predictions`,
    input
  );
  return data.prediction;
}

export async function getMyPredictionsApi(matchId: string) {
  const { data } = await api.get<{ predictions: PredictionItem[] }>(
    `/matches/${matchId}/predictions/me`
  );
  return data.predictions;
}

export async function getLeaderboardApi(matchId: string) {
  const { data } = await api.get<{ leaderboard: LeaderboardEntry[] }>(
    `/matches/${matchId}/leaderboard`
  );
  return data.leaderboard;
}

// Chat APIs
export async function getChatHistoryApi(matchId: string, limit = 60) {
  const { data } = await api.get<{ messages: ChatMessage[] }>(`/matches/${matchId}/chat`, {
    params: { limit },
  });
  return data.messages;
}

export async function postChatMessageApi(matchId: string, text: string) {
  const { data } = await api.post<{ message: ChatMessage }>(`/matches/${matchId}/chat`, {
    text,
  });
  return data.message;
}

// AI APIs
export async function askMatchApi(matchId: string, question: string) {
  const { data } = await api.post<AskMatchResponse>(`/matches/${matchId}/ask`, {
    question,
  });
  return data;
}

// Admin APIs
export async function getAdminStatusApi(matchId: string) {
  const { data } = await api.get<AdminStatusResponse>(`/matches/${matchId}/admin`);
  return data;
}

export async function simulateActionApi(
  matchId: string,
  input: {
    action: 'step' | 'start' | 'stop' | 'new_cycle';
    outcome?: string;
    intervalMs?: number;
  }
) {
  const { data } = await api.post(`/matches/${matchId}/simulate`, input);
  return data;
}

export function buildWsUrl(matchId: string, since: number): string {
  const custom = import.meta.env.VITE_WS_URL?.trim();
  if (custom) {
    const clean = custom.replace(/\/$/, '');
    return `${clean}?matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

