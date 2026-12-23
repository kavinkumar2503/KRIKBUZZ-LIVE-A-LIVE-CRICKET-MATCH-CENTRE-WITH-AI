import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

// Load env from server/.env or workspace root .env
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/krikbuzz_live?schema=public'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('dev-only-krikbuzz-live-jwt-secret-change-me'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ADMIN_EMAIL: z.string().email().default('admin@krikbuzz.live'),
  ADMIN_PASSWORD: z.string().min(6).default('admin12345'),
  ADMIN_NAME: z.string().min(1).default('Krikbuzz Admin'),
  DEMO_FAN_EMAIL: z.string().email().default('fan@krikbuzz.live'),
  DEMO_FAN_PASSWORD: z.string().min(6).default('password123'),
  DEMO_FAN_NAME: z.string().min(1).default('Cricket Fan'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODELS: z.string().default('openai/gpt-oss-20b,openai/gpt-oss-120b'),
  SIMULATOR_AUTO_START: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(60000).default(3000),
  SIMULATOR_OVERS_PER_INNINGS: z.coerce.number().int().min(1).max(50).default(20),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isGeminiConfigured = env.GEMINI_API_KEY.trim().length > 0;

