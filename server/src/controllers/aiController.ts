import type { Request, Response } from 'express';
import { z } from 'zod';
import { getMatchScoreboard } from '../services/matchService.js';
import { askTheMatch } from '../ai/askMatch.js';

export const askMatchSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question is too short')
    .max(300, 'Question cannot exceed 300 characters'),
});

export async function askMatchController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const { scoreboard, cycleBalls } = await getMatchScoreboard(matchId);
  const result = await askTheMatch(req.body.question, scoreboard, cycleBalls);
  res.status(200).json(result);
}

