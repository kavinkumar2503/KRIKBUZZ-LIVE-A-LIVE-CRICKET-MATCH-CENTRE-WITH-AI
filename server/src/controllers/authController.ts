import type { Request, Response } from 'express';
import { z } from 'zod';
import { getUserProfile, loginUser, signupUser } from '../services/authService.js';

export const signupSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function signupController(req: Request, res: Response): Promise<void> {
  const result = await signupUser(req.body);
  res.status(201).json(result);
}

export async function loginController(req: Request, res: Response): Promise<void> {
  const result = await loginUser(req.body);
  res.status(200).json(result);
}

export async function meController(req: Request, res: Response): Promise<void> {
  const profile = await getUserProfile(req.user!.id);
  res.status(200).json({ user: profile });
}

