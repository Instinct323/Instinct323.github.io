import type { ImageMetadata } from 'astro';
import type { GridDefinition } from './sizing';

export interface ImagePolicy {
  format: string;
  quality: number;
  widths: {
    medium: number[];
    high: number[];
  };
  dprScale: {
    low: number;
    medium: number;
    high: number;
  };
}

export interface SurfaceConfig {
  grid: GridDefinition;
  image: ImagePolicy;
}

export interface ContentImageOptions {
  alt?: string;
  format?: string;
  quality?: number;
  widths?: number[];
  sizes?: string;
  maxLongEdge?: number;
}

export interface ContentImageResponsive {
  format: string;
  quality: number;
  widths: number[];
  sizes?: string;
  maxLongEdge?: number;
}

export interface ContentImage {
  path: string;
  source: ImageMetadata;
  alt: string;
  width: number;
  height: number;
  aspectRatio: number;
  responsive: ContentImageResponsive;
}

export interface MediaImage extends ContentImage {
  caption?: string;
  album?: string;
}

/** A named collection of related media images (e.g. a photography album). */
export interface MediaAlbum {
  id: string;
  title: string;
  images: MediaImage[];
}

/** A top-level photography category containing flat images and optional sub-albums. */
export interface MediaCategory {
  id: string;
  title: string;
  testId: string;
  images: MediaImage[];
  albums?: MediaAlbum[];
}

/** The full photography media tree: categories with their grid layout settings. */
export interface MediaTree {
  categories: MediaCategory[];
  grid: GridDefinition;
}


