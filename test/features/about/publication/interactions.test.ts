// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { initPublicationPanelToggles } from '~/features/about/publication/interactions';

afterEach(() => { document.body.innerHTML = ''; });

describe('publication abstract and video panels', () => {
  it('keeps one panel open, lazily sets video src and removes it on closing', () => {
    document.body.innerHTML = `<div class="publication-item">
      <button data-panel-toggle data-target="abstract" data-show-label="Abstract" data-hide-label="Hide Abstract" aria-expanded="false">Abstract</button>
      <button data-panel-toggle data-target="video" data-show-label="Video" data-hide-label="Hide Video" data-embed="https://video.example/embed" aria-expanded="false">Video</button>
      <p id="abstract" hidden>Abstract text</p>
      <div id="video" hidden><iframe title="Video"></iframe></div>
    </div>`;
    const [abstract, video] = document.querySelectorAll<HTMLButtonElement>('button');
    const iframe = document.querySelector('iframe')!;
    const cleanup = initPublicationPanelToggles(document.body);
    cleanup();
    const unmount = initPublicationPanelToggles(document.body);
    abstract.click();
    expect(document.getElementById('abstract')!.hidden).toBe(false);
    expect(abstract.getAttribute('aria-expanded')).toBe('true');
    video.click();
    expect(document.getElementById('abstract')!.hidden).toBe(true);
    expect(abstract.textContent).toBe('Abstract');
    expect(document.getElementById('video')!.hidden).toBe(false);
    expect(iframe.getAttribute('src')).toBe('https://video.example/embed');
    video.click();
    expect(document.getElementById('video')!.hidden).toBe(true);
    expect(iframe.hasAttribute('src')).toBe(false);
    unmount();
    abstract.click();
    expect(document.getElementById('abstract')!.hidden).toBe(true);
  });
});
