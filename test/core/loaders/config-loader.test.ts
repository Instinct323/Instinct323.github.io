import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSiteConfig, readSiteConfig, siteConfigPath } from '~/data/site-config';
import { resolveHomePageConfig } from '~/features/home/config-resolver';
import { resolveMediaConfig } from '~/features/site/media-config-resolver';
import { resolveMusicConfig } from '~/core/config/music';

const configText = readFileSync(siteConfigPath, 'utf8');
const siteConfig = parseSiteConfig(configText, siteConfigPath);

describe('site configuration parsing', () => {
  it('parses valid JSONC without requiring the configured music file to exist', () => {
    const config = { ...siteConfig, music: 'missing-track.ogg' };

    expect(parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').music)
      .toBe('missing-track.ogg');
  });

  it.each([
    'image.format', 'image.quality', 'image.widths.medium', 'image.widths.high',
    'image.dprScale.low', 'image.dprScale.medium', 'image.dprScale.high', 'image.placeholderEffect',
    'home.hero.eyebrow', 'home.layout.contentWidth', 'home.layout.sectionOrder', 'home.layout.editorialGapVariant',
    'home.editorialHero.deckFields', 'home.editorialHero.showDeckDivider',
    'home.featuredMedia.items', 'home.featuredMedia.carousel.ariaLabel',
    'home.featuredMedia.carousel.prevButtonAriaLabel', 'home.featuredMedia.carousel.nextButtonAriaLabel',
    'home.featuredMedia.carousel.emptyText', 'home.featuredMedia.carousel.showNavigationArrows',
    'home.featuredMedia.carousel.showIndicator', 'home.featuredMedia.carousel.counterPadLength',
    'home.featuredMedia.carousel.visual', 'home.featuredMedia.carousel.visual.spaceBetween',
    'home.featuredMedia.carousel.visual.slideWidth', 'home.featuredMedia.carousel.visual.inactiveOpacity',
    'home.featuredMedia.carousel.visual.slideWidth.desktop',
    'home.featuredMedia.carousel.visual.slideWidth.tablet',
    'home.featuredMedia.carousel.visual.slideWidth.mobile',
    'photography.grid.columns.desktop', 'photography.grid.columns.mobile', 'photography.grid.gap',
    'effects.starfield.enabled', 'effects.starfield.starDensity',
  ])('validates %s at the shared entry and reports its source', (field) => {
    const config = structuredClone(siteConfig);
    const keys = field.split('.');
    const key = keys.pop()!;
    const parent = keys.reduce((value, part) => value[part] as Record<string, unknown>, config as unknown as Record<string, unknown>);
    delete parent[key];

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow('/fixture/config.jsonc:');
    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow(field);
  });

  it.each([
    ['image.widths.high', [960, 480], 'image.widths.high'],
    ['image.placeholderEffect', 'unknown', 'image.placeholderEffect'],
    ['home.layout.sectionOrder', ['unknown'], 'home.layout.sectionOrder'],
    ['home.layout.sectionOrder', [], 'home.layout.sectionOrder'],
    ['home.layout.sectionOrder', ['hero', 'hero'], 'home.layout.sectionOrder'],
    ['home.layout.sectionOrder', ['carousel', 'hero', 'carousel'], 'home.layout.sectionOrder'],
    ['home.layout.contentWidth', 'unknown', 'home.layout.contentWidth'],
    ['home.editorialHero.deckFields', ['unknown'], 'home.editorialHero.deckFields'],
    ['home.editorialHero.deckFields', ['location', 'location'], 'home.editorialHero.deckFields'],
    ['home.editorialHero.deckFields', ['location', 'organization', 'location'], 'home.editorialHero.deckFields'],
    ['navigation.order', ['home', 'home'], 'navigation.order'],
    ['navigation.order', ['home', 'blog', 'home'], 'navigation.order'],
    ['home.featuredMedia.carousel.visual.slideWidth.desktop', 'invalid', 'home.featuredMedia.carousel.visual.slideWidth'],
    ['photography.grid.columns.desktop', 0, 'photography.grid.columns.desktop'],
    ['photography.grid.gap', 'invalid', 'photography.grid.gap'],
  ] as const)('rejects invalid downstream %s before page loading', (field, value, expectedField) => {
    const config = structuredClone(siteConfig);
    const keys = field.split('.');
    const key = keys.pop()!;
    const parent = keys.reduce((entry, part) => entry[part] as Record<string, unknown>, config as unknown as Record<string, unknown>);
    parent[key] = value;

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow(`/fixture/config.jsonc:`);
    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow(expectedField);
  });

  it('preserves empty navigation order and editorial deck fields', () => {
    const config = structuredClone(siteConfig);
    config.navigation.order = [];
    config.home.editorialHero.deckFields = [];

    const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
    expect(parsed.navigation.order).toEqual([]);
    expect(parsed.home.editorialHero.deckFields).toEqual([]);
  });

  it.each([
    { sectionOrder: ['hero'] },
    { sectionOrder: ['carousel'] },
    { sectionOrder: ['carousel', 'hero'] },
  ] as const)(
    'preserves valid section order $sectionOrder and unique configured array order',
    ({ sectionOrder }) => {
      const config = structuredClone(siteConfig);
      config.home.layout.sectionOrder = [...sectionOrder];
      config.home.editorialHero.deckFields = ['organization', 'location'];
      config.navigation.order.reverse();

      const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
      expect(parsed.home.layout.sectionOrder).toEqual(sectionOrder);
      expect(parsed.home.editorialHero.deckFields).toEqual(config.home.editorialHero.deckFields);
      expect(parsed.navigation.order).toEqual(config.navigation.order);
    },
  );

  it('ignores obsolete lazy-loading config and shares resolved media objects', () => {
    for (const lazyLoad of [undefined, {}, { rootMargin: null }]) {
      const config = { ...siteConfig, image: { ...siteConfig.image, lazyLoad } };
      const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
      expect(parsed.image).not.toHaveProperty('lazyLoad');
    }
    const mediaConfig = resolveMediaConfig(siteConfig);
    expect(mediaConfig.image).toBe(siteConfig.image);
    expect(mediaConfig.homepage.carousel).toBe(siteConfig.home.featuredMedia.carousel);
  });

  it('reports the source filename and required field for invalid configuration', () => {
    for (const field of ['siteUrl', 'defaultTitle', 'defaultDescription']) {
      const config = structuredClone(siteConfig);
      delete (config.metadata as unknown as Record<string, unknown>)[field];
      expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
        .toThrow(new RegExp(`/fixture/config.jsonc:.*metadata\\.${field}`));
    }
  });

  it('rejects malformed JSONC and invalid site URL without silent fallbacks', () => {
    expect(() => parseSiteConfig('{"metadata": }', '/fixture/config.jsonc')).toThrow('/fixture/config.jsonc:');
    const config = { ...siteConfig, metadata: { ...siteConfig.metadata, siteUrl: 'not-a-url' } };
    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc')).toThrow('metadata.siteUrl');
  });

  it('provides the required site configuration sections', () => {
    const config = siteConfig;
    expect(config).toHaveProperty('metadata');
    expect(config).toHaveProperty('navigation');
    expect(config).toHaveProperty('music');
    expect(config).toHaveProperty('home');
    expect(config).toHaveProperty('image');
    expect(config).toHaveProperty('photography');
    expect(config).toHaveProperty('effects');
    expect(typeof config.metadata).toBe('object');
    expect(typeof config.navigation).toBe('object');
    expect(typeof config.music).toBe('string');
    expect(typeof config.home).toBe('object');
    expect(typeof config.image).toBe('object');
    expect(typeof config.photography).toBe('object');
    expect(typeof config.effects).toBe('object');
  });

  it('provides the configured navigation order', () => {
    const nav = siteConfig.navigation;
    expect(nav).toBeDefined();
    expect(Array.isArray(nav.order)).toBe(true);
    expect(nav.order.length).toBeGreaterThan(0);
  });

  it('resolves the homepage configuration with expected structure', () => {
    const home = resolveHomePageConfig(siteConfig.home);
    expect(home).toBeDefined();
    expect(home.hero).toBeDefined();
    expect(typeof home.hero.eyebrow).toBe('string');
    expect(home.layout).toBeDefined();
    expect(typeof home.layout.contentWidth).toBe('string');
    expect(Array.isArray(home.layout.sectionOrder)).toBe(true);
    expect(home.editorialHero).toBeDefined();
    expect(Array.isArray(home.editorialHero.deckFields)).toBe(true);
    expect(typeof home.editorialHero.showDeckDivider).toBe('boolean');
    expect(home.featuredMedia).toBeDefined();
    expect(Array.isArray(home.featuredMedia.items)).toBe(true);
    expect(home.featuredMedia.carousel).toBeDefined();
    expect(typeof home.featuredMedia.carousel.ariaLabel).toBe('string');
    expect(typeof home.featuredMedia.carousel.prevButtonAriaLabel).toBe('string');
    expect(typeof home.featuredMedia.carousel.nextButtonAriaLabel).toBe('string');
    expect(typeof home.featuredMedia.carousel.emptyText).toBe('string');
    expect(typeof home.featuredMedia.carousel.showNavigationArrows).toBe('boolean');
    expect(typeof home.featuredMedia.carousel.showIndicator).toBe('boolean');
    expect(typeof home.featuredMedia.carousel.counterPadLength).toBe('number');
    expect(home.featuredMedia.carousel.visual).toBeDefined();
    expect(typeof home.featuredMedia.carousel.visual.spaceBetween).toBe('number');
    expect(home.featuredMedia.carousel.visual.slideWidth).toBeDefined();
    expect(typeof home.featuredMedia.carousel.visual.slideWidth.desktop).toBe('string');
    expect(typeof home.featuredMedia.carousel.visual.slideWidth.tablet).toBe('string');
    expect(typeof home.featuredMedia.carousel.visual.slideWidth.mobile).toBe('string');
    expect(typeof home.featuredMedia.carousel.visual.inactiveOpacity).toBe('number');
  });

  it('resolves media configuration with expected structure', () => {
    const media = resolveMediaConfig(siteConfig);
    expect(media).toBeDefined();
    expect(media.grid).toBeDefined();
    expect(typeof media.grid.columns.desktop).toBe('number');
    expect(typeof media.grid.columns.mobile).toBe('number');
    expect(typeof media.grid.gap).toBe('string');
    expect(media.image).toBeDefined();
    expect(typeof media.image.format).toBe('string');
    expect(typeof media.image.quality).toBe('number');
    expect(media.image.widths).toBeDefined();
    expect(Array.isArray(media.image.widths.medium)).toBe(true);
    expect(Array.isArray(media.image.widths.high)).toBe(true);
    expect(media.homepage).toBeDefined();
    expect(Array.isArray(media.homepage.featured)).toBe(true);
    expect(media.homepage.carousel).toBeDefined();
    expect(typeof media.homepage.carousel.ariaLabel).toBe('string');
  });

  it('resolves one featured-media contract for homepage and media consumers', () => {
    const home = resolveHomePageConfig(siteConfig.home);
    const media = resolveMediaConfig(siteConfig);

    expect(media.homepage.featured).toEqual(home.featuredMedia.items);
    expect(media.homepage.carousel).toEqual(home.featuredMedia.carousel);
  });

  it('provides explicit photography grid configuration', () => {
    const photo = siteConfig.photography;
    expect(photo).toBeDefined();
    expect(photo.grid).toBeDefined();
    expect(typeof photo.grid.columns.desktop).toBe('number');
    expect(typeof photo.grid.columns.mobile).toBe('number');
    expect(typeof photo.grid.gap).toBe('string');
  });

  it('provides explicit SEO metadata', () => {
    const meta = siteConfig.metadata;
    expect(meta).toBeDefined();
    expect(typeof meta.siteUrl).toBe('string');
    expect(typeof meta.defaultTitle).toBe('string');
    expect(typeof meta.defaultDescription).toBe('string');
    expect(meta.keyword).toBeDefined();
  });

  it('resolves the configured music filename and public path', () => {
    const config = siteConfig;
    const music = resolveMusicConfig(siteConfig.music);

    expect(music.fileName).toBe(config.music);
    expect(music.publicPath).toBe(`/music/${encodeURIComponent(config.music)}`);
    expect(music.mimeType).toBe('audio/ogg; codecs="vorbis"');
  });

  it('resolveMusicConfig rejects paths instead of hiding invalid configuration', () => {
    expect(() => resolveMusicConfig('../track.ogg')).toThrow(
      'Invalid music: filename must not contain path separators',
    );
  });

  it('provides validated effects configuration for the layout', () => {
    const effects = siteConfig.effects;
    expect(effects).toBeDefined();
    expect(effects.starfield).toBeDefined();
    expect(typeof effects.starfield.enabled).toBe('boolean');
  });
});

describe('site configuration file loading', () => {
  it('rejects missing music and accepts a music file relative to the configuration', () => {
    const directory = mkdtempSync(join(tmpdir(), 'site-config-loader-'));
    const filePath = join(directory, 'config.jsonc');
    const musicPath = join(directory, 'music', siteConfig.music);

    try {
      writeFileSync(filePath, configText);
      expect(() => readSiteConfig(filePath))
        .toThrow(`${filePath}: music: configured asset missing or not a file: ${musicPath}`);

      mkdirSync(join(directory, 'music'));
      writeFileSync(musicPath, '');
      expect(readSiteConfig(filePath)).toEqual(siteConfig);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('provides shared media objects from the page data instance', async () => {
    const { siteConfig: instance, mediaConfig } = await import('~/data/site');

    expect(instance).toEqual(readSiteConfig());
    expect(mediaConfig.image).toBe(instance.image);
    expect(mediaConfig.homepage.carousel).toBe(instance.home.featuredMedia.carousel);
  });
});
