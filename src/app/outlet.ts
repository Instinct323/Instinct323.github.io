import { swapFunctions } from 'astro:transitions/client';
import { initNavigationProgress } from './progress';
import { activeNavigationIndex } from './navigation';

const syncAttributes = (current: Element, next: Element, attributes: string[]) => {
  for (const attribute of attributes) {
    const value = next.getAttribute(attribute);
    if (value === null) current.removeAttribute(attribute);
    else current.setAttribute(attribute, value);
  }
};

const localTransition = (page: Document) =>
  page.querySelector<HTMLElement>('[data-local-transition]')?.dataset.localTransition;

const canAnimate = (nextDocument: Document): boolean => {
  const local = localTransition(document);
  if (local && local === localTransition(nextDocument)) return false;
  const stars = document.querySelector<HTMLElement>('.site-stars');
  return nextDocument.documentElement.dataset.starTrailEnabled === 'true'
    && stars !== null && stars.style.display !== 'none'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

export function initOutletSwap(): void {
  const prepareLoad = initNavigationProgress();
  let articleScroll: ScrollToOptions | undefined;
  let transition: {
    animation: Animation;
    duration: number;
    from: number;
    entering: boolean;
    finish: () => void;
  } | undefined;

  function currentOpacity(): number {
    if (!transition) return 1;
    const progress = transition.animation.effect!.getComputedTiming().progress ?? 0;
    return transition.entering ? progress : transition.from * (1 - progress);
  }

  document.addEventListener('astro:before-preparation', (event) => {
    // Only the document load contributes to progress, never the outgoing fade.
    const loader = prepareLoad(event);
    event.loader = async () => {
      await loader();
      if (event.signal.aborted || event.defaultPrevented) return;
      if (!canAnimate(event.newDocument)) {
        transition?.finish();
        return;
      }

      const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
      const duration = Number(event.newDocument.documentElement.dataset.starTrailDuration);
      const opacity = currentOpacity();
      transition?.finish();
      try {
        const animation = outlet.animate(
          [{ opacity }, { opacity: 0 }],
          { duration: duration * 5 / 16, easing: 'ease-in', fill: 'forwards' },
        );
        const state = {
          animation,
          duration,
          from: opacity,
          entering: false,
          finish: () => {
            if (transition !== state) return;
            transition = undefined;
            event.signal.removeEventListener('abort', abort);
            state.animation.cancel();
            delete document.documentElement.dataset.outletTransition;
          },
        };
        // Keep an incoming page's fade alive while a newer route loads.
        const abort = () => {
          if (!state.entering) state.finish();
        };
        transition = state;
        document.documentElement.dataset.outletTransition = '';
        event.signal.addEventListener('abort', abort, { once: true });
        await animation.finished.catch(state.finish);
        if (event.signal.aborted || event.defaultPrevented) state.finish();
      } catch {
        // A canceled or unavailable animation must never block the route swap.
        transition?.finish();
      }
    };
  });

  document.addEventListener('astro:after-swap', () => {
    // Astro resets scroll after swapping paths, even for a local article change.
    if (articleScroll) {
      window.scrollTo(articleScroll);
      articleScroll = undefined;
    }
    const state = transition;
    if (!state || state.entering) return;
    state.animation.cancel();
    const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
    state.entering = true;
    try {
      state.animation = outlet.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { delay: state.duration * 7 / 8, duration: state.duration * 5 / 16, easing: 'ease-out', fill: 'both' },
      );
      void state.animation.finished.then(state.finish, state.finish);
    } catch {
      state.finish();
    }
  });

  document.addEventListener('astro:before-swap', (event) => {
    event.swap = () => {
      const nextDocument = event.newDocument;
      articleScroll = localTransition(document) === 'article'
        && localTransition(nextDocument) === 'article'
        && event.navigationType !== 'traverse' && !event.to.hash
        ? { left: window.scrollX, top: window.scrollY, behavior: 'instant' }
        : undefined;
      const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
      const nextOutlet = nextDocument.querySelector<HTMLElement>('[data-page-outlet]')!;
      const activeElement = document.activeElement;
      const focusWasInOutlet = activeElement !== null && outlet.contains(activeElement);
      const restoreFocus = swapFunctions.saveFocus();
      const orbitEnabled = canAnimate(nextDocument);
      const fromIndex = activeNavigationIndex(document);
      const toIndex = activeNavigationIndex(nextDocument);

      // Keep Astro's script deduplication, head lifecycle and outlet persistence.
      // ClientRouter still runs incoming scripts and announces the new page.
      swapFunctions.deselectScripts(nextDocument);
      swapFunctions.swapRootAttributes(nextDocument);
      // Only configured navigation pages participate; nested routes share their owner.
      delete document.documentElement.dataset.orbitTarget;
      if (orbitEnabled && fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
        document.documentElement.dataset.orbitTarget = String(toIndex);
      }
      if (transition) document.documentElement.dataset.outletTransition = '';
      swapFunctions.swapHeadElements(nextDocument);

      syncAttributes(document.body, nextDocument.body, ['style', 'data-shell']);
      syncAttributes(
        document.querySelector('main.site-shell')!,
        nextDocument.querySelector('main.site-shell')!,
        ['data-shell'],
      );

      const nextLinks = nextDocument.querySelectorAll<HTMLAnchorElement>('[data-primary-nav] a');
      document.querySelectorAll<HTMLAnchorElement>('[data-primary-nav] a').forEach((link, index) => {
        const nextLink = nextLinks[index];
        link.classList.toggle('is-active', nextLink.classList.contains('is-active'));
        syncAttributes(link, nextLink, ['data-active', 'aria-current']);
      });

      // A body swap normally removes the previous route's live region.
      document.querySelectorAll('.astro-route-announcer').forEach((announcer) => announcer.remove());
      swapFunctions.swapBodyElement(nextOutlet, outlet);
      if (focusWasInOutlet && !activeElement.isConnected) {
        nextOutlet.focus({ preventScroll: true });
      } else {
        restoreFocus();
      }
    };
  });
}
