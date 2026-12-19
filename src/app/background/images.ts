import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import type { SiteConfig } from '../config';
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

const sources = import.meta.glob<ImageMetadata>('/content/background/*.{jpg,jpeg,png,webp}', {
  import: 'default',
  eager: true,
});

export interface LayoutBackgroundData {
  backgroundMobile: Awaited<ReturnType<typeof getImage>>;
  backgroundDesktop: Awaited<ReturnType<typeof getImage>>;
  backgroundMobilePreview: string;
  backgroundDesktopPreview: string;
}

export async function loadLayoutBackgrounds(
  { image, background }: Pick<SiteConfig, 'image' | 'background'>,
): Promise<LayoutBackgroundData> {
  const paths = {
    mobile: `background/${background.mobile}`,
    desktop: `background/${background.desktop}`,
  };

  async function loadAsset(key: keyof SiteConfig['background']) {
    const path = paths[key];
    const source = sources[`/content/${path}`];
    if (!source) throw new Error(`Invalid background.${key}: cannot load ${path}`);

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
    loadAsset('mobile'),
    loadAsset('desktop'),
    generateImagePreview(paths.mobile, 32),
    generateImagePreview(paths.desktop, 32),
  ]);

  return { backgroundMobile, backgroundDesktop, backgroundMobilePreview, backgroundDesktopPreview };
}
