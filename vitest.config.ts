import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          include: ['{apps,packages,tests}/**/*.test.ts'],
          exclude: ['**/node_modules/**', '**/content-scripts/**'],
        },
      },
      {
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['apps/browser-extension/src/content-scripts/*.test.ts'],
        },
      },
    ],
  },
});
