import type { ImageMetadata } from 'astro';

import { compareNatural } from '~/core/content/normalize';
import { PHOTOGRAPHY_FILTER, CONTENT_MODULE_KEY_PREFIX } from '~/core/content/paths';
import type { ContentImageOptions, MediaAlbum, MediaCategory, MediaImage, MediaTree } from '~/core/media/types';
import type { MediaConfig } from '~/features/site/types';
import { loadContentImageResolved, parseMediaPath } from '~/core/media/image';
import { computeContentImageOptionsFromConfig } from '~/core/media/surface';
import { CONTENT_IMAGE_MODULES } from '~/core/content/astro-adapter/images';

interface ImageModuleEntry {
  default: ImageMetadata;
}

/** Type guard for Vite glob results: Astro image imports are objects with a `default` export containing ImageMetadata, but the glob type is too broad to guarantee this at compile time. */
function isImageModuleEntry(mod: unknown): mod is ImageModuleEntry {
  return mod !== null && typeof mod === 'object' && 'default' in mod;
}

export async function loadMediaTreeFromGallery(
  gridConfig: MediaConfig['grid'],
  galleryImageOptions: ContentImageOptions,
  loadImageFromContentPath: (_path: string, _options: ContentImageOptions) => MediaImage | null
): Promise<MediaTree> {
  const categories = new Map<string, { category: MediaCategory; albums: Map<string, MediaAlbum> }>();

  const entries = Object.entries(CONTENT_IMAGE_MODULES)
    .filter((entry): entry is [string, ImageModuleEntry] => isImageModuleEntry(entry[1]))
    .sort(([pathA], [pathB]) => compareNatural(pathA, pathB));

  for (const [path] of entries) {
    if (!path.includes(PHOTOGRAPHY_FILTER)) {
      continue;
    }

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

  return {
    categories: Array.from(categories.values(), ({ category }) => category),
    grid: {
      columns: gridConfig.columns,
      gap: gridConfig.gap,
    },
  };
}

/** Loads the full photography tree only for the photography page. */
export async function loadMediaTree(mediaConfig: MediaConfig): Promise<MediaTree> {
  const options = computeContentImageOptionsFromConfig(mediaConfig, 'photography', {});
  return loadMediaTreeFromGallery(mediaConfig.grid, options, loadContentImageResolved);
}
