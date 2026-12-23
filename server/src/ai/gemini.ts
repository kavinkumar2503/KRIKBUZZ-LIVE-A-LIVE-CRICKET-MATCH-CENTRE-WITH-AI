import { env, isGeminiConfigured } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { generateWithGroq } from './groq.js';

interface GeminiOptions {
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  responseMimeType?: 'text/plain' | 'application/json';
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

export function getGeminiStatus(): { configured: boolean; model: string } {
  return { configured: isGeminiConfigured, model: env.GEMINI_MODEL };
}

/** Ask Gemini first and fall back to Groq when it cannot answer. */
export async function generateWithGemini(
  prompt: string,
  options: GeminiOptions = {}
): Promise<string | null> {
  if (!isGeminiConfigured) {
    return null;
  }
  return (await callGemini(prompt, options)) ?? generateWithGroq(prompt, options);
}

/**
 * Call Google Gemini REST API from the backend only.
 * Never exposes the API key to client code or logs.
 * Returns null if not configured, timed out, or on API error.
 */
async function callGemini(prompt: string, options: GeminiOptions): Promise<string | null> {
  const timeoutMs = options.timeoutMs ?? 6000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.GEMINI_MODEL
    )}:generateContent`;

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 180,
        ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
      },
    };

    if (options.systemInstruction) {
      body.systemInstruction = {
        parts: [{ text: options.systemInstruction }],
      };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      logger.warn('Gemini API returned non-OK status', { status: res.status });
      return null;
    }

    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text && text.length > 0 ? text : null;
  } catch (err) {
    logger.warn('Gemini API request failed; using fallback', {
      reason: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

