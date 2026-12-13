import type { MediaConfig, SiteConfig } from './types';
import { assertImagePolicy } from '../../core/media/config.ts';
import { assertObject } from '../../core/validation/assert.ts';

export function assertMediaConfigShape(config: unknown): void {
  const media = assertObject<Partial<MediaConfig>>(config, 'media');
  if (!media.grid?.columns || !media.image || !media.homepage?.carousel) {
    throw new Error('Invalid site config: missing media grid/image/carousel settings.');
  }
  assertImagePolicy(media.image);
}

/** Projects the configuration already validated by the shared site entry. */
export function resolveMediaConfig(config: SiteConfig): MediaConfig {
  return {
    grid: config.photography.grid,
    image: config.image,
    homepage: {
      featured: config.home.featuredMedia.items,
      carousel: config.home.featuredMedia.carousel,
    },
  };
}
