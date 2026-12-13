import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRecordControl } from '~/core/runtime/record-control';

describe('record progress and native button control', () => {
  let audio: HTMLAudioElement;
  let button: HTMLButtonElement;
  let status: HTMLElement;
  let key: string;
  let listeners: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = `<div data-record-control>
      <button type="button" data-record-button></button>
      <audio data-record-audio><source src="/music/current.ogg" type='audio/ogg; codecs="vorbis"'></audio>
      <span data-record-status></span>
    </div>`;
    audio = document.querySelector('audio')!;
    button = document.querySelector('button')!;
    status = document.querySelector('[data-record-status]')!;
    key = `site-record-control-current-time-v1:${document.querySelector('source')!.src}`;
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
      if (event === 'pagehide') window.removeEventListener(event, listener as EventListener);
    }
    vi.restoreAllMocks();
    sessionStorage.clear();
    document.body.innerHTML = '';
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
    vi.mocked(audio.play).mockRejectedValue(new Error('blocked'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    initRecordControl();
    initRecordControl();
    button.click();
    await vi.waitFor(() => expect(status.textContent).toBe('Music playback blocked. Try again.'));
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
