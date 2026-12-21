// Synthesized Detective Conan inspired sound effects using the Web Audio API.
// Zero external audio assets required — crisp, low-latency, and safe across browsers.

let sharedAudioCtx: AudioContext | null = null;
let sfxEnabled = true;

try {
  const saved = localStorage.getItem("conan_sfx_enabled");
  if (saved === "false") sfxEnabled = false;
} catch {
  /* ignore storage errors */
}

export function isConanSfxEnabled(): boolean {
  return sfxEnabled;
}

export function setConanSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
  try {
    localStorage.setItem("conan_sfx_enabled", String(enabled));
  } catch {
    /* ignore storage errors */
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  options: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    startOffset?: number;
    attack?: number;
    duration: number;
    gain: number;
    filterFreq?: number;
  }
) {
  const now = ctx.currentTime + (options.startOffset ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.freq, now);
  if (options.endFreq && options.endFreq !== options.freq) {
    osc.frequency.exponentialRampToValueAtTime(options.endFreq, now + options.duration);
  }

  const attack = options.attack ?? 0.008;
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(options.gain, now + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);

  if (options.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(options.filterFreq, now);
    osc.connect(filter);
    filter.connect(amp);
  } else {
    osc.connect(amp);
  }

  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + options.duration + 0.02);
}

/**
 * Iconic Detective Conan clue/lightbulb chime ("Hirameki" crystalline ping).
 */
export function playConanChime(force = false): void {
  if (!sfxEnabled && !force) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // First crisp bell ping (E6)
  scheduleTone(ctx, {
    freq: 1318.51,
    type: "triangle",
    startOffset: 0,
    attack: 0.005,
    duration: 0.22,
    gain: 0.11,
  });
  scheduleTone(ctx, {
    freq: 2637.02,
    type: "sine",
    startOffset: 0,
    attack: 0.004,
    duration: 0.16,
    gain: 0.04,
  });

  // Ascending fifth sparkle (B6 + shimmer)
  scheduleTone(ctx, {
    freq: 1975.53,
    type: "sine",
    startOffset: 0.075,
    attack: 0.006,
    duration: 0.42,
    gain: 0.13,
  });
  scheduleTone(ctx, {
    freq: 3951.07,
    type: "sine",
    startOffset: 0.075,
    attack: 0.004,
    duration: 0.28,
    gain: 0.035,
  });
}

/**
 * Detective Conan mystery deduction / case-open jazz chord + clue ping.
 */
export function playDeductionChord(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Warm Cm9 noir detective chord stab
  const chordFreqs = [261.63, 311.13, 392.0, 466.16, 587.33];
  chordFreqs.forEach((freq, idx) => {
    scheduleTone(ctx, {
      freq,
      type: idx === 0 ? "triangle" : "sawtooth",
      startOffset: idx * 0.014,
      attack: 0.012,
      duration: 0.42,
      gain: idx === 0 ? 0.075 : 0.032,
      filterFreq: 1650,
    });
  });

  // Top Conan chime glint right after the chord lands
  scheduleTone(ctx, {
    freq: 1567.98,
    type: "sine",
    startOffset: 0.11,
    attack: 0.005,
    duration: 0.34,
    gain: 0.09,
  });
  scheduleTone(ctx, {
    freq: 2093.0,
    type: "sine",
    startOffset: 0.17,
    attack: 0.005,
    duration: 0.46,
    gain: 0.1,
  });
}

/**
 * Crisp transition tone for navigating between tabs & episodes ("Next Conan's Hint" cadence).
 */
export function playTabChime(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Soft wooden/synth door pulse + upward fifth
  scheduleTone(ctx, {
    freq: 392.0,
    type: "triangle",
    startOffset: 0,
    attack: 0.006,
    duration: 0.14,
    gain: 0.085,
    filterFreq: 1900,
  });
  scheduleTone(ctx, {
    freq: 587.33,
    type: "sine",
    startOffset: 0.055,
    attack: 0.006,
    duration: 0.22,
    gain: 0.09,
  });
}

/**
 * Tactile Detective Conan tranquilizer-watch / badge click for general buttons.
 */
export function playButtonClick(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  scheduleTone(ctx, {
    freq: 880,
    endFreq: 1318.51,
    type: "triangle",
    startOffset: 0,
    attack: 0.003,
    duration: 0.055,
    gain: 0.055,
    filterFreq: 2600,
  });
}

/**
 * Subtle two-note bell for copying links or toggling favorites.
 */
export function playSuccessBell(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  scheduleTone(ctx, {
    freq: 783.99,
    type: "sine",
    startOffset: 0,
    attack: 0.005,
    duration: 0.14,
    gain: 0.08,
  });
  scheduleTone(ctx, {
    freq: 1046.5,
    type: "sine",
    startOffset: 0.065,
    attack: 0.005,
    duration: 0.24,
    gain: 0.095,
  });
}

/**
 * Crisp camera shutter click for screenshot capture.
 */
export function playShutterClick(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const bufferSize = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 2400;
    bandpass.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.value = 0.16;

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  } catch {
    /* ignore noise buffer errors */
  }

  scheduleTone(ctx, {
    freq: 1650,
    endFreq: 900,
    type: "triangle",
    startOffset: 0.025,
    attack: 0.002,
    duration: 0.05,
    gain: 0.07,
  });
}

/**
 * Low mystery buzzer tone for an incorrect trivia deduction.
 */
export function playWrongTone(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  scheduleTone(ctx, {
    freq: 220,
    endFreq: 165,
    type: "triangle",
    startOffset: 0,
    attack: 0.008,
    duration: 0.22,
    gain: 0.1,
    filterFreq: 900,
  });
  scheduleTone(ctx, {
    freq: 175,
    endFreq: 130,
    type: "sawtooth",
    startOffset: 0.09,
    attack: 0.008,
    duration: 0.24,
    gain: 0.045,
    filterFreq: 750,
  });
}

/**
 * Punchy kick thump + pressurized whoosh for Agasa's Power-Kick Shoes & Soccer Ball.
 */
export function playSoccerKick(powerRatio = 0.8): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const boost = Math.max(0.4, Math.min(1, powerRatio));
  scheduleTone(ctx, {
    freq: 165 * (0.9 + boost * 0.25),
    endFreq: 48,
    type: "triangle",
    startOffset: 0,
    attack: 0.003,
    duration: 0.16,
    gain: 0.18 * boost,
    filterFreq: 700,
  });
  scheduleTone(ctx, {
    freq: 420,
    endFreq: 1180,
    type: "sine",
    startOffset: 0.02,
    attack: 0.006,
    duration: 0.14,
    gain: 0.06 * boost,
  });
}

/**
 * Crisp glass-latch snap + pneumatic dart hiss for the Stun-Gun Wristwatch.
 */
export function playTranquilizerDart(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  scheduleTone(ctx, {
    freq: 1850,
    endFreq: 720,
    type: "triangle",
    startOffset: 0,
    attack: 0.002,
    duration: 0.055,
    gain: 0.09,
  });

  try {
    const bufferSize = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 2600;

    const gain = ctx.createGain();
    gain.gain.value = 0.11;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(ctx.currentTime + 0.018);
  } catch {
    /* ignore audio noise errors */
  }
}

/**
 * Harmonic frequency lock chime for Agasa's Voice-Changing Bowtie.
 */
export function playBowtieLock(): void {
  if (!sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  scheduleTone(ctx, {
    freq: 523.25,
    type: "sine",
    startOffset: 0,
    attack: 0.005,
    duration: 0.12,
    gain: 0.085,
  });
  scheduleTone(ctx, {
    freq: 659.25,
    type: "sine",
    startOffset: 0.06,
    attack: 0.005,
    duration: 0.14,
    gain: 0.09,
  });
  scheduleTone(ctx, {
    freq: 1046.5,
    type: "triangle",
    startOffset: 0.12,
    attack: 0.006,
    duration: 0.28,
    gain: 0.11,
  });
}


