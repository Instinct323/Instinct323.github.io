import type { ImageLoadingEffectName } from './image-effects';
import type { GridDefinition } from '~/core/media/sizing';
import type { ImagePolicy } from '~/core/media/types';

export type GridColumns = GridDefinition['columns'];

export interface SiteImageConfig extends ImagePolicy {
  placeholderEffect: ImageLoadingEffectName;
}

export interface HomePageImageConfig {
  quality: number;
  widths: number[];
  format: string;
}
