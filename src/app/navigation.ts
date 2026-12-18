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
