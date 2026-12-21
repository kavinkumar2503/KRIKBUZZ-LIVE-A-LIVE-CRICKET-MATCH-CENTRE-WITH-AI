import { prisma } from '../config/db.js';
import { moderateChatMessage } from '../ai/moderation.js';
import { ModerationError } from '../utils/errors.js';
import { getMatchOrThrow } from './matchService.js';

export interface FormattedChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  moderationSource: string;
  createdAt: string;
}

type ChatBroadcaster = (matchId: string, msg: FormattedChatMessage) => void;
let chatBroadcaster: ChatBroadcaster | null = null;

export function registerChatBroadcaster(fn: ChatBroadcaster): void {
  chatBroadcaster = fn;
}

/**
 * Sanitize basic HTML/control characters from chat messages.
 */
function sanitizeChatText(input: string): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function postChatMessage(
  matchId: string,
  userId: string,
  rawText: string
): Promise<FormattedChatMessage> {
  await getMatchOrThrow(matchId);

  const text = sanitizeChatText(rawText);
  if (text.length === 0) {
    throw new ModerationError('Chat message cannot be empty after sanitization');
  }

  // CRITICAL: Moderate BEFORE persisting or broadcasting so abusive messages are never published.
  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    throw new ModerationError(moderation.reason ?? 'Message blocked by moderation policy', {
      moderationSource: moderation.source,
    });
  }

  const saved = await prisma.chatMessage.create({
    data: {
      matchId,
      userId,
      text,
      moderationStatus: 'approved',
      moderationSource: moderation.source,
    },
    include: {
      user: { select: { name: true } },
    },
  });

  const formatted: FormattedChatMessage = {
    id: saved.id,
    matchId: saved.matchId,
    userId: saved.userId,
    userName: saved.user.name,
    text: saved.text,
    moderationSource: saved.moderationSource,
    createdAt: saved.createdAt.toISOString(),
  };

  if (chatBroadcaster) {
    chatBroadcaster(matchId, formatted);
  }

  return formatted;
}

export async function getRecentChatMessages(
  matchId: string,
  limit = 60
): Promise<FormattedChatMessage[]> {
  await getMatchOrThrow(matchId);
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 200);

  const messages = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: safeLimit,
    include: {
      user: { select: { name: true } },
    },
  });

  return messages.reverse().map((m) => ({
    id: m.id,
    matchId: m.matchId,
    userId: m.userId,
    userName: m.user.name,
    text: m.text,
    moderationSource: m.moderationSource,
    createdAt: m.createdAt.toISOString(),
  }));
}

