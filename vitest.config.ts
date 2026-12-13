import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'astro:assets': path.resolve(__dirname, 'test/mocks/astro-assets.ts'),
      'astro:transitions/client': 'astro/virtual-modules/transitions-swap-functions.js',
      '~': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    reporters: ['minimal'],
    silent: true,
    server: {
      deps: {
        inline: ['astro', '@astrojs/runtime'],
      },
    },
  },
});
