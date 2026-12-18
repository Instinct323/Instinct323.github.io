import { describe, expect, it } from 'vitest';
import { buildPrimaryNavModel } from '~/app/navigation';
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

