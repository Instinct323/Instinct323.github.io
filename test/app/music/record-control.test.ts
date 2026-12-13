// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRecordControl } from '~/app/music/record-control';

describe('record progress and native button control', () => {
  let audio: HTMLAudioElement;
  let button: HTMLButtonElement;
  let status: HTMLElement;
  let key: string;
  let listeners: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = `<div data-record-control
      data-record-src="/music/current.ogg" data-record-type='audio/ogg; codecs="vorbis"'>
      <button type="button" data-record-button></button>
      <span data-record-status></span>
    </div>`;
    audio = document.createElement('audio');
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName, options) =>
      tagName === 'audio' ? audio : createElement(tagName, options));
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    button = document.querySelector('button')!;
    status = document.querySelector('[data-record-status]')!;
    key = `site-record-control-current-time-v1:${new URL('/music/current.ogg', document.baseURI).href}`;
    Object.defineProperties(audio, {
      duration: { value: 120 },
      readyState: { value: HTMLMediaElement.HAVE_METADATA, writable: true },
      networkState: { value: HTMLMediaElement.NETWORK_IDLE, writable: true },
      paused: { value: true, writable: true },
      ended: { value: false, writable: true },
    });
    vi.spyOn(audio, 'canPlayType').mockReturnValue('probably');
    vi.spyOn(audio, 'play').mockResolvedValue();
    vi.spyOn(audio, 'pause').mockImplementation(() => {
      Object.assign(audio, { paused: true });
      audio.dispatchEvent(new Event('pause'));
    });
    vi.spyOn(audio, 'load').mockImplementation(() => {
      Object.assign(audio, {
        paused: true,
        readyState: HTMLMediaElement.HAVE_NOTHING,
        networkState: HTMLMediaElement.NETWORK_LOADING,
      });
      audio.currentTime = 0;
    });
    listeners = vi.spyOn(window, 'addEventListener');
  });

  afterEach(() => {
    for (const [event, listener] of listeners.mock.calls) {
      if (event === 'pagehide' || event === 'load') {
        window.removeEventListener(event, listener as EventListener);
      }
    }
    vi.restoreAllMocks();
    sessionStorage.clear();
    document.body.innerHTML = '';
  });

  it('mounts one runtime audio from root attributes and initializes only once', () => {
    expect(document.querySelector('audio')).toBeNull();
    initRecordControl();
    initRecordControl();
    expect(document.querySelectorAll('audio')).toHaveLength(1);
    expect(document.querySelector('[data-record-audio]')).toBe(audio);
    expect(audio.dataset.testid).toBe('record-control-audio');
    expect(audio.querySelector('source')?.getAttribute('src')).toBe('/music/current.ogg');
    expect(audio.querySelector('source')?.type).toBe('audio/ogg; codecs="vorbis"');
    expect(audio.preload).toBe('none');
    expect(audio.load).not.toHaveBeenCalled();
  });

  it('immediately preloads metadata for saved positive progress and restores it when metadata arrives', () => {
    Object.assign(audio, { readyState: HTMLMediaElement.HAVE_NOTHING });
    sessionStorage.setItem(key, '17.5');
    initRecordControl();
    expect(audio.currentTime).toBe(0);
    expect(audio.preload).toBe('metadata');
    expect(audio.load).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('load'));
    expect(audio.preload).toBe('metadata');
    expect(audio.load).not.toHaveBeenCalled();
    Object.assign(audio, { readyState: HTMLMediaElement.HAVE_METADATA });
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(17.5);
    expect(audio.play).not.toHaveBeenCalled();
  });

  it.each([null, '0'])('defers metadata until window load for saved progress %s', (savedTime) => {
    if (savedTime !== null) {
      sessionStorage.setItem(key, savedTime);
    }
    initRecordControl();
    expect(audio.preload).toBe('none');
    expect(audio.load).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('load'));
    expect(audio.preload).toBe('metadata');
    expect(audio.load).not.toHaveBeenCalled();
  });

  it('enables metadata preload without reloading when initialization follows window load', () => {
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete');
    initRecordControl();
    expect(audio.preload).toBe('metadata');
    expect(audio.load).not.toHaveBeenCalled();
  });

  it('plays immediately before window load without later interrupting playback', () => {
    initRecordControl();
    button.click();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(audio.preload).toBe('none');
    Object.assign(audio, { paused: false });
    audio.dispatchEvent(new Event('playing'));
    window.dispatchEvent(new Event('load'));
    expect(audio.preload).toBe('metadata');
    initRecordControl();
    expect(document.querySelector('audio')).toBe(audio);
    expect(document.querySelectorAll('audio')).toHaveLength(1);
    expect(audio.load).not.toHaveBeenCalled();
    expect(audio.pause).not.toHaveBeenCalled();
    expect(status.textContent).toBe('Music playing');
    button.click();
    expect(audio.pause).toHaveBeenCalledOnce();
  });

  it('retains the same playing audio and progress when only the page outlet changes', () => {
    document.body.insertAdjacentHTML('beforeend', '<div data-page-outlet>First page</div>');
    initRecordControl();
    button.click();
    Object.assign(audio, { paused: false });
    audio.currentTime = 23;
    audio.dispatchEvent(new Event('playing'));
    const nextOutlet = document.createElement('div');
    nextOutlet.dataset.pageOutlet = '';
    nextOutlet.textContent = 'Next page';
    document.querySelector('[data-page-outlet]')!.replaceWith(nextOutlet);
    initRecordControl();

    expect(document.querySelectorAll('audio')).toHaveLength(1);
    expect(document.querySelector('audio')).toBe(audio);
    expect(audio.currentTime).toBe(23);
    expect(audio.paused).toBe(false);
    expect(audio.load).not.toHaveBeenCalled();
    expect(audio.pause).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('restores progress for the current source without autoplay', () => {
    sessionStorage.setItem(key, '17.5');
    initRecordControl();
    expect(audio.currentTime).toBe(17.5);
    expect(audio.play).not.toHaveBeenCalled();
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('saves on pause and pagehide, and clears only its own progress on ending', () => {
    const other = 'site-record-control-current-time-v1:https://example.com/other.ogg';
    sessionStorage.setItem(other, '9');
    initRecordControl();
    audio.currentTime = 22;
    audio.dispatchEvent(new Event('pause'));
    expect(sessionStorage.getItem(key)).toBe('22');
    audio.currentTime = 24;
    window.dispatchEvent(new Event('pagehide'));
    expect(sessionStorage.getItem(key)).toBe('24');
    audio.dispatchEvent(new Event('ended'));
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(sessionStorage.getItem(other)).toBe('9');
  });

  it('keeps button operation idempotent and reports rejected playback', async () => {
    const playback = Promise.reject(new Error('blocked'));
    vi.mocked(audio.play).mockReturnValue(playback);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    initRecordControl();
    initRecordControl();
    button.click();
    await playback.catch(() => {});
    expect(status.textContent).toBe('Music playback blocked. Try again.');
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('reports audio load failure', () => {
    initRecordControl();
    audio.dispatchEvent(new Event('error'));
    expect(status.textContent).toBe('Music failed to load');
  });

  it('marks playback active only when playing, not when play is requested', () => {
    initRecordControl();
    button.click();
    audio.dispatchEvent(new Event('play'));
    expect(status.textContent).toBe('Music paused');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Play music');

    audio.dispatchEvent(new Event('playing'));
    expect(status.textContent).toBe('Music playing');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Pause music');
  });

  it.each(['audio', 'source'])('retries a failed %s without overwriting saved progress', async (target) => {
    let rejectPendingPlay!: (_reason: Error) => void;
    vi.mocked(audio.play).mockImplementationOnce(() => {
      Object.assign(audio, { paused: false });
      audio.dispatchEvent(new Event('play'));
      return new Promise<void>((_, reject) => { rejectPendingPlay = reject; });
    });
    sessionStorage.setItem(key, '17.5');
    initRecordControl();
    button.click();
    audio.currentTime = 0;
    document.querySelector(target)!.dispatchEvent(new Event('error'));
    audio.dispatchEvent(new Event('timeupdate'));
    window.dispatchEvent(new Event('pagehide'));

    expect(status.textContent).toBe('Music failed to load');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Play music');
    expect(sessionStorage.getItem(key)).toBe('17.5');
    expect(audio.pause).toHaveBeenCalledOnce();

    button.click();
    expect(audio.load).toHaveBeenCalledOnce();
    expect(audio.play).toHaveBeenCalledTimes(2);
    rejectPendingPlay(new DOMException('Reload aborted previous playback', 'AbortError'));
    await Promise.resolve();
    expect(status.textContent).toBe('Music paused');
    window.dispatchEvent(new Event('pagehide'));
    expect(sessionStorage.getItem(key)).toBe('17.5');

    Object.assign(audio, { readyState: HTMLMediaElement.HAVE_METADATA });
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(17.5);
    audio.dispatchEvent(new Event('playing'));
    expect(status.textContent).toBe('Music playing');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    audio.currentTime = 23;
    audio.pause();
    expect(sessionStorage.getItem(key)).toBe('23');
    expect(status.textContent).toBe('Music paused');
  });

  it('reports an exhausted source before initialization and reloads on the next click', () => {
    sessionStorage.setItem(key, '17.5');
    Object.assign(audio, {
      networkState: HTMLMediaElement.NETWORK_NO_SOURCE,
      readyState: HTMLMediaElement.HAVE_NOTHING,
    });
    initRecordControl();
    expect(status.textContent).toBe('Music failed to load');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Play music');
    window.dispatchEvent(new Event('pagehide'));
    expect(sessionStorage.getItem(key)).toBe('17.5');

    button.click();
    expect(audio.load).toHaveBeenCalledOnce();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('disables the native button for an unsupported configured format', () => {
    vi.mocked(audio.canPlayType).mockReturnValue('');
    initRecordControl();
    expect(button.disabled).toBe(true);
    expect(status.textContent).toBe('Music unavailable: unsupported format');
  });
});
