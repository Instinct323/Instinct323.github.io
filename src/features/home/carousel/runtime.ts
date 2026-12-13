import Swiper from 'swiper';
import type { Swiper as SwiperInstance } from 'swiper';
import type { SwiperOptions } from 'swiper/types';
import { EffectCoverflow, Keyboard, Navigation, Pagination } from 'swiper/modules';
import { parseNumericAttr } from '~/shared/utils';
import { assertPositiveInteger } from '~/shared/validation';

const ROOT_SELECTOR = '.home-carousel';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const SWIPER_INIT_FLAG = 'swiperInitialized';

const CAROUSEL_ANIMATION_SPEED_MS = 600;
// Coverflow `depth`: how far behind the active slide adjacent slides sit on the Z axis (px).
const CAROUSEL_COVERFLOW_DEPTH = 100;
// Coverflow `modifier`: multiplier scaling the rotate/stretch/depth values for the effect intensity.
const CAROUSEL_COVERFLOW_MODIFIER = 2.5;

let reducedMotionQuery: MediaQueryList | null = null;
const activeRoots = new Set<SwiperRoot>();

/** @internal */
export function resetCarouselState(): void {
  reducedMotionQuery?.removeEventListener('change', updateMotionSettings);
  reducedMotionQuery = null;
  activeRoots.clear();
}

interface SwiperRoot extends HTMLElement {
  swiperApi?: SwiperInstance;
}

/** Lazily creates and caches the reduced-motion media query so every carousel shares one instance. */
function getReducedMotionQuery(): MediaQueryList {
  if (!reducedMotionQuery) {
    reducedMotionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  }

  return reducedMotionQuery;
}

/** Checks whether the user has requested reduced motion via OS accessibility settings. */
function prefersReducedMotion(): boolean {
  return getReducedMotionQuery().matches;
}

function hideSwipeHint(root: HTMLElement): void {
  if (root.querySelector('.swiper-swipe-hint')) {
    root.classList.add('swiper--interacted');
  }
}

function getCounterPadLength(root: HTMLElement): number {
  const raw = root.getAttribute('data-counter-pad-length');
  return assertPositiveInteger(parseNumericAttr(raw, 2), 'data-counter-pad-length');
}

function updateCounter(swiper: SwiperInstance, counterPadLength: number): void {
  const currentEl = swiper.el.querySelector<HTMLElement>('.count-current');

  if (currentEl) {
    currentEl.textContent = (swiper.realIndex + 1).toString().padStart(counterPadLength, '0');
  }

  const progressFill = swiper.el.querySelector<HTMLElement>('.indicator-progress-fill');
  if (progressFill) {
    const progress = ((swiper.realIndex + 1) / swiper.slides.length) * 100;
    progressFill.style.width = `${progress}%`;
  }
}

function updatePaginationAria(swiper: SwiperInstance): void {
  const bullets = swiper.el.querySelectorAll<HTMLElement>('.swiper-pagination-bullet');

  bullets.forEach((bullet, index) => {
    const isActive = index === swiper.activeIndex;
    bullet.setAttribute('aria-selected', isActive ? 'true' : 'false');
    bullet.setAttribute('tabindex', isActive ? '0' : '-1');
  });
}

/**
 * Returns all `.home-carousel` elements that are HTMLElements
 * (filtering out any non-element matches from `querySelectorAll`).
 */
function getCarouselRoots(): SwiperRoot[] {
  return Array.from(document.querySelectorAll(ROOT_SELECTOR)).filter(
    (root): root is SwiperRoot => root instanceof HTMLElement
  );
}

function getSpaceBetween(root: HTMLElement): number {
  const raw = root.getAttribute('data-space-between');
  const parsed = parseNumericAttr(raw, 0, { float: true });
  return parsed >= 0 ? parsed : 0;
}

/** Effects install DOM state during init; rebuild rather than mutating params alone. */
function updateMotionSettings(): void {
  activeRoots.forEach((root) => {
    const swiper = root.swiperApi!;
    const initialSlide = swiper.realIndex;
    const focused = document.activeElement;
    const focusedBullet = Array.from(root.querySelectorAll('.swiper-pagination-bullet')).indexOf(focused as Element);
    const interacted = root.classList.contains('swiper--interacted');
    destroySwiper(root);
    root.swiperApi = new Swiper(root, { ...createSwiperConfig(root), initialSlide });
    root.classList.toggle('swiper--interacted', interacted);

    if (focused instanceof HTMLElement && root.contains(focused)) {
      focused.focus({ preventScroll: true });
    } else if (focusedBullet >= 0) {
      root.querySelectorAll<HTMLElement>('.swiper-pagination-bullet')[focusedBullet]?.focus({ preventScroll: true });
    }
  });
}

function destroySwiper(root: SwiperRoot): void {
  // Swiper clears inline styles, including author-owned sizing and preview tokens.
  const customProperties = [root, ...root.querySelectorAll<HTMLElement>('.swiper-slide')].map((element) => ({
    element,
    properties: Array.from(element.style).filter((name) => name.startsWith('--')).map((name) => ({
      name, value: element.style.getPropertyValue(name), priority: element.style.getPropertyPriority(name),
    })),
  }));
  root.swiperApi?.destroy(true, true);
  customProperties.forEach(({ element, properties }) => {
    properties.forEach(({ name, value, priority }) => element.style.setProperty(name, value, priority));
  });
  root.querySelectorAll('.swiper-slide-shadow-left, .swiper-slide-shadow-right').forEach((shadow) => shadow.remove());
  delete root.swiperApi;
}

function createSwiperConfig(root: SwiperRoot): SwiperOptions {
  const prevEl = root.querySelector<HTMLElement>('.nav-arrow--prev');
  const nextEl = root.querySelector<HTMLElement>('.nav-arrow--next');
  const paginationEl = root.querySelector<HTMLElement>('.swiper-pagination');
  const useReducedMotion = prefersReducedMotion();
  const spaceBetween = getSpaceBetween(root);
  const counterPadLength = getCounterPadLength(root);

  return {
    modules: [Navigation, Pagination, EffectCoverflow, Keyboard],
    effect: useReducedMotion ? 'slide' : 'coverflow',
    coverflowEffect: {
      rotate: 0,
      stretch: 0,
      depth: CAROUSEL_COVERFLOW_DEPTH,
      modifier: CAROUSEL_COVERFLOW_MODIFIER,
      slideShadows: true,
    },
    centeredSlides: true,
    slidesPerView: 'auto',
    spaceBetween,
    loop: true,
    speed: useReducedMotion ? 0 : CAROUSEL_ANIMATION_SPEED_MS,
    keyboard: {
      enabled: true,
      onlyInViewport: true,
    },
    navigation: {
      prevEl,
      nextEl,
    },
    pagination: {
      el: paginationEl,
      clickable: true,
      renderBullet(index: number, className: string): string {
        return `<button type="button" class="${className}" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}" aria-label="Go to slide ${index + 1}" tabindex="${index === 0 ? '0' : '-1'}"></button>`;
      },
    },
    on: {
      init(_this: SwiperInstance) {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused.closest('.carousel-fallback-nav')?.closest(ROOT_SELECTOR) === root) {
          root.querySelector<HTMLElement>('.swiper-wrapper')?.focus({ preventScroll: true });
        }
        root.dataset[SWIPER_INIT_FLAG] = 'true';
        root.classList.add('swiper--initialized');
        updateCounter(_this, counterPadLength);
      },
      slideChange(_this: SwiperInstance) {
        hideSwipeHint(root);
        updateCounter(_this, counterPadLength);
        updatePaginationAria(_this);
      },
      click() {
        hideSwipeHint(root);
      },
      touchStart() {
        hideSwipeHint(root);
      },
    },
  };
}

/**
 * Initializes the supplied carousel roots with coverflow effect.
 * Swiper needs the DOM to be ready so it can measure slide dimensions correctly.
 */
export function initFeaturedMediaCarousels(roots: SwiperRoot[] = getCarouselRoots()): void {
  roots.forEach((root) => {
    if (root.dataset[SWIPER_INIT_FLAG] === 'true') return;

    const slides = root.querySelectorAll('.swiper-slide');
    if (slides.length === 0) return;

    root.swiperApi = new Swiper(root, createSwiperConfig(root));
    if (activeRoots.size === 0) {
      getReducedMotionQuery().addEventListener('change', updateMotionSettings);
    }
    activeRoots.add(root);
  });
}

/** Releases Swiper's document listeners and observers before a page swap. */
export function destroyFeaturedMediaCarousel(root: SwiperRoot): void {
  destroySwiper(root);
  delete root.dataset[SWIPER_INIT_FLAG];
  root.classList.remove('swiper--initialized', 'swiper--interacted');
  activeRoots.delete(root);
  if (activeRoots.size === 0) {
    reducedMotionQuery?.removeEventListener('change', updateMotionSettings);
    reducedMotionQuery = null;
  }
}
