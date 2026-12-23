import rateLimit from 'express-rate-limit';
import type { Request, Response, NextFunction } from 'express';
import { RateLimitError } from '../utils/errors.js';

/**
 * General API rate limiter (generous for live dashboards and automated tests).
 */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 3000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    error: 'Too many requests, please try again shortly.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

/**
 * Stricter rate limiter for authentication endpoints.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    error: 'Too many authentication attempts, please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

/**
 * Per-user sliding window chat rate limiter: max 5 messages per 10 seconds per user.
 * Works accurately across tests and single-instance deployments.
 */
const CHAT_WINDOW_MS = 10_000;
const CHAT_MAX_MESSAGES = 5;
const userChatTimestamps = new Map<string, number[]>();

export function chatUserRateLimiter(req: Request, _res: Response, next: NextFunction): void {
  const userId = req.user?.id ?? req.ip ?? 'anonymous';
  const now = Date.now();
  const windowStart = now - CHAT_WINDOW_MS;

  const history = (userChatTimestamps.get(userId) ?? []).filter((ts) => ts > windowStart);
  if (history.length >= CHAT_MAX_MESSAGES) {
    userChatTimestamps.set(userId, history);
    return next(
      new RateLimitError('Chat rate limit exceeded: maximum 5 messages per 10 seconds.')
    );
  }

  history.push(now);
  userChatTimestamps.set(userId, history);
  next();
}

export function resetChatRateLimits(): void {
  userChatTimestamps.clear();
}

