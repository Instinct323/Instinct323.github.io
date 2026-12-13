import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import type { ImageMetadata } from 'astro';
import { CONTENT_IMAGE_MODULES } from '~/core/content/astro-adapter/images';

import {
  filenameWithoutExt,
  folderNameToSlug,
  sanitizePositiveWidths,
  slugToTitle,
  stripNumericPrefix,
} from '~/core/content/normalize';
import { RESPONSIVE_WIDTH_STEPS } from '~/core/media/sizing';
import { assertPositiveScale } from '~/core/validation/assert';
import {
  CONTENT_MODULE_KEY_PREFIX,
  PHOTOGRAPHY_MODULE_KEY_PREFIX,
} from '~/core/content/paths';

import type {
  ContentImage,
  ContentImageOptions,
  ContentImageResponsive,
} from '~/core/media/types';

export interface ParsedMediaPath {
  album?: string;
  alt: string;
  categoryId: string;
  categoryTitle: string;
}

const CONTENT_IMAGE_EXTENSIONS = /\.(jpg|jpeg|png|webp)$/i;

const imagePreviewCache = new Map<string, {
  revision: string;
  preview: Promise<string>;
}>();

/** Generates a server-only inline preview from a path relative to content (optional content/ prefix). */
export async function generateImagePreview(path: string, width: number): Promise<string> {
  const normalizedPath = normalizeContentImagePath(path);
  if (!normalizedPath) {
    throw new Error(`[generateImagePreview] rejected content path: ${path}`);
  }

  const sourcePath = resolve(process.cwd(), 'content', normalizedPath);
  const sourceStat = await stat(sourcePath);
  const revision = `${sourceStat.mtimeMs}:${sourceStat.ctimeMs}:${sourceStat.size}`;
  const key = `${sourcePath}:${width}`;
  const cached = imagePreviewCache.get(key);

  if (cached?.revision === revision) {
    return cached.preview;
  }

  const preview = readFile(sourcePath)
    .then(source => sharp(source).rotate().resize({ width }).webp({ quality: 40 }).toBuffer())
    .then(buffer => `data:image/webp;base64,${buffer.toString('base64')}`)
    .catch(error => {
      if (imagePreviewCache.get(key)?.preview === preview) imagePreviewCache.delete(key);
      throw error;
    });
  imagePreviewCache.set(key, { revision, preview });
  return preview;
}

/** Sanitizes user-provided paths to prevent directory traversal and enforce extensions. */
export function normalizeContentImagePath(path: string): string | null {
  const normalizedPath = path.trim().replace(/^\.\//, '').replace(/^\//, '');

  if (!normalizedPath || normalizedPath.includes('..') || !CONTENT_IMAGE_EXTENSIONS.test(normalizedPath)) {
    return null;
  }

  return normalizedPath.startsWith('content/') ? normalizedPath.slice('content/'.length) : normalizedPath;
}

/** Looks up image metadata from the Astro content module glob, with photography prefix fallback. */
export function resolveContentImageMetadata(path: string): ImageMetadata | null {
  const normalizedPath = normalizeContentImagePath(path);

  if (!normalizedPath) {
    return null;
  }

  return resolveNormalizedContentImageMetadata(normalizedPath);
}

function resolveNormalizedContentImageMetadata(normalizedPath: string): ImageMetadata | null {
  const directMatch = CONTENT_IMAGE_MODULES[`${CONTENT_MODULE_KEY_PREFIX}${normalizedPath}`]?.default;
  if (directMatch) {
    return directMatch;
  }

  // config.jsonc paths like "0-travel/..." need to map to "photography/0-travel/..."
  const withPhotographyPrefix = `${PHOTOGRAPHY_MODULE_KEY_PREFIX}${normalizedPath}`;
  return CONTENT_IMAGE_MODULES[`${CONTENT_MODULE_KEY_PREFIX}${withPhotographyPrefix}`]?.default ?? null;
}

/** Extracts album, category, and alt text from photography content paths for semantic labeling. */
export function parseMediaPath(path: string): ParsedMediaPath | null {
  const segments = path.split('/');
  const mediaIndex = segments.indexOf('photography');

  if (mediaIndex === -1 || segments.length <= mediaIndex + 2) {
    return null;
  }

  const categoryFolder = segments[mediaIndex + 1];
  const filename = segments[segments.length - 1];
  const albumFolder = segments.length > mediaIndex + 3 ? segments[mediaIndex + 2] : undefined;
  const categoryId = folderNameToSlug(categoryFolder);
  const album = albumFolder ? stripNumericPrefix(albumFolder) : undefined;
  const filenameBase = filenameWithoutExt(filename);
  const categoryTitle = slugToTitle(categoryId);
  const alt = album ? `${album} - ${filenameBase}` : `${categoryTitle} - ${filenameBase}`;

  return {
    album,
    alt,
    categoryId,
    categoryTitle,
  };
}

function resolveContentImageAlt(path: string, alt?: string): string {
  const normalizedAlt = typeof alt === 'string' ? alt.trim() : '';
  if (normalizedAlt) {
    return normalizedAlt;
  }

  const normalizedPath = normalizeContentImagePath(path);
  if (!normalizedPath) {
    return 'Image';
  }

  if (normalizedPath.startsWith(PHOTOGRAPHY_MODULE_KEY_PREFIX)) {
    const parsed = parseMediaPath(normalizedPath);
    if (parsed?.alt) {
      return parsed.alt;
    }
  }

  const filename = normalizedPath.split('/').pop();
  return filename ? slugToTitle(filenameWithoutExt(filename)) : 'Image';
}

/** Scales the source image width so its longest edge does not exceed maxLongEdge, preserving aspect ratio. */
function getMaxResponsiveWidth(source: ImageMetadata, maxLongEdge: number): number {
  const longEdge = Math.max(source.width, source.height);
  const scale = Math.min(1, maxLongEdge / longEdge);
  return Math.max(1, Math.round(source.width * scale));
}

function computeResponsiveWidths(source: ImageMetadata, options: ContentImageOptions): number[] {
  const explicitWidths = sanitizePositiveWidths(options.widths);

  if (explicitWidths.length > 0) {
    return capWidthsBySourceWidth(explicitWidths, source.width);
  }

  const maxLongEdge = assertPositiveScale(options.maxLongEdge, 'maxLongEdge');
  const maxWidth = getMaxResponsiveWidth(source, maxLongEdge);
  const widths = RESPONSIVE_WIDTH_STEPS.filter(width => width < maxWidth);

  widths.push(maxWidth);

  return widths;
}

/** Builds responsive width metadata and validates format/quality before generating the responsive descriptor. */
function createContentImageResponsive(source: ImageMetadata, options: ContentImageOptions): ContentImageResponsive {
  const widths = computeResponsiveWidths(source, options);

  const format = options.format;
  if (!format || typeof format !== 'string') {
    throw new Error('format is required and must be a non-empty string');
  }

  const quality = assertPositiveScale(options.quality, 'quality');

  return {
    format,
    quality,
    widths,
    sizes: options.sizes,
    maxLongEdge: options.maxLongEdge,
  };
}

/** Builds a complete ContentImage with responsive metadata from a content path. */
export function loadContentImageResolved(path: string, options: ContentImageOptions): ContentImage {
  const normalizedPath = normalizeContentImagePath(path);

  if (!normalizedPath) {
    throw new Error(`[loadContentImageResolved] rejected path (failed normalize): ${path}`);
  }
  const source = resolveNormalizedContentImageMetadata(normalizedPath);
  if (!source) {
    throw new Error(`[loadContentImageResolved] no image metadata matched path: ${normalizedPath}`);
  }

  return {
    path: normalizedPath,
    source,
    alt: resolveContentImageAlt(normalizedPath, options.alt),
    width: source.width,
    height: source.height,
    aspectRatio: source.width / source.height,
    responsive: createContentImageResponsive(source, options),
  };
}

/** Caps explicit widths to the source image width. Falls back to the full source width when every explicit width is larger, so the responsive set is never empty. */
function capWidthsBySourceWidth(widths: number[], sourceWidth: number): number[] {
  const bounded = widths.filter((width) => width <= sourceWidth);
  return bounded.length > 0 ? bounded : [sourceWidth];
}

