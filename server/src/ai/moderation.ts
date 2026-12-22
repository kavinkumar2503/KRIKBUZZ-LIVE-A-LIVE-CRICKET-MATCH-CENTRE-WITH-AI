import { generateWithGemini } from './gemini.js';
import { isGeminiConfigured } from '../config/env.js';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  source: 'gemini' | 'fallback_rules';
}

// Clearly documented deterministic fallback patterns when Gemini API is unavailable.
const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(kill\s+you|kill\s+yourself|i\s+will\s+hurt|murder\s+you|death\s+threat|die\s+you)\b/i,
    reason: 'Threatening or violent language is not allowed.',
  },
  {
    pattern: /\b(fuck|fucking|fucker|motherfucker|shithead|asshole|bitch|bastard|cunt|dickhead|slut|whore)\b/i,
    reason: 'Profane or abusive language is not allowed.',
  },
  {
    pattern: /\b(nigger|nigga|faggot|retard|retarded|kike|chink|spic)\b/i,
    reason: 'Hate speech or slurs are strictly prohibited.',
  },
  {
    pattern: /\b(stupid\s+idiot|hate\s+all|go\s+to\s+hell|you\s+are\s+trash|scum|loser\s+die)\b/i,
    reason: 'Harassment or abusive language is not allowed.',
  },
  {
    pattern: /(buy\s+crypto|free\s+money\s+click|telegram\s+@\w+|whatsapp\s+\+?\d{7,})/i,
    reason: 'Spam or promotional content is not allowed.',
  },
];

function runFallbackModeration(text: string): ModerationResult {
  const normalized = text.trim();
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return {
        allowed: false,
        reason: rule.reason,
        source: 'fallback_rules',
      };
    }
  }
  return { allowed: true, source: 'fallback_rules' };
}

/**
 * Moderate a fan chat message BEFORE persisting or broadcasting it.
 * Uses Gemini when configured, and falls back explicitly to documented rule-based
 * moderation when Gemini is not configured or unavailable.
 */
export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  // Always apply critical hard-block safety rules first for instant protection.
  const localCheck = runFallbackModeration(text);
  if (!localCheck.allowed) {
    return localCheck;
  }

  if (!isGeminiConfigured) {
    return { allowed: true, source: 'fallback_rules' };
  }

  const prompt = [
    'Classify whether this live cricket fan chat message is safe to publish.',
    'Block abusive, harassing, hateful, violent, threatening, sexually explicit messages, and advertising or scam links. Allow all other harmless messages, even if off-topic or about testing the app.',
    'Allow normal sports banter and excitement (e.g. "What a six!", "Great bowling!").',
    'Respond with strict JSON: {"allowed": true|false, "reason": "short reason if blocked"}.',
    `Message: ${JSON.stringify(text)}`,
  ].join('\n');

  const raw = await generateWithGemini(prompt, {
    systemInstruction: 'You are a strict chat safety moderator. Output valid JSON only.',
    temperature: 0,
    maxOutputTokens: 80,
    timeoutMs: 4500,
    responseMimeType: 'application/json',
  });

  if (!raw) {
    // Clearly report that fallback rules were used (never claim AI succeeded)
    return { allowed: true, source: 'fallback_rules' };
  }

  try {
    const parsed = JSON.parse(raw) as { allowed?: boolean; reason?: string };
    if (typeof parsed.allowed === 'boolean') {
      return {
        allowed: parsed.allowed,
        reason: parsed.allowed
          ? undefined
          : parsed.reason || 'Message flagged by AI moderation.',
        source: 'gemini',
      };
    }
  } catch {
    // Malformed AI output falls back honestly
  }

  return { allowed: true, source: 'fallback_rules' };
}

