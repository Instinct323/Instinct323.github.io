// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRecordControl, readBassIntensity } from '~/app/music/record-control';
import type { MeteorEffectConfig } from '~/app/background/types';

const music: MeteorEffectConfig['music'] = {
  prob: 0.5, fftSize: 2048, frequencyHz: [40, 200], averageMs: 1000, releaseMs: 200,
};

function mockAudioAnalysis() {
  const spectrum = new Uint8Array(1024);
  const analyser = {
    fftSize: 0,
    frequencyBinCount: spectrum.length,
    smoothingTimeConstant: 1,
    getByteFrequencyData: vi.fn((bins: Uint8Array) => bins.set(spectrum)),
    disconnect: vi.fn(),
  };
  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const context = {
    state: 'running',
    sampleRate: 48000,
    destination: {},
    createAnalyser: vi.fn(() => analyser),
    createMediaElementSource: vi.fn(() => source),
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const AudioContext = vi.fn(function () { return context; });
  vi.stubGlobal('AudioContext', AudioContext);
  return { AudioContext, context, source, analyser, spectrum };
}

describe('record progress and native button control', () => {
  let audio: HTMLAudioElement;
  let button: HTMLButtonElement;
  let status: HTMLElement;
  let key: string;
  let listeners: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.stubGlobal('AudioContext', undefined);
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
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    for (const [event, listener] of listeners.mock.calls) {
      if (event === 'pagehide' || event === 'load') {
        window.removeEventListener(event, listener as EventListener);
      }
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  it.each(['not-a-time', 'Infinity', '-1'])('ignores invalid stored progress %s', (storedTime) => {
    sessionStorage.setItem(key, storedTime);
    initRecordControl();

    expect(audio.currentTime).toBe(0);
    expect(audio.preload).toBe('none');
    expect(sessionStorage.getItem(key)).toBe(storedTime);
  });

  it.each(['120', '121'])('clears stored progress at or beyond duration: %s', (storedTime) => {
    sessionStorage.setItem(key, storedTime);
    initRecordControl();

    expect(audio.currentTime).toBe(0);
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it.each(['recordSrc', 'recordType'])('does not mount audio when %s is missing', (attribute) => {
    delete document.querySelector<HTMLElement>('[data-record-control]')!.dataset[attribute];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    initRecordControl();

    expect(document.querySelector('audio')).toBeNull();
    expect(audio.canPlayType).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith('Record control markup is incomplete.');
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

  it('creates analysis only on a play click and reuses its graph across pauses and outlet changes', () => {
    const { AudioContext, context, source, analyser } = mockAudioAnalysis();
    context.state = 'suspended';
    initRecordControl();
    expect(readBassIntensity(music)).toBeNull();
    expect(AudioContext).not.toHaveBeenCalled();
    button.click();
    expect(AudioContext).toHaveBeenCalledOnce();
    expect(context.createMediaElementSource).toHaveBeenCalledExactlyOnceWith(audio);
    expect(source.connect.mock.calls).toEqual([[context.destination], [analyser]]);
    expect(context.resume).toHaveBeenCalledOnce();
    expect(audio.play).toHaveBeenCalledOnce();
    Object.assign(audio, { paused: false });
    button.click();
    initRecordControl();
    button.click();
    expect(AudioContext).toHaveBeenCalledOnce();
    expect(context.createMediaElementSource).toHaveBeenCalledOnce();
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it('establishes a bass baseline on playback and resume without emitting an attack', () => {
    const { spectrum } = mockAudioAnalysis();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    initRecordControl();
    button.click();
    Object.assign(audio, { paused: false });
    spectrum.fill(180, 2, 9);
    expect(readBassIntensity(music)).toBe(0);
    clock.mockReturnValue(20);
    expect(readBassIntensity(music)).toBe(0);
    audio.pause();
    Object.assign(audio, { paused: false });
    spectrum.fill(240, 2, 9);
    clock.mockReturnValue(40);
    expect(readBassIntensity(music)).toBe(0);
    clock.mockReturnValue(60);
    expect(readBassIntensity(music)).toBe(0);
  });

  it('normalizes early bass changes without a zero-initialized average bias', () => {
    const { spectrum } = mockAudioAnalysis();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    initRecordControl();
    button.click();
    Object.assign(audio, { paused: false });
    expect(readBassIntensity(music)).toBe(0);
    for (let sample = 1; sample <= 5; sample += 1) {
      clock.mockReturnValue(sample * 20);
      spectrum.fill(sample * 20, 2, 9);
      expect(readBassIntensity(music)).toBeCloseTo(0.5);
    }
  });

  it('responds to rising bass, decays on sustained notes and ignores treble', () => {
    const { spectrum, analyser } = mockAudioAnalysis();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    initRecordControl();
    button.click();
    Object.assign(audio, { paused: false });
    spectrum.fill(255, 100);
    expect(readBassIntensity(music)).toBe(0);
    spectrum.fill(255, 2, 9); // 46.875–187.5 Hz at 48 kHz / 2048.
    expect(readBassIntensity(music)).toBe(0.5);
    expect(analyser.smoothingTimeConstant).toBe(0);
    clock.mockReturnValue(200);
    expect(readBassIntensity(music)).toBeCloseTo(0.5 * Math.exp(-1));
    spectrum.fill(0);
    clock.mockReturnValue(400);
    expect(readBassIntensity(music)).toBeCloseTo(0.5 * Math.exp(-2));
    clock.mockReturnValue(500);
    spectrum.fill(128, 2, 9);
    expect(readBassIntensity(music)).toBeCloseTo(1 / (1 + (1 - Math.exp(-0.1)) / (1 - Math.exp(-0.5))));
    audio.pause();
    expect(readBassIntensity(music)).toBeNull();
    Object.assign(audio, { paused: false });
    spectrum.fill(0);
    expect(readBassIntensity(music)).toBe(0);
  });

  it('uses the configured FFT, frequency band, averaging and release times', () => {
    const { spectrum, analyser } = mockAudioAnalysis();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const settings: typeof music = { prob: 1, fftSize: 1024, frequencyHz: [220, 240], averageMs: 500, releaseMs: 100 };
    initRecordControl();
    button.click();
    Object.assign(audio, { paused: false });
    spectrum[4] = 255;
    expect(readBassIntensity(settings)).toBe(0);
    expect(analyser.fftSize).toBe(1024);
    clock.mockReturnValue(500);
    spectrum[5] = 255;
    const attack = 0.5;
    expect(readBassIntensity(settings)).toBeCloseTo(attack);
    clock.mockReturnValue(600);
    spectrum[5] = 0;
    expect(readBassIntensity(settings)).toBeCloseTo(attack * Math.exp(-1));
    clock.mockReturnValue(700);
    spectrum[5] = 255;
    const average = ((1 - Math.exp(-1)) * Math.exp(-0.4) + 1 - Math.exp(-0.2)) / (1 - Math.exp(-1.4));
    expect(readBassIntensity(settings)).toBeCloseTo(1 / (1 + average));
  });

  it('returns null while unavailable, ended or detached without sampling', () => {
    const { context, analyser, spectrum } = mockAudioAnalysis();
    initRecordControl();
    button.click();
    spectrum.fill(255);
    expect(readBassIntensity(music)).toBeNull();
    Object.assign(audio, { paused: false });
    context.state = 'suspended';
    expect(readBassIntensity(music)).toBeNull();
    context.state = 'running';
    Object.assign(audio, { ended: true });
    expect(readBassIntensity(music)).toBeNull();
    Object.assign(audio, { ended: false });
    audio.remove();
    expect(readBassIntensity(music)).toBeNull();
    expect(analyser.getByteFrequencyData).not.toHaveBeenCalled();
  });

  it('keeps playback working when Web Audio is absent', () => {
    initRecordControl();
    button.click();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(readBassIntensity(music)).toBeNull();
    expect(status.textContent).toBe('Music paused');
  });

  it('keeps playback working when context construction throws', () => {
    const { AudioContext } = mockAudioAnalysis();
    AudioContext.mockImplementation(() => { throw new Error('unavailable'); });
    initRecordControl();
    button.click();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(readBassIntensity(music)).toBeNull();
  });

  it('retains the direct playback route when the optional analyser connection fails', () => {
    const { context, source } = mockAudioAnalysis();
    source.connect.mockImplementationOnce(() => {}).mockImplementationOnce(() => {
      throw new Error('analysis unavailable');
    });
    initRecordControl();
    button.click();
    expect(source.connect).toHaveBeenNthCalledWith(1, context.destination);
    expect(context.close).not.toHaveBeenCalled();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(readBassIntensity(music)).toBeNull();
  });

  it('closes a failed setup and still attempts native playback', () => {
    const { context } = mockAudioAnalysis();
    context.createMediaElementSource.mockImplementation(() => { throw new Error('unavailable'); });
    initRecordControl();
    button.click();
    expect(context.close).toHaveBeenCalledOnce();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(readBassIntensity(music)).toBeNull();
    button.click();
    expect(context.createMediaElementSource).toHaveBeenCalledOnce();
  });

  it('does not interrupt playback when resume rejects', async () => {
    const { context } = mockAudioAnalysis();
    context.state = 'suspended';
    context.resume.mockRejectedValue(new Error('blocked'));
    initRecordControl();
    button.click();
    await Promise.resolve();
    expect(audio.play).toHaveBeenCalledOnce();
    expect(readBassIntensity(music)).toBeNull();
  });

  it('preserves the graph in bfcache and disconnects it on final pagehide while saving progress', () => {
    const { context, source, analyser, spectrum } = mockAudioAnalysis();
    initRecordControl();
    button.click();
    Object.assign(audio, { paused: false });
    audio.currentTime = 24;
    spectrum.fill(255);
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    expect(context.close).not.toHaveBeenCalled();
    expect(readBassIntensity(music)).toBe(0);
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    expect(sessionStorage.getItem(key)).toBe('24');
    expect(source.disconnect).toHaveBeenCalledOnce();
    expect(analyser.disconnect).toHaveBeenCalledOnce();
    expect(context.close).toHaveBeenCalledOnce();
    expect(readBassIntensity(music)).toBeNull();
  });
});
