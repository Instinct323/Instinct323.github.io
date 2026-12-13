import type { HomePageConfig, HomePageCarouselSlideWidth, HomePageFeaturedMediaConfig } from '~/shared/config/home';
import { loadContentImageResolved } from '~/shared/media/image';
import type { ContentImage, ContentImageOptions, ImagePolicy } from '~/shared/media/types';
import { mediumImageOptions, MOBILE_BREAKPOINT } from '~/shared/media/sizing';

export type HomeContentWidth = HomePageConfig['layout']['contentWidth'];

// Match shell width tokens and the home editorial layout's border-box padding.
const HOME_CONTAINER_WIDTHS: Record<HomeContentWidth, number> = {
  compact: 768,
  standard: 1152,
  wide: 1280,
};
const CAROUSEL_TABLET_BREAKPOINT = 1024;

function computeHomeContainerWidth(viewport: number, contentWidth: HomeContentWidth): number {
  const padding = Math.min(64, Math.max(32, viewport * 0.06));
  return Math.min(viewport, HOME_CONTAINER_WIDTHS[contentWidth]) - padding;
}

/** Uses normalized percentages and the largest container in each CSS breakpoint. */
export function computeCarouselInferredWidths(
  slideWidth: HomePageCarouselSlideWidth,
  contentWidth: HomeContentWidth,
): number[] {
  const containers = {
    mobile: computeHomeContainerWidth(MOBILE_BREAKPOINT, contentWidth),
    tablet: computeHomeContainerWidth(
      Math.min(CAROUSEL_TABLET_BREAKPOINT, HOME_CONTAINER_WIDTHS[contentWidth]),
      contentWidth,
    ),
    desktop: computeHomeContainerWidth(
      Math.max(CAROUSEL_TABLET_BREAKPOINT + 1, HOME_CONTAINER_WIDTHS[contentWidth]),
      contentWidth,
    ),
  };
  return (Object.keys(containers) as Array<keyof HomePageCarouselSlideWidth>)
    .map(key => Math.ceil(containers[key] * Number.parseFloat(slideWidth[key]) / 100));
}

/** Mirrors the home container cap, horizontal padding, and slide-width breakpoints. */
export function createCarouselSizesString(
  slideWidth: HomePageCarouselSlideWidth,
  contentWidth: HomeContentWidth,
): string {
  const size = (percentage: string): string => {
    const fraction = Number.parseFloat(percentage) / 100;
    const scaled = (value: number): number => Number((value * fraction).toFixed(6));

    return `calc(min(${scaled(100)}vw, ${scaled(HOME_CONTAINER_WIDTHS[contentWidth])}px) - clamp(${scaled(32)}px, ${scaled(6)}vw, ${scaled(64)}px))`;
  };

  return [
    `(max-width: ${MOBILE_BREAKPOINT}px) ${size(slideWidth.mobile)}`,
    `(max-width: ${CAROUSEL_TABLET_BREAKPOINT}px) ${size(slideWidth.tablet)}`,
    size(slideWidth.desktop),
  ].join(', ');
}

/** Keeps all configured candidates up to the largest slide's medium-DPR bucket. */
export function computeHomeImageOptions(
  image: ImagePolicy,
  slideWidth: HomePageCarouselSlideWidth,
  contentWidth: HomeContentWidth,
): ContentImageOptions {
  const options = mediumImageOptions(
    image,
    computeCarouselInferredWidths(slideWidth, contentWidth),
    createCarouselSizesString(slideWidth, contentWidth),
  );
  const [maxWidth] = options.widths;

  return {
    ...options,
    widths: image.widths.medium.filter(width => width <= maxWidth),
  };
}

/** Consumes normalized configuration and loads only images used by the homepage. */
export function loadFeaturedSlides(
  image: ImagePolicy,
  featuredMedia: HomePageFeaturedMediaConfig,
  contentWidth: HomeContentWidth,
): ContentImage[] {
  const homeImageOptions = computeHomeImageOptions(image, featuredMedia.carousel.visual.slideWidth, contentWidth);

  return featuredMedia.items.map(path => loadContentImageResolved(`photography/${path}`, homeImageOptions));
}
