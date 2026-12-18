// Site build output contract: asserts published routes match shared shell, navigation, and page contracts.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import { parse as parseJsonc } from 'jsonc-parser';
import { JSDOM } from 'jsdom';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(SITE_DIR, 'dist');
const SITE_CONFIG_PATH = path.join(SITE_DIR, 'content', 'config.jsonc');
const RECORD_VORBIS_MIME_TYPE = 'audio/ogg; codecs=&quot;vorbis&quot;';

const ROUTE_HTML_FILES = new Map([
  ['/', path.join(DIST_DIR, 'index.html')],
  ['/about/', path.join(DIST_DIR, 'about', 'index.html')],
  ['/blog/', path.join(DIST_DIR, 'blog', 'index.html')],
  ['/photography/', path.join(DIST_DIR, 'photography', 'index.html')],
]);

const ASTRO_ASSET_PREFIX = '/_astro/';
const MARKDOWN_ASSET_PREFIX = '/markdown-assets/';
const referencedAttachments = new Set();

const NAV_HREFS = {
  home: '/',
  about: '/about/',
  blog: '/blog/',
  photography: '/photography/',
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readSiteConfig() {
  const raw = readFileSync(SITE_CONFIG_PATH, 'utf8');
  const cfg = parseJsonc(raw);
  assert.ok(cfg && typeof cfg === 'object', `Failed to parse site config: ${SITE_CONFIG_PATH}`);
  return cfg;
}

function getConfiguredMusic(cfg) {
  assert.equal(typeof cfg.music, 'string', 'Site config music must be a filename string');
  return {
    fileName: cfg.music,
    publicPath: `/music/${encodeURIComponent(cfg.music)}`,
  };
}

function readRouteHtml(fp) {
  assert.ok(existsSync(fp), `Built route file missing: ${fp}`);
  return readFileSync(fp, 'utf8');
}

function listFiles(directory, prefix = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(prefix, entry.name);
    return entry.isDirectory() ? listFiles(path.join(directory, entry.name), relative) : [relative];
  });
}

function assertPublishedRootAndPrivateSources() {
  const publicRoot = path.join(SITE_DIR, 'content/pub-root');
  const publicFiles = new Set(listFiles(publicRoot));
  for (const relative of publicFiles) {
    const emitted = path.join(DIST_DIR, relative);
    assert.ok(existsSync(emitted), `Explicit public file missing: ${relative}`);
    assert.deepEqual(readFileSync(emitted), readFileSync(path.join(publicRoot, relative)), `Public file bytes changed: ${relative}`);
  }

  const privateSources = listFiles(path.join(SITE_DIR, 'content'))
    .filter((relative) => !relative.startsWith(`pub-root${path.sep}`) && /\.(?:md|jsonc|json)$/i.test(relative));
  for (const relative of privateSources) {
    for (const candidate of [relative, path.join('content', relative)]) {
      if (!publicFiles.has(candidate)) {
        assert.ok(!existsSync(path.join(DIST_DIR, candidate)), `Private author source was published: ${candidate}`);
      }
    }
  }
  for (const relative of listFiles(DIST_DIR)) {
    if (/\.(?:md|jsonc)$/i.test(relative)) {
      assert.ok(publicFiles.has(relative), `Unexpected author source in output: ${relative}`);
    }
  }
}

function assertArticleAttachments(html, tokens, sourcePath, about = false) {
  const references = [];
  const visit = (token) => {
    const reference = token.attrGet('src') ?? token.attrGet('href');
    if (reference && !/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\/)/i.test(reference)) {
      const resolved = new URL(reference, pathToFileURL(sourcePath));
      if (resolved.pathname.includes('/assets/')) {
        references.push(resolved);
        referencedAttachments.add(path.relative(path.join(SITE_DIR, 'content'), fileURLToPath(resolved)));
      }
    }
    token.children?.forEach(visit);
  };
  tokens.forEach(visit);
  const body = html.match(about
    ? /data-testid="about-markdown"[^>]*>([\s\S]*?)<\/article>/
    : /id="detail-content"[^>]*>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(body, `Missing attachment container for ${sourcePath}`);
  const emitted = [...body.matchAll(/<(?:img|a)\b([^>]*)>/g)]
    .map((match) => getAttribute(match[1], 'src') ?? getAttribute(match[1], 'href'))
    .filter((reference) => reference?.startsWith(MARKDOWN_ASSET_PREFIX))
    .map((reference) => new URL(reference.replaceAll('&amp;', '&'), 'https://output.invalid'));
  assert.equal(emitted.length, references.length, `Attachment reference count differs for ${sourcePath}`);
  for (let index = 0; index < references.length; index++) {
    const actual = emitted[index];
    const expected = references[index];
    assert.equal(actual.search, expected.search, 'Attachment query must be preserved');
    assert.equal(actual.hash, expected.hash, 'Attachment fragment must be preserved');
    const outputPath = path.join(DIST_DIR, decodeURIComponent(actual.pathname));
    assert.ok(existsSync(outputPath), `Referenced attachment missing: ${actual.pathname}`);
    assert.deepEqual(readFileSync(outputPath), readFileSync(fileURLToPath(expected)), `Attachment bytes differ: ${actual.pathname}`);
  }
}

function assertOnlyReferencedAttachments() {
  const directory = path.join(DIST_DIR, 'markdown-assets');
  const published = existsSync(directory) ? listFiles(directory) : [];
  assert.deepEqual(published.sort(), [...referencedAttachments].sort(), 'Only referenced Markdown attachments may be published');
}

function readStylesheetBundles(routeHtml, route) {
  const hrefPattern = /<link\b[^>]*\brel=(['"])stylesheet\1[^>]*\bhref=(['"])([^'"]+)\2/gi;
  const cssParts = [...routeHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(match => match[1]);
  let match = hrefPattern.exec(routeHtml);

  while (match !== null) {
    const href = match[3];
    if (!href.startsWith(ASTRO_ASSET_PREFIX) || !href.endsWith('.css')) {
      match = hrefPattern.exec(routeHtml);
      continue;
    }

    const assetPath = path.join(DIST_DIR, href.replace(/^\//, ''));
    assert.ok(existsSync(assetPath), `Route ${route} stylesheet missing: ${assetPath}`);
    cssParts.push(readFileSync(assetPath, 'utf8'));
    match = hrefPattern.exec(routeHtml);
  }

  assert.ok(cssParts.some(css => css.includes('.site-shell')), `Route ${route} should include shell styles`);
  return cssParts.join('\n');
}

function getStartTagAttrsByTestId(html, testId) {
  const pattern = new RegExp(`<([a-zA-Z0-9-]+)\\b([^>]*)\\bdata-testid=(['"])${escapeRegExp(testId)}\\3([^>]*)>`, 'i');
  const match = html.match(pattern);
  assert.ok(match, `Missing data-testid="${testId}"`);
  return `${match[2]} ${match[4]}`;
}

function getStartTagAttrsById(html, id) {
  const pattern = new RegExp(`<([a-zA-Z0-9-]+)\\b([^>]*)\\bid=(['"])${escapeRegExp(id)}\\3([^>]*)>`, 'i');
  const match = html.match(pattern);
  assert.ok(match, `Missing id="${id}"`);
  return `${match[2]} ${match[4]}`;
}

function getAttribute(attrs, name) {
  const pattern = new RegExp(`\\b${escapeRegExp(name)}=(['"])(.*?)\\1`, 'i');
  const match = attrs.match(pattern);
  return match ? match[2] : null;
}

function assertHasTestId(html, testId) {
  getStartTagAttrsByTestId(html, testId);
}

function assertHasId(html, id) {
  getStartTagAttrsById(html, id);
}

function getStartTagAttrsByClass(html, className) {
  const startTagPattern = /<[a-zA-Z0-9-]+\b([^>]*)>/g;
  return Array.from(html.matchAll(startTagPattern), (match) => match[1]).filter((attrs) =>
    getAttribute(attrs, 'class')?.split(/\s+/).includes(className),
  );
}

function assertCarouselHooks(homeHtml) {
  const attrs = getStartTagAttrsByTestId(homeHtml, 'home-carousel');

  assert.ok(getAttribute(attrs, 'aria-label'), 'Carousel aria-label should exist');
  assert.ok(getAttribute(attrs, 'data-space-between'), 'Carousel spacing hook should exist');
  assert.ok(getAttribute(attrs, 'data-counter-pad-length'), 'Carousel counter pad hook should exist');

  assertHasTestId(homeHtml, 'carousel-viewport');
}

function assertPrimaryNavigation(routeHtml, route, cfg) {
  const navOrder = cfg.navigation.order;
  const expectedNavItems = navOrder.map((key) => ({ key, href: NAV_HREFS[key] }));

  let prevIndex = -1;
  for (const item of expectedNavItems) {
    const navPattern = new RegExp(`<a\\b[^>]*data-testid=(['"])nav-${item.key}\\1[^>]*>`, 'i');
    const navMatch = routeHtml.match(navPattern);
    assert.ok(navMatch, `Route ${route} is missing primary nav item nav-${item.key}`);
    const attrs = getStartTagAttrsByTestId(routeHtml, `nav-${item.key}`);
    const isCurrentPage = route === item.href;
    const isActive = isCurrentPage || (item.href !== '/' && route.startsWith(item.href));
    assert.equal(getAttribute(attrs, 'href'), item.href, `Route ${route} nav-${item.key} destination`);
    assert.equal(getAttribute(attrs, 'data-active'), String(isActive), `Route ${route} nav-${item.key} active state`);
    assert.equal(getAttribute(attrs, 'class')?.split(/\s+/).includes('is-active') ?? false, isActive, `Route ${route} nav-${item.key} active class`);
    assert.equal(getAttribute(attrs, 'aria-current'), isCurrentPage ? 'page' : null, `Route ${route} nav-${item.key} current page semantics`);

    const currentIndex = routeHtml.indexOf(navMatch[0]);
    assert.ok(currentIndex > prevIndex, `Route ${route} primary nav order should keep ${item.key} after previous link`);
    prevIndex = currentIndex;
  }
}

function assertSharedShellOutput(routeHtml, route) {
  const document = JSDOM.fragment(routeHtml);
  assert.equal(document.querySelectorAll('[data-shell]').length, 0, `Route ${route} shell name must be declared only on html`);
  for (const [name, content] of [
    ['astro-view-transitions-enabled', 'true'],
    ['astro-view-transitions-fallback', 'swap'],
  ]) {
    const metas = document.querySelectorAll(`meta[name="${name}"]`);
    assert.equal(metas.length, 1, `Route ${route} needs one ${name} marker`);
    assert.equal(metas[0].getAttribute('content'), content, `Route ${route} router ${name}`);
  }

  const outlets = document.querySelectorAll('[data-page-outlet]');
  assert.equal(outlets.length, 1, `Route ${route} needs exactly one page outlet`);
  const outlet = outlets[0];
  const shell = document.querySelector('main.site-shell');
  assert.ok(shell?.contains(outlet), `Route ${route} outlet must be inside the main shell`);

  const header = shell.querySelector('[data-testid="primary-header"]');
  const footer = shell.querySelector('footer');
  assert.ok(header && !outlet.contains(header), `Route ${route} header must stay outside the outlet`);
  assert.ok(footer && !outlet.contains(footer), `Route ${route} footer must stay outside the outlet`);
  assert.ok(header.compareDocumentPosition(outlet) & outlet.DOCUMENT_POSITION_FOLLOWING, `Route ${route} outlet must follow the header`);
  assert.ok(outlet.compareDocumentPosition(footer) & outlet.DOCUMENT_POSITION_FOLLOWING, `Route ${route} outlet must precede the footer`);

  for (const selector of ['.site-frame', '[data-testid="record-control"]']) {
    const elements = document.querySelectorAll(selector);
    assert.equal(elements.length, 1, `Route ${route} needs one ${selector}`);
    assert.ok(!outlet.contains(elements[0]), `Route ${route} ${selector} must stay outside the outlet`);
  }

  const backgrounds = document.querySelectorAll('.site-frame picture');
  assert.equal(backgrounds.length, 1, `Route ${route} needs exactly one native background picture`);
  const sources = backgrounds[0].querySelectorAll('source');
  assert.equal(sources.length, 1, `Route ${route} background needs one desktop source`);
  assert.equal(sources[0].getAttribute('media'), '(min-width: 768px)', `Route ${route} background source must target desktop`);
  assert.ok(sources[0].getAttribute('srcset')?.trim(), `Route ${route} desktop background needs a source`);
  const images = backgrounds[0].querySelectorAll('img');
  assert.equal(images.length, 1, `Route ${route} background needs one fallback image`);
  assert.ok(images[0].getAttribute('src')?.trim(), `Route ${route} background fallback needs a source`);
  assert.equal(images[0].getAttribute('fetchpriority'), 'low', `Route ${route} background must use low fetch priority`);

  return outlet;
}


function assertShellStyleOutput(routeHtml, route, shellName) {
  const htmlMatch = routeHtml.match(/<html\b([^>]*)>/i);
  assert.ok(htmlMatch, `Route ${route} should include html tag`);
  const htmlAttrs = htmlMatch[1];
  assert.equal(getAttribute(htmlAttrs, 'data-shell'), shellName, `Route ${route} html should expose shell name ${shellName}`);
  const inlineStyle = getAttribute(htmlAttrs, 'style');
  assert.match(inlineStyle ?? '', /(?:^|;)\s*--layout-content-width\s*:\s*[^;\s][^;]*/, `Route ${route} html should declare the shell content width`);
}

function assertPhotographyPageCompleteness(photographyHtml) {
  assertHasTestId(photographyHtml, 'photography-sticky-nav');

  const navChipPattern = /\bdata-testid=(['"])photography-chip-[^'"]+\1/gi;
  const matches = photographyHtml.match(navChipPattern) ?? [];
  assert.ok(matches.length > 0, 'Photography page should render at least one nav chip');
  for (const [, attrs] of photographyHtml.matchAll(/<a\b([^>]*\bdata-testid=(['"])photography-chip-[^'"]+\2[^>]*)>/g)) {
    const href = getAttribute(attrs, 'href');
    assert.ok(href?.startsWith('#'), 'Photography categories should use native fragment links');
    assertHasId(photographyHtml, decodeURIComponent(href.slice(1)));
  }
}

function assertCarouselControlAria(homeHtml, cfg) {
  const carouselCfg = cfg.home.featuredMedia.carousel;
  const hasMultipleSlides = Array.isArray(cfg.home.featuredMedia.items) && cfg.home.featuredMedia.items.length > 1;
  if (!carouselCfg.showNavigationArrows || !hasMultipleSlides) {
    return;
  }

  const prevAttrs = getStartTagAttrsByTestId(homeHtml, 'carousel-prev');
  const nextAttrs = getStartTagAttrsByTestId(homeHtml, 'carousel-next');

  assert.equal(getAttribute(prevAttrs, 'aria-label'), carouselCfg.prevButtonAriaLabel, 'Carousel prev aria-label should match config');
  assert.equal(getAttribute(nextAttrs, 'aria-label'), carouselCfg.nextButtonAriaLabel, 'Carousel next aria-label should match config');
}

function assertNoSourceModulePreload(homeHtml) {
  assert.doesNotMatch(
    homeHtml,
    /<link\b[^>]*\brel=(['"])modulepreload\1[^>]*\bhref=(['"])\/src\//i,
    'Home route should not preload source-file module paths; use built assets only'
  );
}

function assertNativeMediaOutput(html, route, cfg, outlet) {
  assert.doesNotMatch(html, /<template\b|<noscript\b/, `${route} must not gate reading or images on mounting`);
  assert.doesNotMatch(html, /aria-busy="true"/, `${route} must not start permanently busy`);
  if (route !== '/' && route !== '/photography/') return;

  const expectedCount = route === '/'
    ? cfg.home.featuredMedia.items.length
    : listFiles(path.join(SITE_DIR, 'content/photography')).filter((file) => /\.(?:jpg|jpeg|png|webp)$/i.test(file)).length;
  const images = [...outlet.querySelectorAll('img')];
  assert.equal(images.length, expectedCount, `${route} must publish each image once as native HTML`);
  for (const [index, image] of images.entries()) {
    const featured = route === '/' && index === 0;
    const candidates = image.getAttribute('srcset').split(',').map(item => item.trim().split(/\s+/)[0]);
    assert.equal(image.getAttribute('src'), candidates.at(-1), 'Reuse the largest responsive candidate as fallback');
    assert.ok(Number(image.getAttribute('width')) > 0 && Number(image.getAttribute('height')) > 0, 'Native images need intrinsic dimensions');
    assert.equal(image.getAttribute('loading'), featured ? 'eager' : 'lazy');
    assert.equal(image.getAttribute('decoding'), 'async');
    assert.equal(image.getAttribute('fetchpriority'), featured ? 'high' : 'auto');
  }
  const placeholders = outlet.querySelectorAll('.image-lazy-placeholder');
  assert.equal(placeholders.length, expectedCount);
  for (const placeholder of placeholders) {
    assert.ok(placeholder.hasAttribute('hidden'), 'Without JS, loading indicators must start hidden');
  }
}

function assertBlogPageCompleteness(blogHtml) {
  const articleBody = (html) => html.match(/id="detail-content"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  const sourceDir = path.join(SITE_DIR, 'content/blog');
  const slugs = readdirSync(sourceDir).filter((slug) => existsSync(path.join(sourceDir, slug, 'README.md'))).sort();
  assert.ok(slugs.length > 0, 'Expected source articles');
  const items = getStartTagAttrsByClass(blogHtml, 'blog-item');
  const links = items.map((attrs) => getAttribute(attrs, 'href'));
  assert.equal(links.length, slugs.length, 'Directory must link each article exactly once');
  assert.equal(new Set(links).size, slugs.length, 'Directory links must be unique');
  assert.deepEqual([...links].sort(), slugs.map((slug) => `/blog/${encodeURIComponent(slug)}/`).sort());
  function assertPostList(html, selected) {
    assertHasId(html, 'blog-list');
    const entries = getStartTagAttrsByClass(html, 'blog-item');
    assert.deepEqual(entries.map((attrs) => getAttribute(attrs, 'href')), links);
    const active = entries.filter((attrs) => getAttribute(attrs, 'class').split(/\s+/).includes('active'));
    assert.deepEqual(active.map((attrs) => getAttribute(attrs, 'href')), [selected]);
    assert.doesNotMatch(html, /file:\/\//);
  }
  assertPostList(blogHtml, links[0]);
  assert.deepEqual(
    readdirSync(path.join(DIST_DIR, 'blog')).filter((name) => statSync(path.join(DIST_DIR, 'blog', name)).isDirectory()).sort(),
    slugs,
    'Each source article must have exactly one detail directory',
  );
  const sitemap = readdirSync(DIST_DIR).filter((name) => /^sitemap.*\.xml$/.test(name))
    .map((name) => readFileSync(path.join(DIST_DIR, name), 'utf8')).join('\n');
  const cfg = readSiteConfig();
  const music = getConfiguredMusic(cfg);
  const markdown = new MarkdownIt({ html: false }).use(katex);
  const containsMath = (token) => token.type === 'math_inline' || token.type === 'math_block' || token.children?.some(containsMath);
  for (const slug of slugs) {
    const route = `/blog/${encodeURIComponent(slug)}/`;
    const html = readRouteHtml(path.join(DIST_DIR, 'blog', slug, 'index.html'));
    const source = matter(readFileSync(path.join(sourceDir, slug, 'README.md'), 'utf8'));
    const tokens = markdown.parse(source.content, {});
    assertArticleAttachments(html, tokens, path.join(sourceDir, slug, 'README.md'));
    const title = typeof source.data.title === 'string' && source.data.title.trim() || slug;
    const escapedTitle = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    assert.ok(html.includes(`<title>${escapedTitle}</title>`), `${route} must have its own document title`);
    assert.match(html, new RegExp(`id="detail-title"[^>]*>${escapeRegExp(escapedTitle)}</h1>`));
    const body = articleBody(html);
    assert.ok(body?.replace(/<[^>]*>/g, '').trim(), `${route} must contain readable article text`);
    assertHasId(html, 'blog-detail-card');
    assertPostList(html, route);
    if (route === links[0]) {
      assert.match(blogHtml, new RegExp(`id="detail-title"[^>]*>${escapeRegExp(escapedTitle)}</h1>`));
      assert.equal(articleBody(blogHtml), body);
    }
    const mathStyles = [...html.matchAll(/<link\b[^>]*href="[^"]*katex[^"]*\.css"[^>]*>/g)];
    assert.equal(mathStyles.length, tokens.some(containsMath) ? 1 : 0, `${route} must load KaTeX CSS exactly when needed`);
    const canonicals = [...html.matchAll(/<link\b([^>]*\brel="canonical"[^>]*)>/g)];
    assert.equal(canonicals.length, 1, `${route} needs one canonical`);
    const canonical = getAttribute(canonicals[0][1], 'href');
    assert.equal(canonical, new URL(route, cfg.metadata.siteUrl).href);
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`), `${route} missing from sitemap`);
    assertPrimaryNavigation(html, route, cfg);
    const outlet = assertSharedShellOutput(html, route);
    assertRecordControlOutput(html, route, music);
    assertShellStyleOutput(html, route, 'default');
    assertNativeMediaOutput(html, route, cfg, outlet);
  }
}

function assertRecordControlOutput(routeHtml, route, music) {
  const control = getStartTagAttrsByTestId(routeHtml, 'record-control');
  assert.equal(getAttribute(control, 'data-record-src'), music.publicPath);
  assert.equal(getAttribute(control, 'data-record-type'), RECORD_VORBIS_MIME_TYPE);
  assert.doesNotMatch(routeHtml, /<audio\b[^>]*\bdata-record-audio\b/i, `Route ${route} must not instantiate the player when parsed for navigation`);

  const buttonAttrs = getStartTagAttrsByTestId(routeHtml, 'record-control-button');
  assert.equal(getAttribute(buttonAttrs, 'type'), 'button', `Route ${route} record control should use a native button`);
  assert.equal(getAttribute(buttonAttrs, 'aria-pressed'), 'false', `Route ${route} record control should render unpressed`);
  assert.equal(getAttribute(buttonAttrs, 'aria-label'), 'Play music', `Route ${route} record control should expose a generic play label`);
}

function assertPublishedRecordTrack(music) {
  const musicDir = path.join(DIST_DIR, 'music');
  const trackPath = path.join(musicDir, music.fileName);
  assert.ok(existsSync(trackPath), `Record track missing from build output: ${trackPath}`);
  const trackStats = statSync(trackPath);
  assert.ok(trackStats.isFile(), `Record track should be a file: ${trackPath}`);
  assert.ok(trackStats.size > 0, `Record track should not be empty: ${trackPath}`);
  assert.deepEqual(readFileSync(trackPath), readFileSync(path.join(SITE_DIR, 'content/music', music.fileName)), 'Published music bytes should equal the configured source');
  assert.deepEqual(
    readdirSync(musicDir).sort(),
    [music.fileName],
    'Build output should publish only the configured music track',
  );
}

function main() {
  const cfg = readSiteConfig();
  const music = getConfiguredMusic(cfg);
  const warnings = [];

  const htmlByRoute = {};
  for (const [route, fp] of ROUTE_HTML_FILES) {
    htmlByRoute[route] = readRouteHtml(fp);
  }

  const homeHtml = htmlByRoute['/'];
  const aboutHtml = htmlByRoute['/about/'];
  const blogHtml = htmlByRoute['/blog/'];
  const photographyHtml = htmlByRoute['/photography/'];
  for (const [route, routeHtml] of Object.entries(htmlByRoute)) {
    readStylesheetBundles(routeHtml, route);
    assertPrimaryNavigation(routeHtml, route, cfg);
    const outlet = assertSharedShellOutput(routeHtml, route);
    assertRecordControlOutput(routeHtml, route, music);
    assertNativeMediaOutput(routeHtml, route, cfg, outlet);
  }

  assertHasTestId(homeHtml, 'home-editorial-hero');

  assertPublishedRecordTrack(music);
  assertPublishedRootAndPrivateSources();

  assertShellStyleOutput(homeHtml, '/', 'home');
  assertShellStyleOutput(aboutHtml, '/about/', 'about');
  assertHasTestId(aboutHtml, 'about-links');
  assertShellStyleOutput(blogHtml, '/blog/', 'default');
  assertShellStyleOutput(photographyHtml, '/photography/', 'photography');

  assertBlogPageCompleteness(blogHtml);
  assertArticleAttachments(
    aboutHtml,
    new MarkdownIt({ html: false }).parse(readFileSync(path.join(SITE_DIR, 'content/about/introduction.md'), 'utf8'), {}),
    path.join(SITE_DIR, 'content/about/introduction.md'),
    true,
  );
  assert.doesNotMatch(aboutHtml, /<link\b[^>]*href="[^"]*katex[^"]*\.css"/, 'About must not load math styles');
  assertOnlyReferencedAttachments();
  assertPhotographyPageCompleteness(photographyHtml);
  assertCarouselControlAria(homeHtml, cfg);
  assertCarouselHooks(homeHtml);
  assertNoSourceModulePreload(homeHtml);

  const summary = {
    checkedRoutes: Array.from(ROUTE_HTML_FILES.keys()),
    warningCount: warnings.length,
    warnings,
  };
  console.warn(`SITE_CONTRACT_REPORT=${JSON.stringify(summary)}`);

  console.warn('Site output assertions passed for routes /, /about/, /blog/, /photography/.');
}

main();
