import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateWithGemini } from './gemini.js';

vi.mock('../config/env.js', () => ({
  env: { GEMINI_API_KEY: 'g', GEMINI_MODEL: 'gm', GROQ_API_KEY: 'q', GROQ_MODELS: 'first,second' },
  isGeminiConfigured: true,
}));
vi.mock('../utils/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));

const reply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

describe('LLM fallback', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('moves to the backup models when quotas are used up, then skips the paused one', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429 })) // Gemini
      .mockResolvedValueOnce(new Response('', { status: 429 })) // first Groq model
      .mockResolvedValueOnce(reply('From second'))
      .mockResolvedValueOnce(new Response('', { status: 429 })) // Gemini again
      .mockResolvedValueOnce(reply('Second again'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await generateWithGemini('hi')).toBe('From second');
    expect(await generateWithGemini('hi')).toBe('Second again');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
