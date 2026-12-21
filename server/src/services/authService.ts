import bcrypt from 'bcryptjs';
import { prisma } from '../config/db.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';
import { signToken, type AuthUser } from '../middleware/auth.js';

export interface SignupInput {
  email: string;
  password: string;
  name: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export async function signupUser(input: SignupInput): Promise<AuthResponse> {
  const email = input.email.toLowerCase().trim();
  const name = input.name.trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  // Never trust a role supplied by the frontend — always assign 'fan' on public signup.
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: 'fan',
    },
    select: { id: true, email: true, name: true, role: true },
  });

  const token = signToken(user);
  return { token, user };
}

export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const email = input.email.toLowerCase().trim();

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true, passwordHash: true },
  });

  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const publicUser: AuthUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  const token = signToken(publicUser);
  return { token, user: publicUser };
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
      _count: {
        select: {
          predictions: true,
          chatMessages: true,
        },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  const pointsAgg = await prisma.prediction.aggregate({
    where: { userId, points: { not: null } },
    _sum: { points: true },
  });

  const correctPredictions = await prisma.prediction.count({
    where: { userId, points: 10 },
  });

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    stats: {
      totalPredictions: user._count.predictions,
      correctPredictions,
      totalPoints: pointsAgg._sum.points ?? 0,
      chatMessages: user._count.chatMessages,
    },
  };
}

