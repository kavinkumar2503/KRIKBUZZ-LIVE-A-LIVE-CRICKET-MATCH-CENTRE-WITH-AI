import { describe, expect, it } from 'vitest';
import type { Request, Response } from 'express';
import { chatUserRateLimiter, resetChatRateLimits } from './rateLimit.js';
import { RateLimitError } from '../utils/errors.js';

function callLimiter(userId: string): unknown {
  const req = { user: { id: userId }, ip: '127.0.0.1' } as unknown as Request;
  const res = {} as Response;
  let capturedErr: unknown = null;
  chatUserRateLimiter(req, res, (err?: unknown) => {
    capturedErr = err ?? null;
  });
  return capturedErr;
}

describe('Chat per-user rate limiter (5 msgs / 10s)', () => {
  it('allows 5 messages and blocks the 6th with 429 RateLimitError', () => {
    resetChatRateLimits();

    for (let i = 1; i <= 5; i++) {
      expect(callLimiter('user-1')).toBeNull();
    }

    const sixth = callLimiter('user-1');
    expect(sixth).toBeInstanceOf(RateLimitError);
    expect((sixth as RateLimitError).statusCode).toBe(429);

    // Different user should NOT be affected
    expect(callLimiter('user-2')).toBeNull();
  });
});

