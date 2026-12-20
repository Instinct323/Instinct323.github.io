import { readFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import type { HomePageConfig, HomePageCarouselSlideWidth, HomePageFeaturedMediaConfig } from '~/shared/config/home';
import { loadContentImageResolved } from '~/shared/media/image';
import type { ContentImage, ContentImageOptions, ImagePolicy } from '~/shared/media/types';
import { mediumImageOptions, MOBILE_BREAKPOINT } from '~/shared/media/sizing';
import { clamp } from '~/shared/utils';

export type HomeContentWidth = HomePageConfig['layout']['contentWidth'];

export async function heroFontFace(style: 'normal' | 'italic', text: string): Promise<string> {
  if (!text) return '';

  const variant = style === 'normal' ? 'regular' : 'italic';
  const source = await readFile(`src/features/home/cormorant-garamond-${variant}.woff2`);
  const font = await subsetFont(source, text, {
    targetFormat: 'woff2',
    preserveNameIds: [0, 13, 14], // Copyright and license metadata.
  });

  return `@font-face{font-family:"Cormorant Garamond";font-style:${style};font-weight:400;font-display:swap;src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2")}`;
}

// Match shell width tokens and the home editorial layout's border-box padding.
const HOME_CONTAINER_WIDTHS: Record<HomeContentWidth, number> = {
  compact: 768,
  standard: 1152,
  wide: 1280,
};
const CAROUSEL_TABLET_BREAKPOINT = 1024;

/** Uses normalized percentages and the largest container in each CSS breakpoint. */
export function computeCarouselInferredWidths(
  slideWidth: HomePageCarouselSlideWidth,
  contentWidth: HomeContentWidth,
): number[] {
  const cap = HOME_CONTAINER_WIDTHS[contentWidth];
  const width = (viewport: number, percentage: string) => {
    const container = Math.min(viewport, cap) - clamp(viewport * 0.06, 32, 64);
    return Math.ceil(container * Number.parseFloat(percentage) / 100);
  };

  return [
    width(MOBILE_BREAKPOINT, slideWidth.mobile),
    width(Math.min(CAROUSEL_TABLET_BREAKPOINT, cap), slideWidth.tablet),
    width(Math.max(CAROUSEL_TABLET_BREAKPOINT + 1, cap), slideWidth.desktop),
  ];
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
