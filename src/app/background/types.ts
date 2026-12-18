export interface StarfieldEffectConfig {
  enabled: boolean;
  /** CSS pixels squared per star. */
  starDensity: number;
  starSize: [number, number];
  /** One independently sampled twinkle cycle per star, in milliseconds. */
  lifetimeMs: [number, number];
  /** Fraction of the cycle spent fading out; the remainder fades in. */
  fadeRatio: number;
}

export interface StarTrailEffectConfig {
  enabled: boolean;
  durationMs: number;
  angleDeg: number;
}

export interface MeteorEffectConfig {
  enabled: boolean;
  /** Meteor probability samples per visible elapsed second, in Hz. */
  sampleFreqHz: number;
  prob: number;
  /** Continuous spectral-flux response; no threshold or cooldown. */
  music: {
    prob: number;
    fftSize: number;
    frequencyHz: [number, number];
    averageMs: number;
    releaseMs: number;
  };
  /** Viewport-normalized radiant; coordinates outside [0, 1] are allowed. */
  radiant: { x: number; y: number };
  /** Fraction of generated meteors moving away from the radiant. */
  showerRatio: number;
  /** Travel ratio sampled per meteor against the shorter viewport dimension at creation. */
  distanceRatio: [number, number];
  /** CSS pixels per visible elapsed second, sampled once per meteor. */
  speed: [number, number];
  /** Brightness envelope and lifetime in visible elapsed milliseconds. */
  decayMs: [number, number];
}

export interface BackgroundEffectsConfig {
  starfield: StarfieldEffectConfig;
  startrail: StarTrailEffectConfig;
  meteor: MeteorEffectConfig;
}
