import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse, type ParseError } from 'jsonc-parser';
import { assertObject, assertPositiveInteger, assertString } from '../core/validation/assert.ts';
import { assertImagePolicy } from '../core/media/config.ts';
import { computeCarouselInferredWidths, computeGalleryWidthsFromGrid } from '../core/media/sizing.ts';
import { validateMusicFileName } from '../core/validation/music-file-name.ts';
import { resolveHomePageConfig } from '../features/home/config-resolver.ts';
import { resolveSiteImageConfig } from '../features/site/image-config-resolver.ts';
import { resolveStarfieldEffectConfig } from '../plugins/starfield/config.ts';
import type { SiteConfig } from '../features/site/types.ts';

export const siteConfigPath = resolve('content/config.jsonc');

/** Parses the shared Node/Vite configuration without raw imports or aliases. */
export function parseSiteConfig(raw: string, filePath: string): SiteConfig {
  try {
    const errors: ParseError[] = [];
    const parsed = parse(raw, errors, { allowTrailingComma: true });
    if (errors.length > 0) {
      throw new SyntaxError(errors.map(({ offset, error }) => `offset ${offset + 1}: error ${error}`).join('; '));
    }
    const config = assertObject<SiteConfig>(parsed, 'site');
    for (const field of ['metadata', 'navigation', 'home', 'image', 'photography', 'effects'] as const) {
      assertObject(config[field], field);
    }
    config.metadata.siteUrl = assertString(config.metadata.siteUrl, 'metadata.siteUrl');
    let siteUrl: URL;
    try {
      siteUrl = new URL(config.metadata.siteUrl);
    } catch {
      throw new Error('Invalid metadata.siteUrl: expected an absolute HTTP(S) URL');
    }
    if (!['http:', 'https:'].includes(siteUrl.protocol)) {
      throw new Error('Invalid metadata.siteUrl: expected an absolute HTTP(S) URL');
    }
    assertString(config.metadata.defaultTitle, 'metadata.defaultTitle');
    assertString(config.metadata.defaultDescription, 'metadata.defaultDescription');
    assertObject(config.navigation.routes, 'navigation.routes');
    if (!Array.isArray(config.navigation.order)) throw new Error('Invalid navigation.order: expected an array');
    if (new Set(config.navigation.order).size !== config.navigation.order.length) {
      throw new Error('Invalid navigation.order: expected an array without duplicates');
    }
    for (const key of config.navigation.order) {
      const route = assertObject(config.navigation.routes[key], `navigation.routes.${key}`);
      assertString(route.key, `navigation.routes.${key}.key`);
      assertString(route.href, `navigation.routes.${key}.href`);
    }
    config.home = resolveHomePageConfig(config.home);
    config.image = resolveSiteImageConfig(config.image);
    const grid = assertObject<SiteConfig['photography']['grid']>(config.photography.grid, 'photography.grid');
    const columns = assertObject<SiteConfig['photography']['grid']['columns']>(grid.columns, 'photography.grid.columns');
    config.photography.grid = {
      columns: {
        desktop: assertPositiveInteger(columns.desktop, 'photography.grid.columns.desktop'),
        mobile: assertPositiveInteger(columns.mobile, 'photography.grid.columns.mobile'),
      },
      gap: assertString(grid.gap, 'photography.grid.gap'),
    };
    assertImagePolicy(config.image);
    try {
      computeGalleryWidthsFromGrid(config.photography.grid);
    } catch (error) {
      throw new Error(`photography.grid: ${error instanceof Error ? error.message : String(error)}`);
    }
    try {
      computeCarouselInferredWidths(config.home.featuredMedia.carousel.visual.slideWidth);
    } catch (error) {
      throw new Error(`home.featuredMedia.carousel.visual.slideWidth: ${error instanceof Error ? error.message : String(error)}`);
    }
    config.effects = { starfield: resolveStarfieldEffectConfig(config.effects.starfield) };
    validateMusicFileName(config.music);
    return config;
  } catch (error) {
    throw new Error(`${filePath}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function readSiteConfig(filePath: string = siteConfigPath): SiteConfig {
  const config = parseSiteConfig(readFileSync(filePath, 'utf8'), filePath);
  const musicPath = join(dirname(filePath), 'music', config.music);
  try {
    if (!statSync(musicPath).isFile()) throw new Error('not a file');
  } catch {
    throw new Error(`${filePath}: music: configured asset missing or not a file: ${musicPath}`);
  }
  return config;
}

