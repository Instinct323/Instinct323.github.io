/**
 * Generic panel-toggle controller for publication cards.
 *
 * Any button with `data-panel-toggle` and `data-target` becomes a toggle.
 * Optional `data-show-label` / `data-hide-label` control button text.
 * Optional `data-embed` on the toggle lazy-loads an iframe src inside the panel.
 *
 * Only one panel per `.publication-item` may be expanded at a time.
 */

function setPanelState(toggle: Element, panel: HTMLElement, expanded: boolean): void {
  if (expanded) {
    panel.removeAttribute('hidden');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.textContent = toggle.getAttribute('data-hide-label') ?? toggle.textContent;
    const embedUrl = toggle.getAttribute('data-embed');
    if (embedUrl) panel.querySelector('iframe')?.setAttribute('src', embedUrl);
  } else {
    panel.setAttribute('hidden', '');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = toggle.getAttribute('data-show-label') ?? toggle.textContent;
    panel.querySelector('iframe')?.removeAttribute('src');
  }
}

/** Initializes all panel toggles, enforcing one-open-per-item. */
export function initPublicationPanelToggles(root: HTMLElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  root.querySelectorAll('[data-panel-toggle]').forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const targetId = toggle.getAttribute('data-target');
      if (!targetId) {
        if (import.meta.env?.DEV) {
          console.warn('[initPublicationPanelToggles] missing data-target on toggle element:', toggle);
        }
        return;
      }

      const panel = root.querySelector<HTMLElement>(`[id="${targetId}"]`);
      if (!panel) {
        if (import.meta.env?.DEV) {
          console.warn(`[initPublicationPanelToggles] panel not found for targetId: ${targetId}`);
        }
        return;
      }

      const expand = panel.hasAttribute('hidden');
      if (expand) {
        toggle.closest('.publication-item')
          ?.querySelectorAll('[aria-expanded="true"]')
          .forEach((other) => {
            if (other === toggle) return;
            const otherPanel = root.querySelector<HTMLElement>(`[id="${other.getAttribute('data-target') ?? ''}"]`);
            if (otherPanel) setPanelState(other, otherPanel, false);
          });
      }

      setPanelState(toggle, panel, expand);
    }, { signal });
  });
  return () => controller.abort();
}

/** Highlights the sticky alphaXiv link when publications are nearby or hovered. */
export function initPublicationLinkCue(root: HTMLElement): (() => void) | undefined {
  const publications = root.querySelector<HTMLElement>('.publication-section');
  const links = root.querySelector<HTMLElement>('.links-section');
  const alphaXiv = links?.querySelector<HTMLAnchorElement>('[data-link-key="alphaxiv" i]');
  if (!publications || !links || !alphaXiv) return;

  const controller = new AbortController();
  const { signal } = controller;
  let mousePosition: { x: number; y: number } | null = null;
  const update = (): void => {
    const bounds = publications.getBoundingClientRect();
    const mouseInside = mousePosition !== null
      && mousePosition.x >= bounds.left && mousePosition.x < bounds.right
      && mousePosition.y >= bounds.top && mousePosition.y < bounds.bottom;
    const linkBounds = links.getBoundingClientRect();
    const distance = bounds.top - linkBounds.bottom;
    const threshold = 1.5 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const aboveLinks = linkBounds.top - bounds.bottom;
    alphaXiv.toggleAttribute('data-glow', aboveLinks <= threshold && (mouseInside || distance <= threshold));
  };

  let frame = 0;
  const scheduleUpdate = (): void => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };

  window.addEventListener('scroll', scheduleUpdate, { passive: true, signal });
  window.addEventListener('resize', scheduleUpdate, { signal });
  publications.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    mousePosition = { x: event.clientX, y: event.clientY };
    update();
  }, { signal });
  publications.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    mousePosition = { x: event.clientX, y: event.clientY };
    scheduleUpdate();
  }, { signal });
  publications.addEventListener('pointerleave', () => {
    mousePosition = null;
    update();
  }, { signal });
  const cleanup = (): void => {
    controller.abort();
    cancelAnimationFrame(frame);
    alphaXiv.removeAttribute('data-glow');
  };
  update();
  return cleanup;
}

/** Mounts publication interactions within an about-content root. */
export function mountPublicationInteractions(root: HTMLElement): () => void {
  const cleanupToggles = initPublicationPanelToggles(root);
  const cleanupCue = initPublicationLinkCue(root);
  return () => {
    cleanupToggles();
    cleanupCue?.();
  };
}
