import { getImage } from 'astro:assets';
import { backgroundDesktopSource, backgroundMobileSource } from '~/core/content/astro-adapter/assets';
import { generateImagePreview } from '~/core/media/image';
import {
  IMAGE_HIGH_WIDTHS_KEY,
  RESPONSIVE_VIEWPORT_WIDTHS,
  selectCandidateWidthsByPolicy,
} from '~/core/media/sizing';
import {
  inferCoverWidth,
  LAYOUT_DESKTOP_HEIGHT,
  LAYOUT_MOBILE_HEIGHT,
} from '~/core/utils/layout';
import type { SiteImageConfig } from '~/features/site/image-config';

type BackgroundVariantKey = 'mobile' | 'desktop';

interface BackgroundVariantInput {
  key: BackgroundVariantKey;
  source: typeof backgroundMobileSource;
}

export interface LayoutBackgroundData {
  backgroundMobile: Awaited<ReturnType<typeof getImage>>;
  backgroundDesktop: Awaited<ReturnType<typeof getImage>>;
  backgroundMobilePreview: string;
  backgroundDesktopPreview: string;
}

export async function loadLayoutBackgrounds(image: SiteImageConfig): Promise<LayoutBackgroundData> {
  const backgroundQuality = image.quality;
  const backgroundWidths = image.widths.high;
  const backgroundDprScale = image.dprScale.medium;

  async function loadVariant(variant: BackgroundVariantInput) {
    const aspectRatio = variant.source.width / variant.source.height;
    const inferredWidth = inferCoverWidth(
      RESPONSIVE_VIEWPORT_WIDTHS[variant.key],
      variant.key === 'mobile' ? LAYOUT_MOBILE_HEIGHT : LAYOUT_DESKTOP_HEIGHT,
      aspectRatio,
    );
    const width = selectCandidateWidthsByPolicy({
      candidateWidths: backgroundWidths,
      inferredWidths: [inferredWidth],
      dprScale: backgroundDprScale,
      key: `${IMAGE_HIGH_WIDTHS_KEY}.${variant.key}.medium`,
      maxSelectableWidth: variant.source.width,
    })[0];

    return getImage({
      src: variant.source,
      width,
      height: Math.ceil(width / aspectRatio),
      fit: 'cover',
      position: 'center',
      format: 'webp',
      quality: backgroundQuality,
    });
  }

  const [backgroundMobile, backgroundDesktop, backgroundMobilePreview, backgroundDesktopPreview] = await Promise.all([
    loadVariant({
      key: 'mobile',
      source: backgroundMobileSource,
    }),
    loadVariant({
      key: 'desktop',
      source: backgroundDesktopSource,
    }),
    generateImagePreview('background/mobile.jpg', 32),
    generateImagePreview('background/desktop.jpg', 32),
  ]);

  return {
    backgroundMobile,
    backgroundDesktop,
    backgroundMobilePreview,
    backgroundDesktopPreview,
  };
}
