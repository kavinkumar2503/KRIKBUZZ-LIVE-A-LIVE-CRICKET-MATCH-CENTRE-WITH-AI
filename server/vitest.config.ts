import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    env: { GEMINI_API_KEY: '', GROQ_API_KEY: '' },
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
    include: ['src/**/*.test.ts'],
  },
});

