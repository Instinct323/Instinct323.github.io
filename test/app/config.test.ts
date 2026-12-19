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

  it.each(['jpg', 'jpeg', 'webp', 'png'])('accepts background .%s filenames without requiring assets during parsing', (extension) => {
    const background = { desktop: `missing-desktop.${extension}`, mobile: `missing-mobile.${extension}` };
    const config = { ...siteConfig, background };

    expect(parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').background).toEqual(background);
  });

  it.each(['desktop', 'mobile'] as const)('rejects invalid background.%s filenames', (device) => {
    for (const value of [
      '', ' ', null, 123, ' image.jpg', 'image.jpg ', '../image.jpg',
      '/image.jpg', 'folder/image.jpg', 'folder\\image.jpg', 'image..jpg',
      'image.svg', 'image.gif', 'image.jpg?raw', 'image.png#fragment', 'image',
    ]) {
      const config = { ...siteConfig, background: { ...siteConfig.background, [device]: value } };

      expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
        .toThrow(`/fixture/config.jsonc: Invalid background.${device}:`);
    }
  });

  it.each([
    'metadata.siteUrl', 'metadata.defaultTitle', 'metadata.defaultDescription',
    'background', 'background.desktop', 'background.mobile',
    'photography.grid', 'photography.grid.columns', 'image', 'home', 'home.featuredMedia.carousel',
    'image.widths.medium', 'image.dprScale.high', 'image.placeholderEffect',
    'home.hero.eyebrow', 'home.layout.contentWidth', 'home.layout.sectionOrder', 'home.layout.editorialGapVariant',
    'home.editorialHero.deckFields', 'home.editorialHero.showDeckDivider',
    'home.featuredMedia.items', 'home.featuredMedia.carousel.ariaLabel',
    'home.featuredMedia.carousel.prevButtonAriaLabel', 'home.featuredMedia.carousel.nextButtonAriaLabel',
    'home.featuredMedia.carousel.emptyText', 'home.featuredMedia.carousel.showNavigationArrows',
    'home.featuredMedia.carousel.showIndicator', 'home.featuredMedia.carousel.counterPadLength',
    'home.featuredMedia.carousel.visual',
    'home.featuredMedia.carousel.visual.slideWidth.mobile',
    'photography.grid.columns.desktop', 'photography.grid.columns.mobile', 'photography.grid.gap',
    'effects.starfield', 'effects.starfield.starSize.0',
    'effects.startrail', 'effects.startrail.enabled', 'effects.startrail.durationMs',
    'effects.startrail.angleDeg',
    'effects.stardust', 'effects.stardust.enabled',
    'effects.stardust.stars', 'effects.stardust.stars.density', 'effects.stardust.stars.size',
    'effects.stardust.stars.brightProb', 'effects.stardust.stars.primaryProb',
    'effects.stardust.motion', 'effects.stardust.motion.durationMs', 'effects.stardust.motion.distancePx',
    'effects.stardust.motion.diffuseRatio',
    'effects.stardust.glow', 'effects.stardust.glow.haloRadiusPx',
    'effects.stardust.glow.shadowBlur', 'effects.stardust.glow.rayLengthPx',
    'effects.meteor', 'effects.meteor.prob', 'effects.meteor.music.frequencyHz.1',
  ])('validates %s at the shared entry and reports its source', (field) => {
    const config = structuredClone(siteConfig);
    const keys = field.split('.');
    const key = keys.pop()!;
    const parent = keys.reduce((value, part) => value[part] as Record<string, unknown>, config as unknown as Record<string, unknown>);
    delete parent[key];

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow(new RegExp(`^/fixture/config\\.jsonc:.*${field.replaceAll('.', '\\.')}`));
  });

  it.each([
    ['effects.startrail.durationMs', 0],
    ['effects.startrail.angleDeg', 0],
    ['effects.startrail.angleDeg', 91],
    ['effects.stardust.enabled', 'true'],
    ['effects.stardust.stars', null],
    ['effects.stardust.motion', []],
    ['effects.stardust.glow', 'glow'],
    ['effects.stardust.motion.durationMs', 0],
    ['effects.stardust.stars.brightProb', -0.1],
    ['effects.stardust.stars.primaryProb', 1.1],
    ['effects.stardust.stars.density', -1],
    ['effects.stardust.stars.size', [0, 6]],
    ['effects.stardust.glow.haloRadiusPx', [13, 7]],
    ['effects.stardust.glow.shadowBlur', -1],
    ['effects.stardust.glow.rayLengthPx', 0],
    ['effects.stardust.motion.distancePx', [18, 8]],
    ['effects.stardust.motion.diffuseRatio', -0.1],
    ['effects.stardust.motion.diffuseRatio', 1],
    ['image.widths.high', [960, 480]],
    ['image.dprScale.high', '2'],
    ['image.placeholderEffect', 'unknown'],
    ['home.layout.sectionOrder', ['unknown']],
    ['home.layout.sectionOrder', []],
    ['home.layout.sectionOrder', ['carousel', 'hero', 'carousel']],
    ['home.layout.contentWidth', 'unknown'],
    ['home.editorialHero.deckFields', ['unknown']],
    ['home.editorialHero.deckFields', ['location', 'organization', 'location']],
    ['navigation.order', ['home', 'blog', 'home']],
    ['photography.grid.columns.desktop', 0],
    ['photography.grid.gap', 'invalid'],
  ] as const)('rejects invalid downstream %s before page loading', (field, value) => {
    const config = structuredClone(siteConfig);
    const keys = field.split('.');
    const key = keys.pop()!;
    const parent = keys.reduce((entry, part) => entry[part] as Record<string, unknown>, config as unknown as Record<string, unknown>);
    parent[key] = value;

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow(new RegExp(`^/fixture/config\\.jsonc:.*${field.replaceAll('.', '\\.')}`));
  });

  it('keeps normal and music-driven meteor probabilities independent even when their sum exceeds one', () => {
    const config = structuredClone(siteConfig);
    config.effects.meteor.prob = 0.6;
    config.effects.meteor.music.prob = 0.5;
    const { meteor } = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc').effects;
    expect(meteor).toMatchObject({ prob: 0.6, music: { prob: 0.5 } });
  });

  it('preserves empty navigation order and editorial deck fields', () => {
    const config = structuredClone(siteConfig);
    config.navigation.order = [];
    config.home.editorialHero.deckFields = [];

    const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
    expect(parsed.navigation.order).toEqual([]);
    expect(parsed.home.editorialHero.deckFields).toEqual([]);
  });

  it.each([0, 0.2, 0.99])('preserves custom blog stardust parameters with diffuseRatio %s', (diffuseRatio) => {
    const config = structuredClone(siteConfig);
    config.effects.stardust = {
      enabled: false,
      stars: { density: 2000, size: [2, 5], brightProb: 0.2, primaryProb: 0.3 },
      motion: { durationMs: 800, distancePx: [10, 20], diffuseRatio },
      glow: { haloRadiusPx: [8, 15], shadowBlur: 4, rayLengthPx: 9.5 },
    };

    const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
    expect(parsed.effects.stardust).toEqual(config.effects.stardust);
  });

  it('accepts zero stardust shadow blur', () => {
    const config = structuredClone(siteConfig);
    config.effects.stardust.glow.shadowBlur = 0;

    const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
    expect(parsed.effects.stardust.glow.shadowBlur).toBe(0);
  });

  it.each([[0, 0], [0, 1], [1, 0], [0.4, 0.6], [0.2, 0.3]])(
    'accepts mutually exclusive stardust probabilities %s / %s',
    (brightProb, primaryProb) => {
      const config = structuredClone(siteConfig);
      Object.assign(config.effects.stardust.stars, { brightProb, primaryProb });

      const parsed = parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc');
      expect(parsed.effects.stardust.stars).toEqual(config.effects.stardust.stars);
    },
  );

  it('rejects stardust probabilities whose sum exceeds one', () => {
    const config = structuredClone(siteConfig);
    Object.assign(config.effects.stardust.stars, { brightProb: 0.6, primaryProb: 0.5 });

    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc'))
      .toThrow('/fixture/config.jsonc: Invalid effects.stardust.stars.brightProb + effects.stardust.stars.primaryProb');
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

  it('rejects malformed JSONC and invalid site URL without silent fallbacks', () => {
    expect(() => parseSiteConfig('{"metadata": }', '/fixture/config.jsonc')).toThrow('/fixture/config.jsonc:');
    const config = { ...siteConfig, metadata: { ...siteConfig.metadata, siteUrl: 'not-a-url' } };
    expect(() => parseSiteConfig(JSON.stringify(config), '/fixture/config.jsonc')).toThrow('metadata.siteUrl');
  });

  it('resolves the configured music filename and public path', () => {
    const music = resolveMusicConfig(siteConfig.music);

    expect(music.fileName).toBe(siteConfig.music);
    expect(music.publicPath).toBe(`/music/${encodeURIComponent(siteConfig.music)}`);
    expect(music.mimeType).toBe('audio/ogg; codecs="vorbis"');
  });

  it('resolveMusicConfig rejects paths instead of hiding invalid configuration', () => {
    expect(() => resolveMusicConfig('../track.ogg')).toThrow(
      'Invalid music: filename must not contain path separators',
    );
  });
});

describe('site configuration file loading', () => {
  it('checks each asset relative to the configuration and rejects directories', () => {
    const directory = mkdtempSync(join(tmpdir(), 'site-config-loader-'));
    const filePath = join(directory, 'config.jsonc');
    const config = { ...siteConfig, background: { desktop: 'desktop.jpg', mobile: 'mobile.png' } };
    const assets = [
      ['music', join(directory, 'music', config.music)],
      ['background.desktop', join(directory, 'background', config.background.desktop)],
      ['background.mobile', join(directory, 'background', config.background.mobile)],
    ] as const;

    try {
      writeFileSync(filePath, JSON.stringify(config));
      mkdirSync(join(directory, 'music'));
      mkdirSync(join(directory, 'background'));
      for (const [, path] of assets) writeFileSync(path, '');
      expect(readSiteConfig(filePath)).toEqual(config);

      for (const [field, path] of assets) {
        const message = `${filePath}: ${field}: configured asset missing or not a file: ${path}`;
        rmSync(path);
        expect(() => readSiteConfig(filePath)).toThrow(message);
        mkdirSync(path);
        expect(() => readSiteConfig(filePath)).toThrow(message);
        rmSync(path, { recursive: true });
        writeFileSync(path, '');
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
