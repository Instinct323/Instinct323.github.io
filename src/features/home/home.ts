import { assertPositiveScale, assertPositiveInteger, assertString } from '~/shared/validation';
import type { MediaConfig } from '~/shared/media/config';
import { loadContentImageResolved, normalizeContentImagePath } from '~/shared/media/image';
import type { ContentImage, ContentImageOptions } from '~/shared/media/types';
import { computeContentImageOptionsFromConfig } from '~/shared/media/surface';
import {
  IMAGE_MEDIUM_WIDTHS_KEY,
  computeCarouselInferredWidths,
  selectCandidateWidthsByPolicy,
} from '~/shared/media/sizing';

export interface ValidatedHomepageGalleryConfig {
  featured: string[];
  widths: number[];
}

/**
 * Retrieves the homepage gallery configuration with fail-fast validation.
 * Misconfiguration causes an immediate build failure rather than silent runtime breakage.
 */
export function getValidatedHomepageGalleryConfig(
  mediaConfig: MediaConfig,
): ValidatedHomepageGalleryConfig {
  const homepageConfig = mediaConfig.homepage;
  const featured = homepageConfig?.featured;
  const carousel = homepageConfig?.carousel;
  const globalImage = mediaConfig.image;

  if (!Array.isArray(featured)) {
    throw new Error('Invalid homepage.featured: expected an array of image paths relative to content/photography/.');
  }

  assertString(globalImage?.format, 'image.format');
  assertPositiveInteger(globalImage?.quality, 'image.quality');

  if (!carousel || typeof carousel !== 'object') {
    throw new Error('Invalid homepage.carousel: expected carousel settings.');
  }

  const homepageDprScale = assertPositiveScale(
    globalImage.dprScale.medium,
    'image.dprScale.medium',
  );

  const inferredWidths = computeCarouselInferredWidths(carousel.visual.slideWidth);
  const widths = selectCandidateWidthsByPolicy({
    candidateWidths: globalImage.widths.medium,
    inferredWidths,
    dprScale: homepageDprScale,
    key: IMAGE_MEDIUM_WIDTHS_KEY,
  });

  const resolvedFeatured = featured.map((entry, index) => {
    const rawPath = typeof entry === 'string' ? entry.trim() : '';
    if (!rawPath) {
      throw new Error(`Invalid homepage.featured[${index}]: expected a non-empty string path relative to content/photography/.`);
    }
    const normalizedPath = normalizeContentImagePath(`photography/${rawPath}`);

    if (!normalizedPath || !normalizedPath.startsWith('photography/')) {
      throw new Error(`Invalid homepage.featured[${index}]: "${rawPath}" is not a valid content/photography image path.`);
    }

    return normalizedPath;
  });

  return {
    featured: resolvedFeatured,
    widths,
  };
}

/** Resolves configured featured images in configuration order, without building the full gallery. */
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

/** Validates home configuration and loads only images consumed by the homepage. */
export async function loadFeaturedSlides(mediaConfig: MediaConfig): Promise<ContentImage[]> {
  const homepageGalleryConfig = getValidatedHomepageGalleryConfig(mediaConfig);
  const homeImageOptions = computeContentImageOptionsFromConfig(
    mediaConfig,
    'home',
    {},
    homepageGalleryConfig.widths,
  );

  return loadFeaturedSlidesForHomepage(
    homepageGalleryConfig.featured,
    homeImageOptions,
    loadContentImageResolved,
  );
}
