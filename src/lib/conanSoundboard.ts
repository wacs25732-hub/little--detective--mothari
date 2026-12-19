// Dedicated Web Audio API synthesizer for the Detective Conan Soundboard.
// Uses its own AudioContext + master GainNode so explicit soundboard taps always
// play reliably with real-time volume control, independent of subtle UI SFX.

export type SoundCueId =
  | "hirameki"
  | "noir_chord"
  | "case_reveal"
  | "bowtie_voice"
  | "tranq_dart"
  | "shutter_flash"
  | "safe_unlock"
  | "next_hint"
  | "culprit_expose"
  | "wrong_buzz";

export type BgmThemeId =
  | "noir_main"
  | "moonlight_waltz"
  | "black_org"
  | "cafe_poirot"
  | "high_speed"
  | "case_closed";

export interface SoundCueItem {
  id: SoundCueId;
  keyLabel: string;
  labelEn: string;
  labelAr: string;
  noteEn: string;
  noteAr: string;
  accent: string;
  glow: string;
  durationMs: number;
}

export interface BgmThemeItem {
  id: BgmThemeId;
  titleEn: string;
  titleAr: string;
  moodEn: string;
  moodAr: string;
  bpm: number;
  musicalKey: string;
  accent: string;
  barColor: string;
}

export const SOUNDBOARD_CUES: SoundCueItem[] = [
  {
    id: "hirameki",
    keyLabel: "1",
    labelEn: "Clue Lightbulb",
    labelAr: "إشارة الدليل",
    noteEn: "Crisp chime arpeggio",
    noteAr: "رنين اكتشاف الدليل",
    accent: "from-amber-400/25 via-amber-500/10 to-slate-900/80 border-amber-400/40 text-amber-200",
    glow: "rgba(251, 191, 36, 0.35)",
    durationMs: 700,
  },
  {
    id: "noir_chord",
    keyLabel: "2",
    labelEn: "Deduction Cm9",
    labelAr: "وتر الاستنتاج",
    noteEn: "Jazz-noir brass chord",
    noteAr: "وتر جاز غامض Cm9",
    accent: "from-indigo-400/25 via-indigo-500/10 to-slate-900/80 border-indigo-400/40 text-indigo-200",
    glow: "rgba(129, 140, 248, 0.35)",
    durationMs: 1100,
  },
  {
    id: "case_reveal",
    keyLabel: "3",
    labelEn: "Case Reveal",
    labelAr: "كشف القضية",
    noteEn: "Dramatic stab & sub drop",
    noteAr: "ضربة درامية عميقة",
    accent: "from-rose-500/25 via-rose-600/10 to-slate-900/80 border-rose-400/40 text-rose-200",
    glow: "rgba(244, 63, 94, 0.38)",
    durationMs: 1200,
  },
  {
    id: "bowtie_voice",
    keyLabel: "4",
    labelEn: "Voice Bowtie",
    labelAr: "ربطة تغيير الصوت",
    noteEn: "Harmonic dial sweep",
    noteAr: "توليف التردد الصوتي",
    accent: "from-red-500/25 via-red-600/10 to-slate-900/80 border-red-400/40 text-red-200",
    glow: "rgba(239, 68, 68, 0.35)",
    durationMs: 650,
  },
  {
    id: "tranq_dart",
    keyLabel: "5",
    labelEn: "Stun Watch Dart",
    labelAr: "إبرة التخدير",
    noteEn: "Fast zip & metallic ping",
    noteAr: "إطلاق سريع ورنة ساعة",
    accent: "from-cyan-400/25 via-cyan-500/10 to-slate-900/80 border-cyan-400/40 text-cyan-200",
    glow: "rgba(34, 211, 238, 0.35)",
    durationMs: 520,
  },
  {
    id: "shutter_flash",
    keyLabel: "6",
    labelEn: "Evidence Shutter",
    labelAr: "كاميرا الأدلة",
    noteEn: "Crisp analog snap",
    noteAr: "لقطة تصوير سريعة",
    accent: "from-slate-300/25 via-slate-400/10 to-slate-900/80 border-slate-300/40 text-slate-100",
    glow: "rgba(203, 213, 225, 0.32)",
    durationMs: 360,
  },
  {
    id: "safe_unlock",
    keyLabel: "7",
    labelEn: "Lock Picked",
    labelAr: "فتح الخزنة",
    noteEn: "Mechanical tumbler click",
    noteAr: "نقر القفل الميكانيكي",
    accent: "from-emerald-400/25 via-emerald-500/10 to-slate-900/80 border-emerald-400/40 text-emerald-200",
    glow: "rgba(52, 211, 153, 0.34)",
    durationMs: 680,
  },
  {
    id: "next_hint",
    keyLabel: "8",
    labelEn: "Next Hint",
    labelAr: "تلميح الحلقة",
    noteEn: "Bright closing cadence",
    noteAr: "نغمة التلميح الختامي",
    accent: "from-sky-400/25 via-sky-500/10 to-slate-900/80 border-sky-400/40 text-sky-200",
    glow: "rgba(56, 189, 248, 0.35)",
    durationMs: 760,
  },
  {
    id: "culprit_expose",
    keyLabel: "9",
    labelEn: "Culprit Exposed",
    labelAr: "المجرم هو أنت!",
    noteEn: "Orchestral shock impact",
    noteAr: "ذروة كشف المجرم",
    accent: "from-orange-500/25 via-amber-600/10 to-slate-900/80 border-orange-400/40 text-orange-200",
    glow: "rgba(249, 115, 22, 0.38)",
    durationMs: 1300,
  },
  {
    id: "wrong_buzz",
    keyLabel: "0",
    labelEn: "False Alibi",
    labelAr: "استنتاج خاطئ",
    noteEn: "Muted low buzzer",
    noteAr: "تنبيه الخطأ المنخفض",
    accent: "from-fuchsia-500/20 via-purple-600/10 to-slate-900/80 border-fuchsia-400/35 text-fuchsia-200",
    glow: "rgba(217, 70, 239, 0.3)",
    durationMs: 480,
  },
];

export const BGM_THEMES: BgmThemeItem[] = [
  {
    id: "noir_main",
    titleEn: "Main Detective Groove",
    titleAr: "إيقاع المحقق الرئيسي",
    moodEn: "Jazz-Rock Pursuit",
    moodAr: "جاز روك تشويقي",
    bpm: 118,
    musicalKey: "Cm",
    accent: "border-indigo-400/45 bg-indigo-500/10",
    barColor: "bg-indigo-400",
  },
  {
    id: "moonlight_waltz",
    titleEn: "Moonlight Sonata Waltz",
    titleAr: "فالس ضوء القمر",
    moodEn: "Noir Piano Mystery",
    moodAr: "بيانو غامض وهادئ",
    bpm: 96,
    musicalKey: "C#m",
    accent: "border-sky-400/45 bg-sky-500/10",
    barColor: "bg-sky-400",
  },
  {
    id: "black_org",
    titleEn: "Black Organization Shadow",
    titleAr: "ظل المنظمة السوداء",
    moodEn: "Deep Suspense Drone",
    moodAr: "توتر سينمائي عميق",
    bpm: 84,
    musicalKey: "Dm",
    accent: "border-rose-500/45 bg-rose-500/10",
    barColor: "bg-rose-400",
  },
  {
    id: "cafe_poirot",
    titleEn: "Poirot Twilight Cafe",
    titleAr: "مقهى بوارو المسائي",
    moodEn: "Warm Rhodes Lounge",
    moodAr: "جاز مسائي دافئ",
    bpm: 88,
    musicalKey: "Fmaj7",
    accent: "border-amber-400/45 bg-amber-500/10",
    barColor: "bg-amber-400",
  },
  {
    id: "high_speed",
    titleEn: "Skateboard High-Speed Chase",
    titleAr: "مطاردة لوح التزلج",
    moodEn: "Driving Synth Action",
    moodAr: "أكشن وإيقاع سريع",
    bpm: 136,
    musicalKey: "Em",
    accent: "border-cyan-400/45 bg-cyan-500/10",
    barColor: "bg-cyan-400",
  },
  {
    id: "case_closed",
    titleEn: "Case Closed Sunset",
    titleAr: "غروب ما بعد القضية",
    moodEn: "Warm Resolution Theme",
    moodAr: "نغمة النهاية الدافئة",
    bpm: 92,
    musicalKey: "Cmaj7",
    accent: "border-emerald-400/45 bg-emerald-500/10",
    barColor: "bg-emerald-400",
  },
];

let boardCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let currentVolume = 0.72;
let activeBgmId: BgmThemeId | null = null;
let activeBgmTimer: number | null = null;
let activeBgmBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function ensureContext(): { ctx: AudioContext; master: GainNode } | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) return null;

  if (!boardCtx) {
    boardCtx = new AudioCtor();
    masterGain = boardCtx.createGain();
    masterGain.gain.setValueAtTime(currentVolume, boardCtx.currentTime);
    masterGain.connect(boardCtx.destination);
  }
  if (boardCtx.state === "suspended") {
    boardCtx.resume().catch(() => {});
  }
  if (!masterGain) {
    masterGain = boardCtx.createGain();
    masterGain.gain.setValueAtTime(currentVolume, boardCtx.currentTime);
    masterGain.connect(boardCtx.destination);
  }
  return { ctx: boardCtx, master: masterGain };
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

export function getSoundboardVolume(): number {
  return currentVolume;
}

export function setSoundboardVolume(vol: number): void {
  const clamped = Math.max(0, Math.min(1, vol));
  currentVolume = clamped;
  if (boardCtx && masterGain) {
    masterGain.gain.setTargetAtTime(clamped, boardCtx.currentTime, 0.02);
  }
}

export function getActiveBgmTheme(): BgmThemeId | null {
  return activeBgmId;
}

function playTone(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    freq: number;
    endFreq?: number;
    start: number;
    duration: number;
    type?: OscillatorType;
    gain: number;
    attack?: number;
    filterFreq?: number;
    filterType?: BiquadFilterType;
    filterQ?: number;
    detune?: number;
  }
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = opts.type ?? "triangle";
  osc.frequency.setValueAtTime(opts.freq, opts.start);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.endFreq),
      opts.start + opts.duration
    );
  }
  if (opts.detune) {
    osc.detune.setValueAtTime(opts.detune, opts.start);
  }

  const attack = Math.min(opts.attack ?? 0.015, opts.duration * 0.4);
  env.gain.setValueAtTime(0.0001, opts.start);
  env.gain.linearRampToValueAtTime(opts.gain, opts.start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  if (opts.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? "lowpass";
    filter.frequency.setValueAtTime(opts.filterFreq, opts.start);
    if (opts.filterQ) filter.Q.setValueAtTime(opts.filterQ, opts.start);
    osc.connect(filter);
    filter.connect(env);
  } else {
    osc.connect(env);
  }

  env.connect(dest);
  osc.start(opts.start);
  osc.stop(opts.start + opts.duration + 0.03);
}

function playNoise(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    start: number;
    duration: number;
    gain: number;
    filterFreq?: number;
    filterType?: BiquadFilterType;
    filterQ?: number;
  }
) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? "highpass";
  filter.frequency.setValueAtTime(opts.filterFreq ?? 1800, opts.start);
  if (opts.filterQ) filter.Q.setValueAtTime(opts.filterQ, opts.start);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, opts.start);
  env.gain.linearRampToValueAtTime(opts.gain, opts.start + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);
  src.start(opts.start);
  src.stop(opts.start + opts.duration + 0.02);
}

export function playSoundboardCue(id: SoundCueId): void {
  const engine = ensureContext();
  if (!engine) return;
  const { ctx, master } = engine;
  const now = ctx.currentTime + 0.01;

  switch (id) {
    case "hirameki": {
      // Iconic bright epiphany ping + glistening harmonic fifths
      const notes = [1046.5, 1318.5, 1567.98, 2093.0];
      notes.forEach((f, idx) => {
        playTone(ctx, master, {
          freq: f,
          start: now + idx * 0.055,
          duration: 0.48,
          type: "sine",
          gain: 0.22 / (idx * 0.25 + 1),
          attack: 0.008,
        });
      });
      playTone(ctx, master, {
        freq: 3135.96,
        start: now + 0.16,
        duration: 0.42,
        type: "triangle",
        gain: 0.06,
      });
      break;
    }

    case "noir_chord": {
      // Rich Detective Conan jazz-noir Cm9 chord (C3, G3, Bb3, D4, Eb4, G4)
      const voices = [130.81, 196.0, 233.08, 293.66, 311.13, 392.0];
      voices.forEach((f, i) => {
        playTone(ctx, master, {
          freq: f,
          start: now + i * 0.022,
          duration: 1.05,
          type: i < 2 ? "sawtooth" : "triangle",
          gain: i === 0 ? 0.14 : 0.11,
          attack: 0.03,
          filterFreq: 1450,
          filterQ: 1.2,
          detune: (i % 2 === 0 ? -1 : 1) * 4,
        });
      });
      break;
    }

    case "case_reveal": {
      // Sub impact + sharp brass minor-second mystery stab
      playTone(ctx, master, {
        freq: 146.83,
        endFreq: 42,
        start: now,
        duration: 0.9,
        type: "sine",
        gain: 0.34,
        attack: 0.006,
      });
      [261.63, 277.18, 392.0, 523.25].forEach((f) => {
        playTone(ctx, master, {
          freq: f,
          start: now + 0.015,
          duration: 0.95,
          type: "sawtooth",
          gain: 0.09,
          attack: 0.02,
          filterFreq: 2100,
          filterQ: 2,
        });
      });
      playNoise(ctx, master, {
        start: now,
        duration: 0.28,
        gain: 0.12,
        filterType: "bandpass",
        filterFreq: 900,
        filterQ: 0.8,
      });
      break;
    }

    case "bowtie_voice": {
      // Analog voice-changer dial sweep
      playTone(ctx, master, {
        freq: 220,
        endFreq: 880,
        start: now,
        duration: 0.18,
        type: "sawtooth",
        gain: 0.13,
        filterFreq: 1800,
        filterQ: 3,
      });
      playTone(ctx, master, {
        freq: 880,
        endFreq: 310,
        start: now + 0.18,
        duration: 0.22,
        type: "triangle",
        gain: 0.16,
        filterFreq: 1500,
      });
      playTone(ctx, master, {
        freq: 622.25,
        start: now + 0.42,
        duration: 0.2,
        type: "sine",
        gain: 0.18,
        attack: 0.008,
      });
      break;
    }

    case "tranq_dart": {
      // Crisp watch spring click + silent zip + target ping
      playNoise(ctx, master, {
        start: now,
        duration: 0.045,
        gain: 0.2,
        filterType: "highpass",
        filterFreq: 2600,
      });
      playTone(ctx, master, {
        freq: 2400,
        endFreq: 380,
        start: now + 0.015,
        duration: 0.16,
        type: "sine",
        gain: 0.18,
        attack: 0.004,
      });
      playTone(ctx, master, {
        freq: 1760,
        start: now + 0.19,
        duration: 0.26,
        type: "sine",
        gain: 0.12,
        attack: 0.006,
      });
      break;
    }

    case "shutter_flash": {
      // Mechanical camera mirror snap + aperture click
      playNoise(ctx, master, {
        start: now,
        duration: 0.04,
        gain: 0.26,
        filterType: "bandpass",
        filterFreq: 2200,
        filterQ: 1.4,
      });
      playNoise(ctx, master, {
        start: now + 0.065,
        duration: 0.032,
        gain: 0.18,
        filterType: "highpass",
        filterFreq: 3100,
      });
      playTone(ctx, master, {
        freq: 3800,
        endFreq: 1900,
        start: now + 0.09,
        duration: 0.18,
        type: "sine",
        gain: 0.03,
      });
      break;
    }

    case "safe_unlock": {
      // Three metallic dial clicks followed by confirmation chord
      [0, 0.11, 0.22].forEach((offset, idx) => {
        playTone(ctx, master, {
          freq: 780 + idx * 140,
          endFreq: 420,
          start: now + offset,
          duration: 0.055,
          type: "square",
          gain: 0.07,
          filterFreq: 2400,
        });
      });
      [523.25, 659.25, 783.99].forEach((f, i) => {
        playTone(ctx, master, {
          freq: f,
          start: now + 0.34 + i * 0.035,
          duration: 0.36,
          type: "triangle",
          gain: 0.14,
          attack: 0.01,
        });
      });
      break;
    }

    case "next_hint": {
      // Classic snappy television mystery cadence
      const melody = [
        { f: 392.0, t: 0, d: 0.12 },
        { f: 493.88, t: 0.11, d: 0.12 },
        { f: 587.33, t: 0.22, d: 0.14 },
        { f: 783.99, t: 0.35, d: 0.38 },
      ];
      melody.forEach((n) => {
        playTone(ctx, master, {
          freq: n.f,
          start: now + n.t,
          duration: n.d,
          type: "triangle",
          gain: 0.18,
          attack: 0.008,
        });
      });
      break;
    }

    case "culprit_expose": {
      // Dramatic brass & timpani accusation hit
      playTone(ctx, master, {
        freq: 110,
        endFreq: 55,
        start: now,
        duration: 1.0,
        type: "triangle",
        gain: 0.34,
        attack: 0.005,
      });
      [130.81, 155.56, 207.65, 261.63, 311.13, 392.0].forEach((f, idx) => {
        playTone(ctx, master, {
          freq: f,
          start: now + 0.01,
          duration: 1.15,
          type: "sawtooth",
          gain: idx < 2 ? 0.11 : 0.085,
          attack: 0.025,
          filterFreq: 2300,
          filterQ: 1.6,
          detune: (idx - 2) * 3,
        });
      });
      playNoise(ctx, master, {
        start: now,
        duration: 0.4,
        gain: 0.14,
        filterType: "highpass",
        filterFreq: 1400,
      });
      break;
    }

    case "wrong_buzz": {
      // Double muted low buzzer
      [0, 0.17].forEach((offset) => {
        playTone(ctx, master, {
          freq: 155,
          endFreq: 138,
          start: now + offset,
          duration: 0.14,
          type: "sawtooth",
          gain: 0.14,
          attack: 0.008,
          filterFreq: 520,
        });
      });
      break;
    }
  }
}

function scheduleBgmStep(
  theme: BgmThemeId,
  step: number,
  ctx: AudioContext,
  bus: GainNode,
  stepSec: number
) {
  const now = ctx.currentTime + 0.02;

  switch (theme) {
    case "noir_main": {
      // Punchy jazz-rock detective bass + brassy lead stabs in C minor (16 steps)
      const bass = [
        130.81, 0, 155.56, 0, 174.61, 185.0, 196.0, 0,
        130.81, 0, 233.08, 0, 196.0, 0, 155.56, 146.83,
      ];
      const lead = [
        523.25, 0, 0, 466.16, 0, 392.0, 0, 466.16,
        523.25, 0, 622.25, 0, 587.33, 523.25, 466.16, 0,
      ];
      const b = bass[step % 16];
      if (b) {
        playTone(ctx, bus, {
          freq: b,
          start: now,
          duration: stepSec * 1.15,
          type: "sawtooth",
          gain: 0.14,
          filterFreq: 680,
          filterQ: 2,
        });
      }
      const l = lead[step % 16];
      if (l) {
        playTone(ctx, bus, {
          freq: l,
          start: now,
          duration: stepSec * 1.3,
          type: "triangle",
          gain: 0.11,
          filterFreq: 2100,
        });
      }
      if (step % 4 === 0) {
        playTone(ctx, bus, {
          freq: 115,
          endFreq: 48,
          start: now,
          duration: 0.16,
          type: "sine",
          gain: 0.2,
          attack: 0.004,
        });
      }
      if (step % 4 === 2) {
        playNoise(ctx, bus, {
          start: now,
          duration: 0.09,
          gain: 0.08,
          filterType: "bandpass",
          filterFreq: 1800,
        });
      } else if (step % 2 === 1) {
        playNoise(ctx, bus, {
          start: now,
          duration: 0.04,
          gain: 0.035,
          filterType: "highpass",
          filterFreq: 5200,
        });
      }
      break;
    }

    case "moonlight_waltz": {
      // Haunting piano arpeggio in C# minor (12-step 3/4 feel)
      const roots = [138.59, 138.59, 138.59, 123.47, 123.47, 123.47, 110.0, 110.0, 110.0, 103.83, 103.83, 103.83];
      const arp = [
        277.18, 329.63, 415.3,
        246.94, 329.63, 392.0,
        220.0, 277.18, 329.63,
        207.65, 261.63, 329.63,
      ];
      const i = step % 12;
      if (i % 3 === 0) {
        playTone(ctx, bus, {
          freq: roots[i],
          start: now,
          duration: stepSec * 2.8,
          type: "sine",
          gain: 0.16,
          attack: 0.025,
        });
      }
      playTone(ctx, bus, {
        freq: arp[i],
        start: now,
        duration: stepSec * 1.65,
        type: "triangle",
        gain: 0.11,
        attack: 0.012,
        filterFreq: 1900,
      });
      if (i === 0 || i === 6) {
        playTone(ctx, bus, {
          freq: arp[i] * 2,
          start: now + stepSec * 0.5,
          duration: stepSec * 2.2,
          type: "sine",
          gain: 0.06,
          attack: 0.04,
        });
      }
      break;
    }

    case "black_org": {
      // Tense low pulsing bass ostinato + minor-second strings in D minor
      const i = step % 16;
      const pulse = [73.42, 73.42, 77.78, 73.42, 73.42, 0, 82.41, 77.78];
      const f = pulse[i % 8];
      if (f) {
        playTone(ctx, bus, {
          freq: f,
          start: now,
          duration: stepSec * 0.95,
          type: "sawtooth",
          gain: 0.15,
          filterFreq: 360 + (i % 4) * 90,
          filterQ: 2.5,
        });
      }
      if (i === 0) {
        [293.66, 311.13].forEach((s) => {
          playTone(ctx, bus, {
            freq: s,
            start: now,
            duration: stepSec * 7.5,
            type: "sawtooth",
            gain: 0.038,
            attack: 0.35,
            filterFreq: 850,
          });
        });
      }
      if (i === 8) {
        [261.63, 277.18].forEach((s) => {
          playTone(ctx, bus, {
            freq: s,
            start: now,
            duration: stepSec * 7.5,
            type: "sawtooth",
            gain: 0.038,
            attack: 0.35,
            filterFreq: 780,
          });
        });
      }
      if (i % 2 === 0) {
        playNoise(ctx, bus, {
          start: now,
          duration: 0.03,
          gain: 0.04,
          filterType: "bandpass",
          filterFreq: 3400,
          filterQ: 3,
        });
      }
      break;
    }

    case "cafe_poirot": {
      // Warm twilight electric piano chords (Fmaj7 - Dm9 - Gm9 - C13)
      const chords = [
        [174.61, 220.0, 261.63, 329.63],
        [146.83, 220.0, 261.63, 329.63],
        [196.0, 233.08, 293.66, 349.23],
        [130.81, 233.08, 293.66, 329.63],
      ];
      const bar = Math.floor((step % 16) / 4);
      const beat = step % 4;
      if (beat === 0) {
        chords[bar].forEach((f, idx) => {
          playTone(ctx, bus, {
            freq: f,
            start: now + idx * 0.025,
            duration: stepSec * 3.8,
            type: "sine",
            gain: 0.075,
            attack: 0.03,
          });
        });
      }
      if (beat === 2) {
        const top = chords[bar][3] * 1.5;
        playTone(ctx, bus, {
          freq: top,
          start: now,
          duration: stepSec * 1.4,
          type: "triangle",
          gain: 0.045,
          attack: 0.02,
          filterFreq: 1600,
        });
      }
      if (beat === 1 || beat === 3) {
        playNoise(ctx, bus, {
          start: now,
          duration: 0.055,
          gain: 0.026,
          filterType: "highpass",
          filterFreq: 4200,
        });
      }
      break;
    }

    case "high_speed": {
      // Driving skateboard chase synth bass & crisp percussion in E minor
      const i = step % 16;
      const bass = [
        82.41, 82.41, 164.81, 82.41, 98.0, 98.0, 196.0, 98.0,
        110.0, 110.0, 220.0, 110.0, 98.0, 92.5, 82.41, 123.47,
      ];
      playTone(ctx, bus, {
        freq: bass[i],
        start: now,
        duration: stepSec * 0.8,
        type: "sawtooth",
        gain: 0.14,
        filterFreq: 980,
        filterQ: 2.2,
      });
      if (i % 4 === 0) {
        playTone(ctx, bus, {
          freq: 135,
          endFreq: 44,
          start: now,
          duration: 0.12,
          type: "sine",
          gain: 0.22,
          attack: 0.003,
        });
      }
      if (i % 4 === 2) {
        playNoise(ctx, bus, {
          start: now,
          duration: 0.075,
          gain: 0.1,
          filterType: "bandpass",
          filterFreq: 2100,
        });
      } else {
        playNoise(ctx, bus, {
          start: now,
          duration: 0.03,
          gain: 0.038,
          filterType: "highpass",
          filterFreq: 6000,
        });
      }
      if (i === 0 || i === 6 || i === 12) {
        playTone(ctx, bus, {
          freq: i === 6 ? 783.99 : 659.25,
          start: now,
          duration: stepSec * 1.1,
          type: "square",
          gain: 0.04,
          filterFreq: 1900,
        });
      }
      break;
    }

    case "case_closed": {
      // Hopeful sunset resolution in Cmaj7 - Am9 - Fmaj7 - G6
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 329.63],
      ];
      const bar = Math.floor((step % 16) / 4);
      const beat = step % 4;
      if (beat === 0) {
        chords[bar].forEach((f, idx) => {
          playTone(ctx, bus, {
            freq: f,
            start: now + idx * 0.04,
            duration: stepSec * 3.9,
            type: "triangle",
            gain: 0.068,
            attack: 0.03,
            filterFreq: 2200,
          });
        });
      }
      const bell = chords[bar][beat % 4] * 2;
      playTone(ctx, bus, {
        freq: bell,
        start: now,
        duration: stepSec * 1.8,
        type: "sine",
        gain: 0.055,
        attack: 0.012,
      });
      break;
    }
  }
}

export function stopBgmTheme(): void {
  if (activeBgmTimer !== null) {
    window.clearInterval(activeBgmTimer);
    activeBgmTimer = null;
  }
  if (activeBgmBus && boardCtx) {
    const oldBus = activeBgmBus;
    const now = boardCtx.currentTime;
    try {
      oldBus.gain.cancelScheduledValues(now);
      oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value), now);
      oldBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      window.setTimeout(() => {
        try {
          oldBus.disconnect();
        } catch {
          // ignore disconnect errors
        }
      }, 220);
    } catch {
      // ignore audio node errors
    }
  }
  activeBgmBus = null;
  activeBgmId = null;
}

export function playBgmTheme(themeId: BgmThemeId): BgmThemeId {
  stopBgmTheme();
  const theme = BGM_THEMES.find((t) => t.id === themeId);
  const engine = ensureContext();
  if (!theme || !engine) {
    return themeId;
  }
  const { ctx, master } = engine;
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.0001, ctx.currentTime);
  bus.gain.linearRampToValueAtTime(0.95, ctx.currentTime + 0.25);
  bus.connect(master);

  activeBgmBus = bus;
  activeBgmId = themeId;

  const isTriplet = themeId === "moonlight_waltz";
  const stepMs = isTriplet
    ? (60_000 / theme.bpm) * 0.5
    : (60_000 / theme.bpm) * 0.5; // 8th-note grid
  const stepSec = stepMs / 1000;

  let step = 0;
  scheduleBgmStep(themeId, step++, ctx, bus, stepSec);
  activeBgmTimer = window.setInterval(() => {
    if (!activeBgmBus || activeBgmId !== themeId) return;
    scheduleBgmStep(themeId, step++, ctx, activeBgmBus, stepSec);
  }, stepMs);

  return themeId;
}

export function stopAllSoundboardAudio(): void {
  stopBgmTheme();
}
