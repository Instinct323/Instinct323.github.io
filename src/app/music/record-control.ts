import type { MeteorEffectConfig } from '../background/types';

const RECORD_CONTROL_SELECTOR = '[data-record-control]';
const RECORD_BUTTON_SELECTOR = '[data-record-button]';
const RECORD_STATUS_SELECTOR = '[data-record-status]';
const PROGRESS_SAVE_INTERVAL_MS = 5000;

interface BassAnalysis {
  audio: HTMLAudioElement;
  context: AudioContext;
  analyser: AnalyserNode;
  spectrum?: BassSpectrum;
}

interface BassSpectrum {
  bins: Uint8Array<ArrayBuffer>;
  previous: Uint8Array<ArrayBuffer>;
  first: number;
  last: number;
  average: number;
  averageWeight: number;
  intensity: number;
  lastRead: number;
}

let bassAnalysis: BassAnalysis | undefined;

/** Null means no active analysis; zero means no low-frequency attack. */
export function readBassIntensity(config: MeteorEffectConfig['music']): number | null {
  const analysis = bassAnalysis;
  if (!analysis) {
    return null;
  }

  const { audio, context, analyser } = analysis;
  if (audio.paused || audio.ended || !audio.isConnected || context.state !== 'running') {
    analysis.spectrum = undefined;
    return null;
  }

  const now = performance.now();
  if (!analysis.spectrum) {
    analyser.fftSize = config.fftSize;
    const binWidth = context.sampleRate / config.fftSize;
    analysis.spectrum = {
      bins: new Uint8Array(analyser.frequencyBinCount),
      previous: new Uint8Array(analyser.frequencyBinCount),
      first: Math.ceil(config.frequencyHz.min / binWidth),
      last: Math.min(analyser.frequencyBinCount - 1, Math.floor(config.frequencyHz.max / binWidth)),
      average: 0, averageWeight: 0, intensity: 0, lastRead: now,
    };
    // The first spectrum is a baseline, not an attack from silence.
    analyser.getByteFrequencyData(analysis.spectrum.previous);
    return 0;
  }

  const state = analysis.spectrum;
  const { bins, previous, first, last } = state;
  analyser.getByteFrequencyData(bins);
  let flux = 0;
  for (let bin = first; bin <= last; bin += 1) {
    flux += Math.max(0, bins[bin] - previous[bin]);
    previous[bin] = bins[bin];
  }

  const elapsed = now - state.lastRead;
  const weight = 1 - Math.exp(-elapsed / config.averageMs);
  state.average += (flux - state.average) * weight;
  state.averageWeight += (1 - state.averageWeight) * weight;
  // Normalize only the observed history; zero-filled history exaggerates early attacks.
  const average = state.averageWeight === 0 ? flux : state.average / state.averageWeight;
  const attack = flux === 0 ? 0 : flux / (flux + average);
  state.intensity = Math.max(attack, state.intensity * Math.exp(-elapsed / config.releaseMs));
  state.lastRead = now;
  return state.intensity;
}

interface RecordControlElements {
  control: HTMLElement;
  audio: HTMLAudioElement;
  source: HTMLSourceElement;
  button: HTMLButtonElement;
  status: HTMLElement;
}

interface RecordControlState {
  isPlaying?: boolean;
  statusText: string;
  ariaLabel?: string;
  disabled?: boolean;
}

function getRecordControlElements(root: ParentNode): RecordControlElements | null {
  const control = root.querySelector<HTMLElement>(RECORD_CONTROL_SELECTOR);
  if (!control || control.dataset.recordInitialized === 'true') {
    return null;
  }

  const button = control.querySelector<HTMLButtonElement>(RECORD_BUTTON_SELECTOR);
  const status = control.querySelector<HTMLElement>(RECORD_STATUS_SELECTOR);
  const { recordSrc, recordType } = control.dataset;
  if (!recordSrc || !recordType || !button || !status) {
    console.warn('Record control markup is incomplete.');
    return null;
  }

  const audio = document.createElement('audio');
  audio.dataset.recordAudio = '';
  audio.dataset.testid = 'record-control-audio';
  audio.preload = 'none';
  audio.setAttribute('aria-label', 'Music track');
  const source = document.createElement('source');
  source.src = recordSrc;
  source.type = recordType;
  audio.append(source);
  control.prepend(audio);

  return { control, audio, source, button, status };
}

function readStoredTime(storageKey: string): number | null {
  try {
    const rawTime = window.sessionStorage.getItem(storageKey);
    if (rawTime === null) {
      return null;
    }

    const parsedTime = Number.parseFloat(rawTime);
    return Number.isFinite(parsedTime) && parsedTime >= 0 ? parsedTime : null;
  } catch (e) {
    console.warn('Record control sessionStorage read failed:', e);
    return null;
  }
}

function writeStoredTime(storageKey: string, time: number): void {
  if (!Number.isFinite(time) || time < 0) {
    return;
  }

  try {
    window.sessionStorage.setItem(storageKey, String(time));
  } catch (e) {
    console.warn('Record control sessionStorage write failed:', e);
  }
}

function clearStoredTime(storageKey: string): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch (e) {
    console.warn('Record control sessionStorage clear failed:', e);
  }
}

function setControlState(
  elements: RecordControlElements,
  {
    isPlaying = false,
    statusText,
    ariaLabel = 'Play music',
    disabled = false,
  }: RecordControlState,
): void {
  const { control, button, status } = elements;
  const isActive = isPlaying && !disabled;

  if (isActive) {
    control.style.setProperty('--record-spin-state', 'running');
    control.style.setProperty('--record-arm-angle', '151deg');
    control.style.setProperty('--record-arm-delay', '0ms');
  } else {
    control.style.removeProperty('--record-spin-state');
    control.style.removeProperty('--record-arm-angle');
    control.style.removeProperty('--record-arm-delay');
  }
  button.disabled = disabled;
  button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  button.setAttribute('aria-label', ariaLabel);
  status.textContent = statusText;
}

function restoreAudioProgress(elements: RecordControlElements, storageKey: string): void {
  const { audio } = elements;
  const storedTime = readStoredTime(storageKey);
  if (storedTime === null) {
    return;
  }

  if (Number.isFinite(audio.duration) && storedTime >= audio.duration) {
    clearStoredTime(storageKey);
    return;
  }

  try {
    audio.currentTime = storedTime;
  } catch (e) {
    console.warn('Record control restore failed:', e);
    setControlState(elements, {
      statusText: 'Music saved position unavailable',
    });
  }
}

export function initRecordControl(root: ParentNode = document): void {
  const elements = getRecordControlElements(root);
  if (!elements) {
    return;
  }
  elements.control.dataset.recordInitialized = 'true';

  const { audio, source, button } = elements;
  const storageKey = `site-record-control-current-time-v1:${source.src}`;
  if (audio.canPlayType(source.type) === '') {
    setControlState(elements, {
      statusText: 'Music unavailable: unsupported format',
      ariaLabel: 'Music unavailable: unsupported format',
      disabled: true,
    });
    return;
  }

  setControlState(elements, {
    statusText: 'Music paused',
  });

  let lastProgressSaveTime = 0;
  let loadFailed = false;
  let playAttempt = 0;
  let analysisAttempted = false;
  let context: AudioContext | undefined;
  let mediaSource: MediaElementAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;

  const prepareAnalysis = () => {
    if (!analysisAttempted) {
      analysisAttempted = true;
      if (typeof window.AudioContext === 'function') {
        try {
          context = new AudioContext();
          analyser = context.createAnalyser();
          analyser.smoothingTimeConstant = 0;
          mediaSource = context.createMediaElementSource(audio);
          // Keep playback independent of the optional analysis branch.
          mediaSource.connect(context.destination);
          mediaSource.connect(analyser);
          bassAnalysis = { audio, context, analyser };
        } catch {
          // Analysis must never prevent the native playback attempt.
          if (context && !mediaSource) {
            void context.close().catch(() => {});
            context = undefined;
          }
        }
      }
    }

    if (context?.state === 'suspended') {
      void context.resume().catch(() => {});
    }
  };

  const saveProgress = () => {
    if (loadFailed || audio.readyState < HTMLMediaElement.HAVE_METADATA) return;
    if (audio.ended) clearStoredTime(storageKey);
    else writeStoredTime(storageKey, audio.currentTime);
  };

  const reportLoadFailure = () => {
    loadFailed = true;
    playAttempt += 1;
    audio.pause();
    setControlState(elements, {
      statusText: 'Music failed to load',
    });
  };

  button.addEventListener('click', () => {
    if (loadFailed) {
      audio.load();
      loadFailed = false;
      setControlState(elements, { statusText: 'Music paused' });
    }

    if (audio.paused) {
      const attempt = ++playAttempt;
      prepareAnalysis();
      void audio.play().catch((e: unknown) => {
        // Reloading aborts the previous, potentially still pending play promise.
        if (attempt !== playAttempt) {
          return;
        }
        console.warn('Record control playback failed:', e);
        setControlState(elements, {
          statusText: 'Music playback blocked. Try again.',
        });
      });
      return;
    }

    audio.pause();
  });

  audio.addEventListener('loadedmetadata', () => restoreAudioProgress(elements, storageKey));
  if (audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
    reportLoadFailure();
  } else if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
    restoreAudioProgress(elements, storageKey);
  }

  audio.addEventListener('playing', () => {
    setControlState(elements, {
      isPlaying: true,
      statusText: 'Music playing',
      ariaLabel: 'Pause music',
    });
  });

  audio.addEventListener('pause', () => {
    if (bassAnalysis?.audio === audio) {
      bassAnalysis.spectrum = undefined;
    }
    if (loadFailed) {
      return;
    }
    saveProgress();
    setControlState(elements, {
      statusText: audio.ended ? 'Music ended' : 'Music paused',
    });
  });

  audio.addEventListener('ended', () => {
    clearStoredTime(storageKey);
    setControlState(elements, {
      statusText: 'Music ended',
      ariaLabel: 'Play music from start',
    });
  });

  audio.addEventListener('timeupdate', () => {
    const now = Date.now();
    if (now - lastProgressSaveTime < PROGRESS_SAVE_INTERVAL_MS) {
      return;
    }

    lastProgressSaveTime = now;
    saveProgress();
  });

  audio.addEventListener('error', reportLoadFailure);
  source.addEventListener('error', reportLoadFailure);

  window.addEventListener('pagehide', (event) => {
    saveProgress();
    if (event.persisted) {
      return;
    }

    if (bassAnalysis?.audio === audio) {
      bassAnalysis = undefined;
    }
    mediaSource?.disconnect();
    analyser?.disconnect();
    if (context) {
      void context.close().catch(() => {});
    }
    mediaSource = undefined;
    analyser = undefined;
    context = undefined;
  });

  const preloadMetadata = () => {
    audio.preload = 'metadata';
  };
  if (document.readyState === 'complete' || (readStoredTime(storageKey) ?? 0) > 0) {
    preloadMetadata();
  } else {
    window.addEventListener('load', preloadMetadata, { once: true });
  }
}
