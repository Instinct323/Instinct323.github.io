/**
 * Generic panel-toggle controller for publication cards.
 *
 * Any button with `data-panel-toggle` and `data-target` becomes a toggle.
 * Optional `data-show-label` / `data-hide-label` control button text.
 * Optional `data-embed` on the toggle lazy-loads an iframe src inside the panel.
 *
 * Only one panel per `.publication-item` may be expanded at a time.
 */

let toggleController: AbortController | undefined;
let cleanupLinkCue: (() => void) | undefined;

export function destroyPublicationInteractions(): void {
  toggleController?.abort();
  toggleController = undefined;
  cleanupLinkCue?.();
  cleanupLinkCue = undefined;
}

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
export function initPublicationPanelToggles(): void {
  toggleController?.abort();
  toggleController = new AbortController();
  const { signal } = toggleController;
  document.querySelectorAll('[data-panel-toggle]').forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const targetId = toggle.getAttribute('data-target');
      if (!targetId) {
        if (import.meta.env?.DEV) {
          console.warn('[initPublicationPanelToggles] missing data-target on toggle element:', toggle);
        }
        return;
      }

      const panel = document.getElementById(targetId);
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
            const otherPanel = document.getElementById(other.getAttribute('data-target') ?? '');
            if (otherPanel) setPanelState(other, otherPanel, false);
          });
      }

      setPanelState(toggle, panel, expand);
    }, { signal });
  });
}

/** Highlights the sticky alphaXiv link when publications are nearby or hovered. */
export function initPublicationLinkCue(): void {
  cleanupLinkCue?.();
  cleanupLinkCue = undefined;
  const publications = document.querySelector<HTMLElement>('.publication-section');
  const links = document.querySelector<HTMLElement>('.links-section');
  if (!publications || !links) return;

  const controller = new AbortController();
  const { signal } = controller;
  let mousePosition: { x: number; y: number } | null = null;
  const update = (): void => {
    const bounds = publications.getBoundingClientRect();
    const mouseInside = mousePosition !== null
      && mousePosition.x >= bounds.left && mousePosition.x < bounds.right
      && mousePosition.y >= bounds.top && mousePosition.y < bounds.bottom;
    const distance = bounds.top - links.getBoundingClientRect().bottom;
    const threshold = 1.5 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const aboveLinks = links.getBoundingClientRect().top - bounds.bottom;
    links.toggleAttribute('data-publication-cue', aboveLinks <= threshold && (mouseInside || distance <= threshold));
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
  cleanupLinkCue = () => {
    controller.abort();
    cancelAnimationFrame(frame);
    links.removeAttribute('data-publication-cue');
  };
  update();
}


