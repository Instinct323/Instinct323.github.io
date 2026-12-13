import { clamp } from '../utils.ts';
import { assertBoolean, assertFiniteNumber, assertObject, assertPositiveInteger, assertString } from '../validation.ts';

export interface HomePageCarouselSlideWidth {
  desktop: string;
  tablet: string;
  mobile: string;
}

export interface HomePageCarouselVisualConfig {
  spaceBetween: number;
  slideWidth: HomePageCarouselSlideWidth;
  inactiveOpacity: number;
}

export interface HomePageCarouselConfig {
  ariaLabel: string;
  prevButtonAriaLabel: string;
  nextButtonAriaLabel: string;
  emptyText: string;
  showNavigationArrows: boolean;
  showIndicator: boolean;
  counterPadLength: number;
  visual: HomePageCarouselVisualConfig;
}

export type HomepageSectionKey = 'hero' | 'carousel';
export type HomepageHeroDeckField = 'location' | 'organization';
export type HomepageEditorialGapVariant = 'tight' | 'roomy';

export interface HomePageHero {
  eyebrow: string;
}

export interface HomePageFeaturedMediaConfig {
  items: string[];
  carousel: HomePageCarouselConfig;
}

export interface HomePageConfig {
  hero: HomePageHero;
  layout: {
    contentWidth: 'compact' | 'standard' | 'wide';
    sectionOrder: HomepageSectionKey[];
    editorialGapVariant: HomepageEditorialGapVariant;
  };
  editorialHero: {
    deckFields: HomepageHeroDeckField[];
    showDeckDivider: boolean;
  };
  featuredMedia: HomePageFeaturedMediaConfig;
}

/**
 * Validates and normalizes the carousel visual configuration.
 */
export function resolveFeaturedCarouselVisual(visual: unknown): HomePageCarouselVisualConfig {
  const source = assertObject<Partial<HomePageCarouselVisualConfig>>(visual, 'carousel visual');

  const slideWidth = source.slideWidth;
  if (!slideWidth || typeof slideWidth !== 'object') {
    throw new Error('Missing carousel visual.slideWidth configuration');
  }

  const swRaw = slideWidth as Partial<HomePageCarouselVisualConfig['slideWidth']>;
  const sw: HomePageCarouselVisualConfig['slideWidth'] = {
    desktop: assertString(swRaw.desktop, 'carousel visual.slideWidth.desktop'),
    tablet: assertString(swRaw.tablet, 'carousel visual.slideWidth.tablet'),
    mobile: assertString(swRaw.mobile, 'carousel visual.slideWidth.mobile'),
  };
  for (const [key, value] of Object.entries(sw)) {
    const percentage = Number(value.slice(0, -1));
    if (!/^\d+(?:\.\d+)?%$/.test(value) || !Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
      throw new Error(`Invalid carousel visual.slideWidth.${key}: expected a percentage in (0, 100]`);
    }
  }

  const spaceBetween = assertFiniteNumber(source.spaceBetween, 'carousel visual.spaceBetween');
  if (spaceBetween < 0) {
    throw new Error('Missing or invalid carousel visual.spaceBetween (must be a non-negative number)');
  }

  const inactiveOpacityRaw = assertFiniteNumber(source.inactiveOpacity, 'carousel visual.inactiveOpacity');
  const inactiveOpacity = clamp(inactiveOpacityRaw, 0, 1);

  return {
    spaceBetween,
    slideWidth: sw,
    inactiveOpacity,
  };
}

export function resolveFeaturedMediaConfig(
  featuredMedia: HomePageFeaturedMediaConfig,
): HomePageFeaturedMediaConfig {
  const source = assertObject<HomePageFeaturedMediaConfig>(featuredMedia, 'home.featuredMedia');
  if (!Array.isArray(source.items)) {
    throw new Error('Invalid home.featuredMedia.items: expected an array');
  }
  const items = source.items.map((item, index) => assertString(item, `home.featuredMedia.items[${index}]`));
  const carousel = assertObject<HomePageFeaturedMediaConfig['carousel']>(source.carousel, 'home.featuredMedia.carousel');
  let visual;
  try {
    visual = resolveFeaturedCarouselVisual(carousel.visual);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replaceAll('carousel visual', 'home.featuredMedia.carousel.visual'));
  }

  return {
    items,
    carousel: {
      ariaLabel: assertString(carousel.ariaLabel, 'home.featuredMedia.carousel.ariaLabel'),
      prevButtonAriaLabel: assertString(carousel.prevButtonAriaLabel, 'home.featuredMedia.carousel.prevButtonAriaLabel'),
      nextButtonAriaLabel: assertString(carousel.nextButtonAriaLabel, 'home.featuredMedia.carousel.nextButtonAriaLabel'),
      emptyText: assertString(carousel.emptyText, 'home.featuredMedia.carousel.emptyText'),
      showNavigationArrows: assertBoolean(carousel.showNavigationArrows, 'home.featuredMedia.carousel.showNavigationArrows'),
      showIndicator: assertBoolean(carousel.showIndicator, 'home.featuredMedia.carousel.showIndicator'),
      counterPadLength: assertPositiveInteger(carousel.counterPadLength, 'home.featuredMedia.carousel.counterPadLength'),
      visual,
    },
  };
}

export function resolveHomePageConfig(home: HomePageConfig): HomePageConfig {
  const source = assertObject<HomePageConfig>(home, 'home');
  const hero = assertObject<HomePageConfig['hero']>(source.hero, 'home.hero');
  const layout = assertObject<HomePageConfig['layout']>(source.layout, 'home.layout');
  const editorialHero = assertObject<HomePageConfig['editorialHero']>(source.editorialHero, 'home.editorialHero');
  if (!['compact', 'standard', 'wide'].includes(layout.contentWidth)) {
    throw new Error('Invalid home.layout.contentWidth: expected compact, standard or wide');
  }
  if (!['tight', 'roomy'].includes(layout.editorialGapVariant)) {
    throw new Error('Invalid home.layout.editorialGapVariant: expected tight or roomy');
  }
  if (!Array.isArray(layout.sectionOrder) || !layout.sectionOrder.every((key) => ['hero', 'carousel'].includes(key))) {
    throw new Error('Invalid home.layout.sectionOrder: expected an array of hero or carousel');
  }
  if (layout.sectionOrder.length === 0 || new Set(layout.sectionOrder).size !== layout.sectionOrder.length) {
    throw new Error('Invalid home.layout.sectionOrder: expected a non-empty array without duplicates');
  }
  if (!Array.isArray(editorialHero.deckFields) || !editorialHero.deckFields.every((key) => ['location', 'organization'].includes(key))) {
    throw new Error('Invalid home.editorialHero.deckFields: expected an array of location or organization');
  }
  if (new Set(editorialHero.deckFields).size !== editorialHero.deckFields.length) {
    throw new Error('Invalid home.editorialHero.deckFields: expected an array without duplicates');
  }

  return {
    hero: { eyebrow: assertString(hero.eyebrow, 'home.hero.eyebrow') },
    layout,
    editorialHero: {
      deckFields: editorialHero.deckFields,
      showDeckDivider: assertBoolean(editorialHero.showDeckDivider, 'home.editorialHero.showDeckDivider'),
    },
    featuredMedia: resolveFeaturedMediaConfig(source.featuredMedia),
  };
}
