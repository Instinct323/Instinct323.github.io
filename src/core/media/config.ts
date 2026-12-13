import { assertStrictlyIncreasingPositiveWidths, IMAGE_MEDIUM_WIDTHS_KEY, IMAGE_HIGH_WIDTHS_KEY } from './sizing.ts';
import { assertPositiveScale } from '../validation/assert.ts';
import type { ImagePolicy } from './types';

export function assertImagePolicy(image: ImagePolicy): void {
  assertStrictlyIncreasingPositiveWidths(image.widths?.medium, IMAGE_MEDIUM_WIDTHS_KEY);
  assertStrictlyIncreasingPositiveWidths(image.widths?.high, IMAGE_HIGH_WIDTHS_KEY);

  assertPositiveScale(image.dprScale?.low, 'image.dprScale.low');
  assertPositiveScale(image.dprScale?.medium, 'image.dprScale.medium');
  assertPositiveScale(image.dprScale?.high, 'image.dprScale.high');
}
