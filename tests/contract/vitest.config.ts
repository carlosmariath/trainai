import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/contract/**/*.test.ts'],
    passWithNoTests: true,
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../../src/shared'),
      '@engine': path.resolve(__dirname, '../../src/engine'),
      '@main': path.resolve(__dirname, '../../src/main'),
    },
  },
});
