import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { readSiteConfig, siteConfigPath } from './src/app/config.ts';

function siteConfigReload() {
  let timer;
  let previous = readFileSync(siteConfigPath, 'utf8');
  let observed = previous;
  let modifiedAt = statSync(siteConfigPath).mtimeMs;
  let changedAt;
  let configError;

  return {
    name: 'site-config-reload',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((_request, _response, next) => next(configError));

      // Poll only this small file: Windows edits on WSL mounts can miss fs events.
      timer = setInterval(() => {
        try {
          const current = readFileSync(siteConfigPath, 'utf8');
          const currentModifiedAt = statSync(siteConfigPath).mtimeMs;
          if (current !== observed || currentModifiedAt !== modifiedAt) {
            observed = current;
            modifiedAt = currentModifiedAt;
            changedAt = Date.now();
            return;
          }
          // Wait for two quiet seconds before validating.
          if (changedAt === undefined || Date.now() - changedAt < 2000) return;
          if (current === previous && !configError) {
            changedAt = undefined;
            return;
          }
          readSiteConfig();
          previous = current;
          changedAt = undefined;
          configError = undefined;
          // Reuse Astro's config restart to invalidate cached SSR modules and refresh pages.
          server.watcher.emit('change', siteConfigPath);
        } catch (error) {
          if (configError?.message === error.message) return;
          configError = error;
          server.config.logger.error(error.message);
          server.hot.send({
            type: 'error',
            err: { message: error.message, stack: error.stack },
          });
        }
      }, 300);
      timer.unref();
    },
    closeBundle() {
      clearInterval(timer);
    },
  };
}

export default defineConfig({
  site: readSiteConfig().metadata.siteUrl,
  output: 'static',
  build: { inlineStylesheets: 'always' },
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
    plugins: [siteConfigReload()],
    server: {
      // The targeted poll above owns this file; keep native events for everything else.
      watch: { ignored: [siteConfigPath.replaceAll('\\', '/')] },
    },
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
