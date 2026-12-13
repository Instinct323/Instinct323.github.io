import type { HomePageCarouselConfig } from '../config/home';
import { assertFiniteNumber, assertObject, assertPositiveIntegerArray, assertPositiveScale, assertString } from '../validation.ts';
import { IMAGE_LOADING_EFFECT_NAMES, type ImageLoadingEffectName } from './image-effects.ts';
import { assertStrictlyIncreasingPositiveWidths, IMAGE_MEDIUM_WIDTHS_KEY, IMAGE_HIGH_WIDTHS_KEY, type GridDefinition } from './sizing.ts';
import type { ImagePolicy } from './types';

export type GridColumns = GridDefinition['columns'];

export interface SiteImageConfig extends ImagePolicy {
  placeholderEffect: ImageLoadingEffectName;
}

export interface MediaConfig {
  grid: GridDefinition;
  image: SiteImageConfig;
  homepage: {
    featured: string[];
    carousel: HomePageCarouselConfig;
  };
}

export function assertImagePolicy(image: ImagePolicy): void {
  assertStrictlyIncreasingPositiveWidths(image.widths?.medium, IMAGE_MEDIUM_WIDTHS_KEY);
  assertStrictlyIncreasingPositiveWidths(image.widths?.high, IMAGE_HIGH_WIDTHS_KEY);

  assertPositiveScale(image.dprScale?.low, 'image.dprScale.low');
  assertPositiveScale(image.dprScale?.medium, 'image.dprScale.medium');
  assertPositiveScale(image.dprScale?.high, 'image.dprScale.high');
}

const IMAGE_LOADING_EFFECT_NAME_SET = new Set<string>(IMAGE_LOADING_EFFECT_NAMES);

function isImageLoadingEffectName(value: string): value is ImageLoadingEffectName {
  return IMAGE_LOADING_EFFECT_NAME_SET.has(value);
}

export function resolveImagePlaceholderEffectConfig(config: unknown): SiteImageConfig['placeholderEffect'] {
  const effectName = assertString(config, 'image.placeholderEffect');

  if (!isImageLoadingEffectName(effectName)) {
    throw new Error(
      `Missing or invalid image.placeholderEffect (must be one of: ${IMAGE_LOADING_EFFECT_NAMES.join(', ')})`,
    );
  }

  return effectName;
}

export function resolveSiteImageConfig(config: unknown): SiteImageConfig {
  const source = assertObject<Partial<SiteImageConfig>>(config, 'image');
  const format = assertString(source.format, 'image.format');
  const quality = source.quality;

  if (typeof quality !== 'number' || !Number.isInteger(quality) || quality < 1 || quality > 100) {
    throw new Error('Missing or invalid image.quality (must be an integer in [1, 100])');
  }

  const widths = source.widths;
  const widthConfig = assertObject<SiteImageConfig['widths']>(widths, 'image.widths');

  const dprScale = assertObject<SiteImageConfig['dprScale']>(source.dprScale, 'image.dprScale');

  const lowScale = assertFiniteNumber(dprScale.low, 'image.dprScale.low');
  const mediumScale = assertFiniteNumber(dprScale.medium, 'image.dprScale.medium');
  const highScale = assertFiniteNumber(dprScale.high, 'image.dprScale.high');
  if (lowScale <= 0 || mediumScale <= 0 || highScale <= 0) {
    throw new Error('Missing or invalid image.dprScale values (must be > 0)');
  }

  return {
    format,
    quality,
    widths: {
      medium: assertPositiveIntegerArray(widthConfig.medium, 'image.widths.medium'),
      high: assertPositiveIntegerArray(widthConfig.high, 'image.widths.high'),
    },
    dprScale: {
      low: lowScale,
      medium: mediumScale,
      high: highScale,
    },
    placeholderEffect: resolveImagePlaceholderEffectConfig(source.placeholderEffect),
  };
}

export function assertMediaConfigShape(config: unknown): void {
  const media = assertObject<Partial<MediaConfig>>(config, 'media');
  if (!media.grid?.columns || !media.image || !media.homepage?.carousel) {
    throw new Error('Invalid site config: missing media grid/image/carousel settings.');
  }
  assertImagePolicy(media.image);
}
