import { describe, expect, it, vi } from 'vitest';
import { parseBatchReply, queueCommentary } from './commentaryBatch.js';

const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  updateMany: vi.fn(async () => ({ count: 1 })),
}));
vi.mock('../config/db.js', () => ({ prisma: { ball: { updateMany: mocks.updateMany } } }));
vi.mock('../config/env.js', () => ({ env: {}, isGeminiConfigured: true }));
vi.mock('./gemini.js', () => ({ generateWithGemini: mocks.generate }));

const job = (seq: number) => ({
  ballId: `ball-${seq}`,
  seq,
  matchId: 'demo',
  input: {
    innings: 1, over: 0, ball: seq, runs: 1, extras: 0, extraType: null,
    wicket: false, dismissalType: null, batsman: 'A', bowler: 'B',
  },
});

describe('commentary batching', () => {
  it('skips AI when nobody is watching', () => {
    for (let seq = 1; seq <= 5; seq++) queueCommentary(job(seq), 0, vi.fn());
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('sends one request for 5 balls and publishes each line', async () => {
    mocks.generate.mockResolvedValue(
      JSON.stringify([1, 2, 3, 4, 5].map((seq) => ({ seq, line: `Line ${seq}` })))
    );
    const publish = vi.fn();
    for (let seq = 1; seq <= 5; seq++) queueCommentary(job(seq), 1, publish);
    await vi.waitFor(() => expect(publish).toHaveBeenCalledTimes(5));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });

  it('skips malformed replies', () => {
    const lines = parseBatchReply('[{"seq":1,"line":" Four! "},{"seq":"2","line":"x"},null]');
    expect([...lines]).toEqual([[1, 'Four!']]);
    expect(parseBatchReply('not json').size).toBe(0);
  });
});
