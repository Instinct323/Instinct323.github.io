/** The bar lives outside the outlet. CSS delays its appearance for fast navigations. */
export function initNavigationProgress() {
  const progress = document.querySelector<HTMLElement>('[data-navigation-progress]')!;
  let active: AbortSignal | undefined;

  const reset = () => {
    if (!active) return;
    active.removeEventListener('abort', reset);
    active = undefined;
    delete progress.dataset.state;
    // Flush cancelled transitions so repeated clicks restart the delay.
    progress.getAnimations().forEach(animation => animation.cancel());
  };

  function prepareLoad(event: DocumentEventMap['astro:before-preparation']) {
    reset();
    const { from, to, signal, loader } = event;
    if (from.pathname === to.pathname && from.search === to.search) return loader;
    if (event.defaultPrevented || signal.aborted) return loader;

    active = signal;
    signal.addEventListener('abort', reset, { once: true });
    return async () => {
      if (active === signal) progress.dataset.state = 'loading';
      try {
        await loader();
        // The outgoing fade is not loading time. Don't reveal the bar during it.
        if (active === signal && (event.defaultPrevented || getComputedStyle(progress).visibility === 'hidden')) {
          reset();
        }
      } catch (error) {
        if (active === signal) reset();
        throw error;
      }
    };
  }

  document.addEventListener('astro:before-swap', ({ signal, viewTransition }) => {
    if (active !== signal) return;
    // An older transition can finish after a subsequent navigation starts.
    void viewTransition.finished.then(
      () => {
        if (active === signal) progress.dataset.state = 'complete';
      },
      () => {
        if (active === signal) reset();
      },
    );
  });

  progress.addEventListener('transitionend', event => {
    if (event.propertyName === 'opacity' && progress.dataset.state === 'complete') reset();
  });
  window.addEventListener('pagehide', reset);
  return prepareLoad;
}
