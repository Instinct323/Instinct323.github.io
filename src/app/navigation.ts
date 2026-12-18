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

/** Matches exact pages and all ancestors, with the longest match owning the route. */
export function matchPrimaryNavigation(pathname: string, items: readonly SiteNavItem[]) {
  const path = pathname.replace(/\/+$/, '') || '/';
  let activeIndex = -1;
  const matchedItems = items.map((item, index) => {
    const isCurrentPage = path === item.href;
    const isActive = isCurrentPage || (item.href !== '/' && path.startsWith(`${item.href}/`));
    if (isActive && (activeIndex === -1 || item.href.length > items[activeIndex].href.length)) {
      activeIndex = index;
    }
    return { ...item, isCurrentPage, isActive };
  });
  return { items: matchedItems, activeIndex };
}

/** Stops redundant primary-nav visits before they reach the document-level router. */
export function initPrimaryNavigation(nav: HTMLElement): void {
  nav.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    if (!link || link.hasAttribute('download') || link.hasAttribute('data-astro-reload')
      || (link.target && link.target !== '_self')) return;

    // Compare the full URL, not the active section: children, queries and anchors still navigate.
    if (link.href === window.location.href && !link.href.includes('#')) {
      event.preventDefault();
    }
  });
}

/** Reads the configured navigation order, including ownership of nested routes. */
export function activeNavigationIndex(page: Document): number {
  const nav = page.querySelector<HTMLElement>('[data-primary-nav]');
  return nav ? Number(nav.dataset.activeIndex) : -1;
}

/** Updates the persistent header without replacing links or unrelated classes. */
export function syncPrimaryNavigation(current: Document, next: Document): void {
  const currentNav = current.querySelector<HTMLElement>('[data-primary-nav]')!;
  const nextNav = next.querySelector<HTMLElement>('[data-primary-nav]')!;
  currentNav.dataset.activeIndex = nextNav.dataset.activeIndex!;
  const nextLinks = nextNav.querySelectorAll<HTMLAnchorElement>('a');
  currentNav.querySelectorAll<HTMLAnchorElement>('a').forEach((link, index) => {
    const nextLink = nextLinks[index];
    link.classList.toggle('is-active', nextLink.classList.contains('is-active'));
    for (const attribute of ['data-active', 'aria-current']) {
      const value = nextLink.getAttribute(attribute);
      if (value === null) link.removeAttribute(attribute);
      else link.setAttribute(attribute, value);
    }
  });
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
