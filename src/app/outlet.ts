import { swapFunctions } from 'astro:transitions/client';
import { initNavigationProgress } from './progress';
import { activeNavigationIndex, syncPrimaryNavigation } from './navigation';

function matchingLocalScope(nextDocument: Document) {
  const scope = document.querySelector<HTMLElement>('[data-local-transition]')?.dataset.localTransition;
  if (!scope) return;
  const target = nextDocument.querySelector<HTMLElement>('[data-local-transition]');
  return target?.dataset.localTransition === scope ? target : undefined;
}

function createOutletTransition(getMotion: () => { durationMs: number } | undefined) {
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

  async function leave(event: DocumentEventMap['astro:before-preparation']) {
    const motion = getMotion();
    if (matchingLocalScope(event.newDocument) || !motion) {
      transition?.finish();
      return;
    }

    const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
    const duration = motion.durationMs;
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
  }

  function enter() {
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
  }

  return { leave, enter, get active() { return !!transition; } };
}

function swapOutlet(nextDocument: Document, fading: boolean) {
  const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
  const nextOutlet = nextDocument.querySelector<HTMLElement>('[data-page-outlet]')!;
  const activeElement = document.activeElement;
  const focusWasInOutlet = activeElement !== null && outlet.contains(activeElement);
  const restoreFocus = swapFunctions.saveFocus();

  // Keep Astro's script deduplication, head lifecycle and outlet persistence.
  swapFunctions.deselectScripts(nextDocument);
  swapFunctions.swapRootAttributes(nextDocument);
  if (fading) document.documentElement.dataset.outletTransition = '';
  swapFunctions.swapHeadElements(nextDocument);

  syncPrimaryNavigation(document, nextDocument);

  // A body swap normally removes the previous route's live region.
  document.querySelectorAll('.astro-route-announcer').forEach((announcer) => announcer.remove());
  swapFunctions.swapBodyElement(nextOutlet, outlet);
  if (focusWasInOutlet && !activeElement.isConnected) {
    nextOutlet.focus({ preventScroll: true });
  } else {
    restoreFocus();
  }
}

export function initOutletSwap(
  getMotion: () => { durationMs: number; moveTo(_index: number | undefined): void } | undefined,
): void {
  const prepareLoad = initNavigationProgress();
  const transition = createOutletTransition(getMotion);
  let preservedScroll: ScrollToOptions | undefined;
  let targetIndex: number | undefined;

  document.addEventListener('astro:before-preparation', (event) => {
    // Only the document load contributes to progress, never the outgoing fade.
    const loader = prepareLoad(event);
    event.loader = async () => {
      await loader();
      if (!event.signal.aborted && !event.defaultPrevented) await transition.leave(event);
    };
  });

  document.addEventListener('astro:before-swap', (event) => {
    event.swap = () => {
      const nextDocument = event.newDocument;
      const local = matchingLocalScope(nextDocument);
      const fromIndex = activeNavigationIndex(document);
      const toIndex = activeNavigationIndex(nextDocument);
      targetIndex = !local && fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex
        ? toIndex
        : undefined;
      preservedScroll = local?.hasAttribute('data-preserve-scroll')
        && event.navigationType !== 'traverse' && !event.to.hash
        ? { left: window.scrollX, top: window.scrollY, behavior: 'instant' }
        : undefined;
      swapOutlet(nextDocument, transition.active);
    };
  });

  document.addEventListener('astro:after-swap', () => {
    getMotion()?.moveTo(targetIndex);
    targetIndex = undefined;
    // Astro resets scroll between swap and after-swap.
    if (preservedScroll) {
      window.scrollTo(preservedScroll);
      preservedScroll = undefined;
    }
    transition.enter();
  });
}
