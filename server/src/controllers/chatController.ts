import type { Request, Response } from 'express';
import { z } from 'zod';
import { getRecentChatMessages, postChatMessage } from '../services/chatService.js';

export const chatMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(300, 'Message cannot exceed 300 characters'),
});

export async function postChatController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const message = await postChatMessage(matchId, req.user!.id, req.body.text);
  res.status(201).json({ message });
}

export async function getChatController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const limitRaw = req.query.limit;
  const limit = typeof limitRaw === 'string' && limitRaw.length > 0 ? Number(limitRaw) : 60;
  const messages = await getRecentChatMessages(matchId, limit);
  res.status(200).json({ messages });
}

