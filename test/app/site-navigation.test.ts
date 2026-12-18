// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { activeNavigationIndex, buildPrimaryNavModel } from '~/app/navigation';
import type { NavigationConfig } from '~/app/config';

const routes: NavigationConfig['routes'] = {
  home: { key: 'home', href: '/' },
  project: { key: 'my-page', href: '/project' },
};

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

it('uses the configured DOM order and the most specific active owner, ignoring other links', () => {
  const page = document.implementation.createHTMLDocument();
  page.body.innerHTML = `<a href="/extra/" data-active="true"></a>
    <nav data-primary-nav>
      <a href="/blog/series/" data-active="true"></a>
      <a href="/" data-active="false"></a>
      <a href="/blog/" data-active="true"></a>
    </nav>`;
  expect(activeNavigationIndex(page)).toBe(0);
});

it('leaves unlisted pages and empty navigation without a phase', () => {
  const page = document.implementation.createHTMLDocument();
  page.body.innerHTML = '<nav data-primary-nav><a href="/" data-active="false"></a></nav>';
  expect(activeNavigationIndex(page)).toBe(-1);
  page.body.innerHTML = '<nav data-primary-nav></nav>';
  expect(activeNavigationIndex(page)).toBe(-1);
});
