import { loadContentImageResolved } from '~/core/media/image';
import type { ContentImage, ContentImageOptions } from '~/core/media/types';
import { computeContentImageOptionsFromConfig } from '~/core/media/surface';
import { getValidatedHomepageGalleryConfig } from '~/features/home/gallery-config';
import type { MediaConfig } from '~/features/site/types';

/**
 * Resolves only configured featured images, in configuration order.
 * Photo renders variants at the actual image usage site; this loader does not
 * construct the full gallery or precompute disposable image URL payloads.
 *
 * The `loadContentImage` parameter is the dependency-injection seam used
 * by tests to swap in deterministic content images; production code passes
 * `loadContentImageResolved` from `~/core/media/image`.
 */
export async function loadFeaturedSlidesForHomepage(
  featuredPaths: string[],
  homeImageOptions: ContentImageOptions,
  loadContentImage: (_path: string, _options: ContentImageOptions) => ContentImage | null | Promise<ContentImage | null>,
): Promise<ContentImage[]> {
  return Promise.all(featuredPaths.map(async (path) => {
    const image = await loadContentImage(path, homeImageOptions);

    if (!image) {
      throw new Error(`Invalid homepage.featured: failed to load validated image "${path}".`);
    }

    return image;
  }));
}

/**
 * Production entry point: receives MediaConfig, validates the homepage
 * gallery config, computes home image options, and delegates to
 * `loadFeaturedSlidesForHomepage` with the standard image loader.
 */
export async function loadFeaturedSlides(mediaConfig: MediaConfig): Promise<ContentImage[]> {
  const homepageGalleryConfig = getValidatedHomepageGalleryConfig(mediaConfig);
  const homeImageOptions = computeContentImageOptionsFromConfig(
    mediaConfig,
    'home',
    {},
    homepageGalleryConfig.image.widths,
  );

  return loadFeaturedSlidesForHomepage(
    homepageGalleryConfig.featured,
    homeImageOptions,
    loadContentImageResolved,
  );
}
