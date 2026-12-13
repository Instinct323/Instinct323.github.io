import { assertObject, assertPositiveScale, assertString } from '../validation.ts';
import { IMAGE_LOADING_EFFECT_NAMES, type ImageLoadingEffectName } from './image-effects.ts';
import { assertStrictlyIncreasingPositiveWidths, IMAGE_MEDIUM_WIDTHS_KEY, IMAGE_HIGH_WIDTHS_KEY, type GridDefinition } from './sizing.ts';
import type { ImagePolicy } from './types';

export type GridColumns = GridDefinition['columns'];

export interface SiteImageConfig extends ImagePolicy {
  placeholderEffect: ImageLoadingEffectName;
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

  const lowScale = assertPositiveScale(dprScale.low, 'image.dprScale.low');
  const mediumScale = assertPositiveScale(dprScale.medium, 'image.dprScale.medium');
  const highScale = assertPositiveScale(dprScale.high, 'image.dprScale.high');
  const mediumWidths = assertStrictlyIncreasingPositiveWidths(widthConfig.medium, IMAGE_MEDIUM_WIDTHS_KEY);
  const highWidths = assertStrictlyIncreasingPositiveWidths(widthConfig.high, IMAGE_HIGH_WIDTHS_KEY);

  return {
    format,
    quality,
    widths: {
      medium: mediumWidths,
      high: highWidths,
    },
    dprScale: {
      low: lowScale,
      medium: mediumScale,
      high: highScale,
    },
    placeholderEffect: resolveImagePlaceholderEffectConfig(source.placeholderEffect),
  };
}
