import { initImageLoading } from '~/core/runtime/image-loading';

// Keep the plugin file path; this entry now enhances native image placeholders only.
export function initCarouselImages(root: HTMLElement): void {
  initImageLoading(root);
}
