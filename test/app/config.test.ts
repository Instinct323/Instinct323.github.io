import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSiteConfig, readSiteConfig, siteConfigPath } from '~/app/config';
import { resolveMusicConfig } from '~/app/music/music';

const configText = readFileSync(siteConfigPath, 'utf8');
const siteConfig = parseSiteConfig(configText, siteConfigPath);

describe('site configuration parsing', () => {
  it('parses valid JSONC without requiring the configured music file to exist', () => {
    const config = { ...siteConfig, music: 'missing-track.ogg' };

    expect(parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').music)
      .toBe('missing-track.ogg');
  });

  it('keeps starfield and meteor settings in separate entries', () => {
    const parsed = parseSiteConfig(configText, '/fixture/config.jsonc');

    expect(parsed.effects).toEqual(siteConfig.effects);
    expect(parsed.effects.starfield).not.toHaveProperty('meteor');
    expect(parsed.effects.starfield).not.toHaveProperty('starColor');
    expect(parsed.effects.starfield).not.toHaveProperty('starOpacity');
    expect(parsed.effects.meteor).not.toHaveProperty('meteor');
  });

  it('rejects the former combined meteor entry without starfield settings', () => {
    const config = {
      ...siteConfig,
      effects: { meteor: { ...siteConfig.effects.starfield, meteor: siteConfig.effects.meteor } },
    };

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow('/fixture/config.jsonc: Missing or invalid effects.starfield');
  });

  it.each([
    'photography.grid', 'photography.grid.columns', 'image', 'home.featuredMedia.carousel',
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
    'effects.starfield', 'effects.starfield.enabled', 'effects.starfield.starDensity',
    'effects.starfield.starSize', 'effects.starfield.starSize.min', 'effects.starfield.starSize.max',
    'effects.starfield.fadeRatio',
    'effects.starfield.lifetimeMs', 'effects.starfield.lifetimeMs.min', 'effects.starfield.lifetimeMs.max',
    'effects.meteor', 'effects.meteor.enabled',
    'effects.meteor.sampleIntervalMs', 'effects.meteor.prob',
    'effects.meteor.music', 'effects.meteor.music.prob', 'effects.meteor.music.fftSize',
    'effects.meteor.music.frequencyHz', 'effects.meteor.music.frequencyHz.min', 'effects.meteor.music.frequencyHz.max',
    'effects.meteor.music.averageMs', 'effects.meteor.music.releaseMs',
    'effects.meteor.radiant', 'effects.meteor.radiant.x', 'effects.meteor.radiant.y',
    'effects.meteor.showerRatio',
    'effects.meteor.maxDistance',
    'effects.meteor.speed', 'effects.meteor.speed.min', 'effects.meteor.speed.max',
    'effects.meteor.decayMs', 'effects.meteor.decayMs.min', 'effects.meteor.decayMs.max',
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
    [0, 0], [1, 1], [0, 1], [1, 0], [0.6, 0.5], [0.05, 0.5],
  ])('preserves independent meteor probabilities %s / %s at the shared entry', (prob, musicProb) => {
    const config = structuredClone(siteConfig);
    config.effects.meteor.prob = prob;
    config.effects.meteor.music.prob = musicProb;

    const meteor = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').effects.meteor;
    expect(meteor.prob).toBe(prob);
    expect(meteor.music.prob).toBe(musicProb);
  });

  it.each([
    -0.1, 1.1, null, '0.05', {}, { base: 0.05 }, { base: 0.05, peak: 0.5 },
    { min: 0.05, max: 0.5 },
  ])('rejects invalid meteor prob %j with its source', (prob) => {
    const config = {
      ...siteConfig,
      effects: { ...siteConfig.effects, meteor: { ...siteConfig.effects.meteor, prob } },
    };

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow('/fixture/config.jsonc:');
    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow('effects.meteor.prob');
  });

  it('rejects the obsolete meteor probability field with its source', () => {
    const config = structuredClone(siteConfig);
    const legacy = {
      ...config,
      effects: {
        ...config.effects,
        meteor: { ...config.effects.meteor, prob: undefined, probability: { min: 0.05, max: 0.5 } },
      },
    };

    expect(() => parseSiteConfig(JSON.stringify(legacy), '/fixture/config.jsonc'))
      .toThrow('/fixture/config.jsonc: Missing or invalid effects.meteor.prob');
  });

  it.each([
    ['image.widths.high', [960, 480], 'image.widths.high'],
    ['image.widths.medium', [], 'image.widths.medium'],
    ['image.widths.medium', [640, 320], 'image.widths.medium'],
    ['image.widths.high', [320, 320], 'image.widths.high'],
    ['image.dprScale.medium', -1, 'image.dprScale.medium'],
    ['image.dprScale.low', 0, 'image.dprScale.low'],
    ['image.dprScale.high', '2', 'image.dprScale.high'],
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

  it.each(['/', '/photography', '/blog/entry-1'])('accepts canonical navigation href %s', (href) => {
    const config = structuredClone(siteConfig);
    config.navigation.routes.example = { key: 'example', href };
    config.navigation.order = ['example'];

    expect(parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').navigation.routes.example.href)
      .toBe(href);
  });

  it.each([
    '/photography/', '//external.test/path', 'https://external.test', 'photography',
    '/blog//entry', '/blog/../about', '/blog/./entry', '/blog?draft=1',
    '/blog#entry', '/blog\\entry', '/%2e%2e/about', ' /about',
  ])('rejects noncanonical navigation href %s even on unordered routes', (href) => {
    const config = structuredClone(siteConfig);
    config.navigation.order = [];
    config.navigation.routes.example = { key: 'example', href };

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow('navigation.routes.example.href');
  });

  it.each(['../about/avatar.jpg', 'album/../../about/avatar.jpg', '/about/avatar.jpg', 'album\\image.jpg'])(
    'rejects featured path outside photography: %s',
    (item) => {
      const config = structuredClone(siteConfig);
      config.home.featuredMedia.items = [item];

      expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
        .toThrow('/fixture/config.jsonc: Invalid home.featuredMedia.items[0]');
    },
  );

  it('normalizes relative featured items once at the configuration entry', () => {
    const config = structuredClone(siteConfig);
    config.home.featuredMedia.items = ['album/image.jpg', 'album/other.jpg', './album/../image.jpg'];
    const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');

    expect(parsed.home.featuredMedia.items).toEqual(['album/image.jpg', 'album/other.jpg', 'image.jpg']);
  });

  it.each(['0%', '-10%', '101%', '50px', '50', 'calc(50%)', '50%extra'])(
    'rejects invalid slide percentage %s at the entry',
    (value) => {
      const config = structuredClone(siteConfig);
      config.home.featuredMedia.carousel.visual.slideWidth.tablet = value;

      expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
        .toThrow('home.featuredMedia.carousel.visual.slideWidth.tablet');
    },
  );

  it.each(['0.5%', '50%', '100%'])('accepts slide percentage %s at the entry', (value) => {
    const config = structuredClone(siteConfig);
    config.home.featuredMedia.carousel.visual.slideWidth.mobile = value;

    expect(parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').home.featuredMedia.carousel.visual.slideWidth.mobile)
      .toBe(value);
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

  it('ignores obsolete lazy-loading config', () => {
    for (const lazyLoad of [undefined, {}, { rootMargin: null }]) {
      const config = { ...siteConfig, image: { ...siteConfig.image, lazyLoad } };
      const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
      expect(parsed.image).not.toHaveProperty('lazyLoad');
    }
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

  it('provides the validated site configuration from the page data instance', async () => {
    const { siteConfig: instance } = await import('~/app/site');

    expect(instance).toEqual(readSiteConfig());
  });
});
