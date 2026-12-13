import type { ImageMetadata } from 'astro';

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
