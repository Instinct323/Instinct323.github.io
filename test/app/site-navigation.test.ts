// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  activeNavigationIndex, buildPrimaryNavModel, initPrimaryNavigation,
  matchPrimaryNavigation, syncPrimaryNavigation,
} from '~/app/navigation';
import type { NavigationConfig } from '~/app/config';

const routes: NavigationConfig['routes'] = {
  home: { key: 'home', href: '/' },
  project: { key: 'my-page', href: '/project' },
};

describe('primary navigation activation', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  function activate(from: string, href: string, options: MouseEventInit = {}, attributes = '') {
    vi.stubGlobal('location', new URL(from, window.location.origin));
    document.body.innerHTML = `<nav data-primary-nav>
      <a href="${href}" data-active="true" aria-current="page" ${attributes}><span>Home</span></a>
    </nav>`;
    const nav = document.querySelector<HTMLElement>('nav')!;
    initPrimaryNavigation(nav);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...options });
    // Observe the event at the same level as Astro without performing a real jsdom navigation.
    let preventedAtRouter = false;
    document.addEventListener('click', (click) => {
      preventedAtRouter = click.defaultPrevented;
      click.preventDefault();
    }, { once: true });
    nav.querySelector('span')!.dispatchEvent(event);
    return { preventedAtRouter, link: nav.querySelector('a')! };
  }

  it.each(['/', '/about/'])('prevents an exact repeat visit to %s before the router', (path) => {
    const { preventedAtRouter, link } = activate(path, path);
    expect(preventedAtRouter).toBe(true);
    expect(link.getAttribute('href')).toBe(path);
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(link.tabIndex).toBe(0);
  });

  it('also prevents keyboard-generated clicks without disabling or blurring the link', () => {
    const { link } = activate('/', '/', { detail: 0 });
    link.focus();
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(link);
  });

  it.each([
    ['/', '/about/'],
    ['/blog/article/', '/blog/'],
    ['/about/', '/about'],
    ['/?filter=one', '/'],
    ['/', '/?filter=one'],
    ['/#heading', '/'],
    ['/', '/#heading'],
    ['/#heading', '/#heading'],
    ['/#', '/#'],
    ['/', 'https://example.org/'],
  ])('preserves navigation from %s to %s regardless of active markers', (from, to) => {
    expect(activate(from, to).preventedAtRouter).toBe(false);
  });

  it.each<MouseEventInit>([
    { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 },
  ])('preserves modified and non-primary clicks: %o', (options) => {
    expect(activate('/', '/', options).preventedAtRouter).toBe(false);
  });

  it.each(['download', 'target="_blank"', 'data-astro-reload'])('preserves explicit browser behavior: %s', (attributes) => {
    expect(activate('/', '/', {}, attributes).preventedAtRouter).toBe(false);
  });

  it('does not intercept links outside the primary navigation', () => {
    vi.stubGlobal('location', new URL('/', window.location.origin));
    document.body.innerHTML = '<nav data-primary-nav></nav><a href="/"><span>Outside</span></a>';
    initPrimaryNavigation(document.querySelector<HTMLElement>('nav')!);
    let preventedAtRouter = true;
    document.addEventListener('click', (event) => {
      preventedAtRouter = event.defaultPrevented;
      event.preventDefault();
    }, { once: true });
    document.querySelector('span')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(preventedAtRouter).toBe(false);
  });

});

describe('buildPrimaryNavModel', () => {
  it('uses route keys for labels and test IDs in configured order', () => {
    expect(buildPrimaryNavModel({ order: ['project', 'home'], routes })).toEqual({
      ariaLabel: 'Primary navigation',
      items: [
        { key: 'my-page', href: '/project', testId: 'nav-my-page', label: 'My-page' },
        { key: 'home', href: '/', testId: 'nav-home', label: 'Home' },
      ],
    });
  });

  it('returns empty items array when order is empty', () => {
    expect(buildPrimaryNavModel({ order: [], routes }).items).toEqual([]);
  });

  it('throws when an order key is missing from routes', () => {
    expect(() => buildPrimaryNavModel({ order: ['missing-key'], routes })).toThrow('missing-key');
  });
});

describe('matchPrimaryNavigation', () => {
  const items = buildPrimaryNavModel({
    order: ['series', 'home', 'blog'],
    routes: {
      home: { key: 'home', href: '/' },
      blog: { key: 'blog', href: '/blog' },
      series: { key: 'series', href: '/blog/series' },
    },
  }).items;

  it.each([
    ['/', 1, [false, true, false], [false, true, false]],
    ['/blog/', 2, [false, false, true], [false, false, true]],
    ['/blog/series///', 0, [true, false, true], [true, false, false]],
    ['/blog/series/article/', 0, [true, false, true], [false, false, false]],
    ['/blog/series-other/', 2, [false, false, true], [false, false, false]],
    ['/blog-other/', -1, [false, false, false], [false, false, false]],
  ])('matches %s with longest ownership and exact-page semantics', (path, index, active, exact) => {
    const result = matchPrimaryNavigation(path, items);
    expect(result.activeIndex).toBe(index);
    expect(result.items.map((item) => item.isActive)).toEqual(active);
    expect(result.items.map((item) => item.isCurrentPage)).toEqual(exact);
    expect(result.items.map((item) => item.href)).toEqual(items.map((item) => item.href));
  });

  it('leaves empty navigation without an owner', () => {
    expect(matchPrimaryNavigation('/', [])).toEqual({ items: [], activeIndex: -1 });
  });
});

it('reads the SSR index directly and activates navigation in place', () => {
  const current = document.implementation.createHTMLDocument();
  const next = document.implementation.createHTMLDocument();
  current.body.innerHTML = '<nav data-primary-nav data-active-index="2"><a class="custom" data-active="false">Blog</a></nav>';
  next.body.innerHTML = '<nav data-primary-nav data-active-index="0"><a class="is-active" data-active="true" aria-current="page">Blog</a></nav>';
  const nav = current.querySelector('nav')!;
  const link = nav.querySelector('a')!;
  expect(activeNavigationIndex(current)).toBe(2);

  syncPrimaryNavigation(current, next);

  expect(current.querySelector('nav')).toBe(nav);
  expect(nav.querySelector('a')).toBe(link);
  expect(activeNavigationIndex(current)).toBe(0);
  expect(link.className).toBe('custom is-active');
  expect(link.getAttribute('data-active')).toBe('true');
  expect(link.getAttribute('aria-current')).toBe('page');
});
