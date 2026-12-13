import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import path from 'node:path';
import { readSiteConfig, siteConfigPath } from './src/app/config.ts';

export default defineConfig({
  site: readSiteConfig().metadata.siteUrl,
  output: 'static',
  publicDir: './content/pub-root',
  image: {
    service: {
      entrypoint: 'astro/assets/services/sharp',
    },
  },
  integrations: [
    sitemap(),
    {
      name: 'site-config-dependency',
      hooks: {
        'astro:config:setup': ({ addWatchFile }) => addWatchFile(siteConfigPath),
      },
    },
  ],
  vite: {
    build: {
      cssMinify: 'esbuild',
    },
    ssr: {
      noExternal: ['@mdit/plugin-katex'],
    },
    resolve: {
      alias: {
        '~': path.resolve('./src'),
      },
    },
  },
});
