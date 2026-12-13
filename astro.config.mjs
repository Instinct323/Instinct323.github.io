import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import path from 'node:path';
import { readSiteConfig, siteConfigPath } from './src/data/site-config.ts';

const DEV_RESPONSE_DELAY_MS = 500;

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
    plugins: [
      {
        name: 'artificial-delay',
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            // Skip Vite internal requests (HMR, module resolution, etc.)
            // to avoid severely degrading the dev experience.
            if (DEV_RESPONSE_DELAY_MS > 0 && !req.url?.startsWith('/@')) {
              setTimeout(next, DEV_RESPONSE_DELAY_MS);
            } else {
              next();
            }
          });
        },
      },
    ],
  },
});
