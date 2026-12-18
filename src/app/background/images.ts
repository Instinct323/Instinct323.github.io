import { getImage } from 'astro:assets';
import backgroundDesktopSource from '/content/background/desktop.jpg';
import backgroundMobileSource from '/content/background/mobile.jpg';
import { generateImagePreview } from '~/shared/media/image';
import {
  IMAGE_HIGH_WIDTHS_KEY,
  RESPONSIVE_VIEWPORT_WIDTHS,
  selectCandidateWidthsByPolicy,
} from '~/shared/media/sizing';
import {
  inferCoverWidth,
  LAYOUT_DESKTOP_HEIGHT,
  LAYOUT_MOBILE_HEIGHT,
} from '~/shared/media/layout';
import type { SiteImageConfig } from '~/shared/media/config';

type BackgroundVariantKey = 'mobile' | 'desktop';

export interface LayoutBackgroundData {
  backgroundMobile: Awaited<ReturnType<typeof getImage>>;
  backgroundDesktop: Awaited<ReturnType<typeof getImage>>;
  backgroundMobilePreview: string;
  backgroundDesktopPreview: string;
}

export async function loadLayoutBackgrounds(image: SiteImageConfig): Promise<LayoutBackgroundData> {
  async function loadVariant(key: BackgroundVariantKey, source: typeof backgroundMobileSource) {
    const aspectRatio = source.width / source.height;
    const inferredWidth = inferCoverWidth(
      RESPONSIVE_VIEWPORT_WIDTHS[key],
      key === 'mobile' ? LAYOUT_MOBILE_HEIGHT : LAYOUT_DESKTOP_HEIGHT,
      aspectRatio,
    );
    const width = selectCandidateWidthsByPolicy({
      candidateWidths: image.widths.high,
      inferredWidths: [inferredWidth],
      dprScale: image.dprScale.medium,
      key: `${IMAGE_HIGH_WIDTHS_KEY}.${key}.medium`,
      maxSelectableWidth: source.width,
    })[0];

    return getImage({
      src: source,
      width,
      height: Math.ceil(width / aspectRatio),
      fit: 'cover',
      position: 'center',
      format: 'webp',
      quality: image.quality,
    });
  }

  const [backgroundMobile, backgroundDesktop, backgroundMobilePreview, backgroundDesktopPreview] = await Promise.all([
    loadVariant('mobile', backgroundMobileSource),
    loadVariant('desktop', backgroundDesktopSource),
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
