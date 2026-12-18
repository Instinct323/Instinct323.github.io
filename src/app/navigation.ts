import type { NavigationConfig, SiteNavRoute } from '~/app/config';
import { wordsToTitle } from '~/shared/content/normalize';

export interface SiteNavItem extends SiteNavRoute {
  label: string;
  testId: string;
}

export interface SiteNavModel {
  ariaLabel: string;
  items: SiteNavItem[];
}

/** Reads the configured navigation order, including ownership of nested routes. */
export function activeNavigationIndex(page: Document): number {
  const links = Array.from(page.querySelectorAll<HTMLAnchorElement>('[data-primary-nav] a'));
  let index = -1;
  for (let current = 0; current < links.length; current++) {
    if (links[current].dataset.active === 'true'
      && (index === -1 || links[current].getAttribute('href')!.length > links[index].getAttribute('href')!.length)) {
      index = current;
    }
  }
  return index;
}

/** Builds the primary navigation model from the configured route order. */
export function buildPrimaryNavModel({ order, routes }: NavigationConfig): SiteNavModel {
  const items = order.map((key) => {
    const route = routes[key];
    if (!route) {
      throw new Error(`buildNavItems: key "${key}" not found in navigation.routes`);
    }
    return {
      key: route.key,
      href: route.href,
      testId: 'nav-' + route.key,
      label: wordsToTitle([route.key]),
    };
  });
  return { ariaLabel: 'Primary navigation', items };
}
