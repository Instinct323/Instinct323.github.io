import type { ImageMetadata } from 'astro';

// Markdown attachments and public files have separate publication rules.
export const CONTENT_IMAGE_MODULES = import.meta.glob<{ default: ImageMetadata }>(
  ['../../../../content/about/avatar.jpg', '../../../../content/photography/**/*.{jpg,jpeg,png,webp}'],
  { eager: true }
);
