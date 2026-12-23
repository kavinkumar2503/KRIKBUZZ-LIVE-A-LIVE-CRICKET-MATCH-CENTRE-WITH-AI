import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface GroqOptions {
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

/** model -> time until which it is skipped after a 429 */
const pausedUntil = new Map<string, number>();

/**
 * Backup LLM provider, used when Gemini fails. Each model has its own free quota,
 * so they are tried in order. Returns null if none of them can answer.
 */
export async function generateWithGroq(
  prompt: string,
  options: GroqOptions = {}
): Promise<string | null> {
  const apiKey = env.GROQ_API_KEY.trim();
  if (!apiKey) return null;

  const models = env.GROQ_MODELS.split(',').map((m) => m.trim()).filter(Boolean);

  for (const model of models) {
    if ((pausedUntil.get(model) ?? 0) > Date.now()) continue;

    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            ...(options.systemInstruction
              ? [{ role: 'system', content: options.systemInstruction }]
              : []),
            { role: 'user', content: prompt },
          ],
          temperature: options.temperature ?? 0.4,
          // Reasoning models spend part of this budget before writing the answer
          max_completion_tokens: Math.max(options.maxOutputTokens ?? 180, 1024),
          ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }),
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 6000),
      });

      if (!res.ok) {
        logger.warn('Groq API returned non-OK status', { status: res.status, model });
        if (res.status === 429) {
          const seconds = Number(res.headers.get('retry-after')) || 60;
          pausedUntil.set(model, Date.now() + Math.min(seconds, 600) * 1000);
        }
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch (err) {
      logger.warn('Groq API request failed', {
        model,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return null;
}
