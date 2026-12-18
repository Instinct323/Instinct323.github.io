import { compareNatural } from '~/shared/content/normalize';
import { PHOTOGRAPHY_FILTER, CONTENT_MODULE_KEY_PREFIX } from '~/shared/content/paths';
import type { ContentImage, ContentImageOptions, ImagePolicy } from '~/shared/media/types';
import { loadContentImageResolved, parseMediaPath } from '~/shared/media/image';
import { computeGalleryWidthsFromGrid, createGridSizesString, mediumImageOptions, type GridDefinition } from '~/shared/media/sizing';
import { CONTENT_IMAGE_MODULES } from '~/shared/media/sources';

export interface MediaImage extends ContentImage {
  caption?: string;
  album?: string;
}

/** A named collection of related photography images. */
export interface MediaAlbum {
  id: string;
  title: string;
  images: MediaImage[];
}

/** A photography category containing flat images and optional sub-albums. */
export interface MediaCategory {
  id: string;
  title: string;
  testId: string;
  images: MediaImage[];
  albums?: MediaAlbum[];
}

export function loadMediaTreeFromGallery(
  galleryImageOptions: ContentImageOptions,
  loadImageFromContentPath: (_path: string, _options: ContentImageOptions) => MediaImage | null
): MediaCategory[] {
  const categories = new Map<string, { category: MediaCategory; albums: Map<string, MediaAlbum> }>();

  const paths = Object.keys(CONTENT_IMAGE_MODULES).filter(path => {
    const mod = CONTENT_IMAGE_MODULES[path];
    return path.includes(PHOTOGRAPHY_FILTER) && mod !== null && typeof mod === 'object' && 'default' in mod;
  }).sort(compareNatural);

  for (const path of paths) {
    const image = loadImageFromContentPath(path.replace(CONTENT_MODULE_KEY_PREFIX, ''), galleryImageOptions);

    if (!image) {
      continue;
    }

    const parsed = parseMediaPath(path);
    if (!parsed) {
      continue;
    }

    let group = categories.get(parsed.categoryId);
    if (!group) {
      group = {
        category: {
          id: parsed.categoryId,
          title: parsed.categoryTitle,
          testId: `gallery-${parsed.categoryId}`,
          images: [],
          albums: undefined,
        },
        albums: new Map<string, MediaAlbum>(),
      };
      categories.set(parsed.categoryId, group);
    }

    image.alt = image.alt || parsed.alt;
    image.album = parsed.album;

    if (!parsed.album) {
      group.category.images.push(image);
      continue;
    }

    let album = group.albums.get(parsed.album);
    if (!album) {
      album = {
        id: parsed.album.toLowerCase().replace(/\s+/g, '-'),
        title: parsed.album,
        images: [],
      };
      group.albums.set(parsed.album, album);
      (group.category.albums ??= []).push(album);
    }
    album.images.push(image);
  }

  return Array.from(categories.values(), ({ category }) => category);
}

/** Loads the full photography tree only for the photography page. */
export function loadMediaTree(image: ImagePolicy, grid: GridDefinition): MediaCategory[] {
  const options = mediumImageOptions(image, computeGalleryWidthsFromGrid(grid), createGridSizesString(grid));
  return loadMediaTreeFromGallery(options, loadContentImageResolved);
}
