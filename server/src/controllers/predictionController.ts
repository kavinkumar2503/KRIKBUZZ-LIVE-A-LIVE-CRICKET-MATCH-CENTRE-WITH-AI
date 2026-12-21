import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  getLeaderboard,
  getUserPredictions,
  submitPrediction,
} from '../services/predictionService.js';

export const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(0).max(49),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

export async function createPredictionController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const prediction = await submitPrediction({
    userId: req.user!.id,
    matchId,
    innings: req.body.innings,
    over: req.body.over,
    bucket: req.body.bucket,
  });
  res.status(201).json({ prediction });
}

export async function getMyPredictionsController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const predictions = await getUserPredictions(matchId, req.user!.id);
  res.status(200).json({ predictions });
}

export async function getLeaderboardController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const leaderboard = await getLeaderboard(matchId);
  res.status(200).json({ leaderboard });
}

