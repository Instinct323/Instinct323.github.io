import { readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { parse, type ParseError } from 'jsonc-parser';
import { resolveHomePageConfig, type HomePageConfig } from '../shared/config/home.ts';
import { resolveStardustEffectConfig, type StardustEffectConfig } from '../shared/config/stardust.ts';
import { resolveSiteImageConfig, type SiteImageConfig } from '../shared/media/config.ts';
import { computeGalleryWidthsFromGrid, type GridDefinition } from '../shared/media/sizing.ts';
import { assertFileName, assertObject, assertPositiveInteger, assertString } from '../shared/validation.ts';
import { resolveMeteorEffectConfig, resolveStarfieldEffectConfig, resolveStarTrailEffectConfig } from './background/config.ts';
import type { BackgroundEffectsConfig } from './background/types.ts';
import { validateMusicFileName } from './music/music.ts';

export interface SiteMetadata {
  siteUrl: string;
  defaultTitle: string;
  defaultDescription: string;
  keyword?: string;
}

export interface SiteNavRoute {
  key: string;
  href: string;
}

export interface SiteNavigation {
  order: string[];
  routes: Record<string, SiteNavRoute>;
}

const BACKGROUND_DEVICES = ['desktop', 'mobile'] as const;

export interface SiteConfig {
  metadata: SiteMetadata;
  navigation: SiteNavigation;
  music: string;
  background: Record<typeof BACKGROUND_DEVICES[number], string>;
  home: HomePageConfig;
  image: SiteImageConfig;
  photography: { grid: GridDefinition };
  effects: BackgroundEffectsConfig & { stardust: StardustEffectConfig };
}

export type NavigationConfig = SiteConfig['navigation'];

export const siteConfigPath = resolve('content/config.jsonc');

function resolveFeaturedPath(item: string, index: number): string {
  const normalized = posix.normalize(item);
  if (posix.isAbsolute(item) || /[\\?#:]/.test(item)
    || normalized === '.' || normalized === '..' || normalized.startsWith('../') || normalized.endsWith('/')) {
    throw new Error(`Invalid home.featuredMedia.items[${index}]: expected a path within photography`);
  }
  return normalized;
}

/** Parses the shared Node/Vite configuration without raw imports or aliases. */
export function parseSiteConfig(raw: string, filePath: string): SiteConfig {
  try {
    const errors: ParseError[] = [];
    const parsed = parse(raw, errors, { allowTrailingComma: true });
    if (errors.length > 0) {
      throw new SyntaxError(errors.map(({ offset, error }) => `offset ${offset + 1}: error ${error}`).join('; '));
    }
    const config = assertObject<SiteConfig>(parsed, 'site');
    for (const field of ['metadata', 'navigation', 'background', 'photography', 'effects'] as const) {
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
      assertString(key, 'navigation.order entry');
      if (!Object.hasOwn(config.navigation.routes, key)) {
        throw new Error(`Invalid navigation.routes.${key}: missing ordered route`);
      }
    }
    for (const [key, value] of Object.entries(config.navigation.routes)) {
      const route = assertObject<SiteNavRoute>(value, `navigation.routes.${key}`);
      assertString(route.key, `navigation.routes.${key}.key`);
      assertString(route.href, `navigation.routes.${key}.href`);
      if (!/^\/(?:[^/\\?#\s]+(?:\/[^/\\?#\s]+)*)?$/.test(route.href)
        || new URL(route.href, siteUrl).pathname !== route.href) {
        throw new Error(`Invalid navigation.routes.${key}.href: expected / or a canonical internal path without a trailing slash`);
      }
    }
    config.home = resolveHomePageConfig(config.home);
    config.home.featuredMedia.items = config.home.featuredMedia.items.map(resolveFeaturedPath);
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
    try {
      computeGalleryWidthsFromGrid(config.photography.grid);
    } catch (error) {
      throw new Error(`photography.grid: ${error instanceof Error ? error.message : String(error)}`);
    }
    config.effects = {
      starfield: resolveStarfieldEffectConfig(config.effects.starfield),
      startrail: resolveStarTrailEffectConfig(config.effects.startrail),
      meteor: resolveMeteorEffectConfig(config.effects.meteor),
      stardust: resolveStardustEffectConfig(config.effects.stardust),
    };
    validateMusicFileName(config.music);
    for (const device of BACKGROUND_DEVICES) {
      const field = `background.${device}`;
      const fileName = assertFileName(config.background[device], field);
      if (!/\.(jpg|jpeg|webp|png)$/.test(fileName)) {
        throw new Error(`Invalid ${field}: filename must use a .jpg, .jpeg, .webp or .png extension`);
      }
    }
    return config;
  } catch (error) {
    throw new Error(`${filePath}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function readSiteConfig(filePath: string = siteConfigPath): SiteConfig {
  const config = parseSiteConfig(readFileSync(filePath, 'utf8'), filePath);
  const root = dirname(filePath);

  function assertAsset(field: string, assetPath: string) {
    try {
      if (!statSync(assetPath).isFile()) throw new Error('not a file');
    } catch {
      throw new Error(`${filePath}: ${field}: configured asset missing or not a file: ${assetPath}`);
    }
  }

  assertAsset('music', join(root, 'music', config.music));
  for (const device of BACKGROUND_DEVICES) {
    assertAsset(`background.${device}`, join(root, 'background', config.background[device]));
  }
  return config;
}
