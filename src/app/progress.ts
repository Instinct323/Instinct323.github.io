/** The bar lives outside the outlet. CSS delays its appearance for fast navigations. */
export function initNavigationProgress(): void {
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

  document.addEventListener('astro:before-preparation', event => {
    reset();
    const { from, to, signal, loader } = event;
    if (from.pathname === to.pathname && from.search === to.search) return;
    if (event.defaultPrevented || signal.aborted) return;

    active = signal;
    signal.addEventListener('abort', reset, { once: true });
    event.loader = async () => {
      if (active === signal) progress.dataset.state = 'loading';
      try {
        await loader();
        if (active === signal && event.defaultPrevented) reset();
      } catch (error) {
        if (active === signal) reset();
        throw error;
      }
    };
  });

  document.addEventListener('astro:before-swap', ({ signal, viewTransition }) => {
    if (active !== signal) return;
    // An older transition can finish after a subsequent navigation starts.
    void viewTransition.finished.then(
      () => {
        if (active !== signal) return;
        if (getComputedStyle(progress).visibility === 'hidden') reset();
        else progress.dataset.state = 'complete';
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
}
