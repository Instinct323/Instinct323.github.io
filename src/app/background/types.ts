export interface StarfieldEffectConfig {
  enabled: boolean;
  /** CSS pixels squared per star. */
  starDensity: number;
  starSize: { min: number; max: number };
  /** One independently sampled twinkle cycle per star, in milliseconds. */
  lifetimeMs: { min: number; max: number };
  /** Fraction of the cycle spent fading out; the remainder fades in. */
  fadeRatio: number;
}

export interface MeteorEffectConfig {
  enabled: boolean;
  sampleIntervalMs: number;
  prob: number;
  /** Continuous spectral-flux response; no threshold or cooldown. */
  music: {
    prob: number;
    fftSize: number;
    frequencyHz: { min: number; max: number };
    averageMs: number;
    releaseMs: number;
  };
  /** Viewport-normalized radiant; coordinates outside [0, 1] are allowed. */
  radiant: { x: number; y: number };
  /** Fraction of generated meteors moving away from the radiant. */
  showerRatio: number;
  /** Maximum head travel in CSS pixels; the endpoint is fixed at creation. */
  maxDistance: number;
  /** CSS pixels per visible elapsed second, sampled once per meteor. */
  speed: { min: number; max: number };
  /** Brightness envelope and lifetime in visible elapsed milliseconds. */
  decayMs: { min: number; max: number };
}

export interface BackgroundEffectsConfig {
  starfield: StarfieldEffectConfig;
  meteor: MeteorEffectConfig;
}
