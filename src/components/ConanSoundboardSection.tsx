import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Music2,
  Play,
  Square,
  Volume2,
  VolumeX,
  Sparkles,
  Disc3,
  Radio,
  Zap,
  ShieldAlert,
  Camera,
  LockOpen,
  Lightbulb,
  Crosshair,
  Mic,
  AlertOctagon,
  SlidersHorizontal,
} from "lucide-react";
import { Language } from "../lib/i18n";
import {
  BGM_THEMES,
  BgmThemeId,
  SOUNDBOARD_CUES,
  SoundCueId,
  getSoundboardVolume,
  playBgmTheme,
  playSoundboardCue,
  setSoundboardVolume,
  stopAllSoundboardAudio,
  stopBgmTheme,
} from "../lib/conanSoundboard";

interface ConanSoundboardSectionProps {
  language: Language;
  phoneMode: boolean;
}

const CUE_ICON: Record<SoundCueId, React.ComponentType<{ className?: string }>> = {
  hirameki: Lightbulb,
  noir_chord: Music2,
  case_reveal: ShieldAlert,
  bowtie_voice: Mic,
  tranq_dart: Crosshair,
  shutter_flash: Camera,
  safe_unlock: LockOpen,
  next_hint: Sparkles,
  culprit_expose: Zap,
  wrong_buzz: AlertOctagon,
};

function EqBars({ active, colorClass }: { active: boolean; colorClass?: string }) {
  const heights = [0.45, 0.9, 0.6, 0.8];
  const delays = ["0ms", "140ms", "260ms", "90ms"];
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5 shrink-0" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[2.5px] rounded-full transition-opacity ${
            colorClass ?? "bg-amber-300"
          } ${active ? "soundboard-eq-bar opacity-100" : "opacity-35"}`}
          style={{
            height: `${Math.round(h * 14)}px`,
            animationDelay: active ? delays[i] : undefined,
          }}
        />
      ))}
    </span>
  );
}

export default function ConanSoundboardSection({
  language,
  phoneMode,
}: ConanSoundboardSectionProps) {
  const isAr = language === "ar";
  const [volume, setVolume] = useState<number>(() => Math.round(getSoundboardVolume() * 100));
  const [muted, setMuted] = useState(false);
  const [activeTheme, setActiveTheme] = useState<BgmThemeId | null>(null);
  const [activeCue, setActiveCue] = useState<SoundCueId | null>(null);
  const [lastCueLabel, setLastCueLabel] = useState<string | null>(null);
  const [isCuePulseKey, setIsCuePulseKey] = useState(0);
  const cueTimerRef = useRef<number | null>(null);
  const prevVolumeRef = useRef<number>(volume || 72);

  const triggerCue = useCallback(
    (id: SoundCueId) => {
      const cue = SOUNDBOARD_CUES.find((c) => c.id === id);
      if (!cue) return;
      if (muted) {
        setMuted(false);
        const restored = prevVolumeRef.current || 72;
        setVolume(restored);
        setSoundboardVolume(restored / 100);
      }
      playSoundboardCue(id);
      setActiveCue(id);
      setIsCuePulseKey((k) => k + 1);
      setLastCueLabel(isAr ? cue.labelAr : cue.labelEn);
      if (cueTimerRef.current !== null) {
        window.clearTimeout(cueTimerRef.current);
      }
      cueTimerRef.current = window.setTimeout(() => {
        setActiveCue(null);
      }, cue.durationMs);
    },
    [isAr, muted]
  );

  const handleToggleTheme = useCallback(
    (id: BgmThemeId) => {
      if (activeTheme === id) {
        stopBgmTheme();
        setActiveTheme(null);
        return;
      }
      if (muted) {
        setMuted(false);
        const restored = prevVolumeRef.current || 72;
        setVolume(restored);
        setSoundboardVolume(restored / 100);
      }
      playBgmTheme(id);
      setActiveTheme(id);
    },
    [activeTheme, muted]
  );

  const handleStopAll = useCallback(() => {
    stopAllSoundboardAudio();
    setActiveTheme(null);
    setActiveCue(null);
    if (cueTimerRef.current !== null) {
      window.clearTimeout(cueTimerRef.current);
      cueTimerRef.current = null;
    }
  }, []);

  const handleVolumeChange = (nextVal: number) => {
    setVolume(nextVal);
    if (nextVal > 0) {
      prevVolumeRef.current = nextVal;
      setMuted(false);
    } else {
      setMuted(true);
    }
    setSoundboardVolume(nextVal / 100);
  };

  const handleToggleMute = () => {
    if (muted || volume === 0) {
      const restored = prevVolumeRef.current || 72;
      setMuted(false);
      setVolume(restored);
      setSoundboardVolume(restored / 100);
    } else {
      prevVolumeRef.current = volume;
      setMuted(true);
      setSoundboardVolume(0);
    }
  };

  // Safe desktop number-key triggers (1-9, 0) while not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      const matched = SOUNDBOARD_CUES.find((c) => c.keyLabel === e.key);
      if (matched) {
        triggerCue(matched.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerCue]);

  // Always stop looping audio on unmount so nothing plays in the background
  useEffect(() => {
    return () => {
      if (cueTimerRef.current !== null) {
        window.clearTimeout(cueTimerRef.current);
      }
      stopAllSoundboardAudio();
    };
  }, []);

  const currentThemeObj = BGM_THEMES.find((t) => t.id === activeTheme) ?? null;

  return (
    <section
      className="mb-10 space-y-5 fade-up"
      aria-label={isAr ? "لوحة مؤثرات وموسيقى المحقق كونان" : "Detective Conan Soundboard"}
    >
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl glass-surface border border-amber-400/30 p-5 sm:p-6">
        <div className="absolute -start-14 -bottom-16 w-52 h-52 rounded-full bg-indigo-500/18 blur-3xl pointer-events-none" />
        <div className="absolute -end-14 -top-14 w-56 h-56 rounded-full bg-amber-500/16 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-amber-300">
              <Radio className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? "ستوديو الصوت التفاعلي · أوضاع الاستنتاج"
                  : "INTERACTIVE AUDIO STUDIO · WEB SYNTH"}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <Disc3
                className={`w-6 h-6 text-amber-300 shrink-0 ${
                  activeTheme ? "animate-spin" : ""
                }`}
                style={activeTheme ? { animationDuration: "4s" } : undefined}
              />
              <span>
                {isAr
                  ? "لوحة ألحان ومؤثرات المحقق كونان"
                  : "Detective Conan Soundboard"}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isAr
                ? "شغّل الأوتار الاستنتاجية الشهيرة ومؤثرات أدوات أغاسا، أو استمتع بخلفيات موسيقية مستوحاة من أجواء الغموض والمطاردات بدون أي ملفات خارجية."
                : "Trigger iconic deduction chords and gadget cues, or loop synthesized mystery background themes crafted for instant offline playback."}
            </p>
          </div>

          {/* Master Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 rounded-2xl bg-slate-950/65 border border-white/12 px-3.5 py-2.5">
              <button
                type="button"
                data-sfx="none"
                onClick={handleToggleMute}
                aria-label={muted ? (isAr ? "تشغيل الصوت" : "Unmute") : isAr ? "كتم الصوت" : "Mute"}
                className="text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label={isAr ? "مستوى صوت اللوحة" : "Soundboard master volume"}
                className="w-24 sm:w-28 accent-amber-400 cursor-pointer h-1.5"
              />
              <span className="text-[11px] font-mono text-slate-200 w-8 text-end">
                {muted ? "0%" : `${volume}%`}
              </span>
            </div>

            <button
              type="button"
              data-sfx="none"
              onClick={handleStopAll}
              disabled={!activeTheme && !activeCue}
              className="min-h-[42px] px-4 rounded-2xl text-xs font-bold inline-flex items-center gap-2 border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-red-500/15 border-red-400/35 text-red-200 hover:bg-red-500/25"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>{isAr ? "إيقاف الكل" : "Stop All"}</span>
            </button>
          </div>
        </div>

        {/* Live Status Strip */}
        {(currentThemeObj || lastCueLabel) && (
          <div className="relative z-10 mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-2 text-slate-200">
              <EqBars active={Boolean(activeTheme || activeCue)} colorClass="bg-amber-300" />
              {currentThemeObj ? (
                <span>
                  {isAr ? "قيد التشغيل: " : "Playing: "}
                  <strong className="text-amber-300">
                    {isAr ? currentThemeObj.titleAr : currentThemeObj.titleEn}
                  </strong>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="text-slate-400">{currentThemeObj.bpm} BPM</span>
                </span>
              ) : (
                <span className="text-slate-300">
                  {isAr ? "آخر مؤثر: " : "Last cue: "}
                  <strong className="text-amber-200">{lastCueLabel}</strong>
                </span>
              )}
            </div>
            {!phoneMode && (
              <div className="flex items-center gap-1.5 text-slate-400">
                <SlidersHorizontal className="w-3 h-3" />
                <span>
                  {isAr
                    ? "استخدم الأرقام 1–0 لتشغيل المؤثرات بسرعة"
                    : "Press keys 1–0 to trigger cues"}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Part 1: Looping Background Music Themes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Music2 className="w-4.5 h-4.5 text-indigo-300" />
            <span>
              {isAr ? "الألحان والخلفيات الموسيقية" : "Background Music Themes"}
            </span>
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {isAr ? `${BGM_THEMES.length} ألحان متكررة` : `${BGM_THEMES.length} looping themes`}
          </span>
        </div>

        <div
          className={
            phoneMode
              ? "grid grid-cols-1 gap-2.5"
              : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          }
        >
          {BGM_THEMES.map((theme) => {
            const isPlaying = activeTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                data-sfx="none"
                onClick={() => handleToggleTheme(theme.id)}
                className={`group text-start rounded-2xl border p-4 transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 ${
                  isPlaying
                    ? `${theme.accent} shadow-lg`
                    : "glass-surface border-white/10 hover:border-white/25 hover:bg-white/[0.04]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 ${
                      isPlaying
                        ? "bg-white/15 text-white scale-105"
                        : "bg-slate-900/80 border border-white/10 text-slate-200 group-hover:text-white group-hover:scale-105"
                    }`}
                  >
                    {isPlaying ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ms-0.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {isAr ? theme.titleAr : theme.titleEn}
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">
                      {isAr ? theme.moodAr : theme.moodEn}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] font-mono text-slate-300">
                      <span className="px-1.5 py-0.5 rounded bg-white/8">{theme.bpm} BPM</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/8">{theme.musicalKey}</span>
                    </div>
                  </div>
                </div>

                <EqBars active={isPlaying} colorClass={theme.barColor} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Part 2: Iconic Deduction Chords & SFX Pads */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4.5 h-4.5 text-amber-300" />
            <span>
              {isAr ? "أوتار الاستنتاج ومؤثرات الأدوات" : "Deduction Chords & Case Cues"}
            </span>
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {isAr ? `${SOUNDBOARD_CUES.length} مؤثر فوري` : `${SOUNDBOARD_CUES.length} instant pads`}
          </span>
        </div>

        <div
          className={
            phoneMode
              ? "grid grid-cols-2 gap-2.5"
              : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
          }
        >
          {SOUNDBOARD_CUES.map((cue) => {
            const Icon = CUE_ICON[cue.id];
            const isActive = activeCue === cue.id;
            return (
              <button
                key={isActive ? `${cue.id}-${isCuePulseKey}` : cue.id}
                type="button"
                data-sfx="none"
                onClick={() => triggerCue(cue.id)}
                className={`group relative overflow-hidden text-start rounded-2xl border bg-gradient-to-br p-3.5 transition-all duration-150 cursor-pointer active:scale-[0.97] ${
                  cue.accent
                } ${isActive ? "soundboard-pad-active ring-2 ring-white/45" : "hover:brightness-110"}`}
                style={isActive ? { boxShadow: `0 0 24px ${cue.glow}` } : undefined}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="w-9 h-9 rounded-xl bg-black/30 border border-white/10 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isActive && <EqBars active colorClass="bg-white" />}
                    {!phoneMode && (
                      <span className="w-5 h-5 rounded-md bg-black/35 border border-white/10 text-[10px] font-mono text-slate-200 flex items-center justify-center">
                        {cue.keyLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-1">
                  {isAr ? cue.labelAr : cue.labelEn}
                </div>
                <div className="text-[11px] text-slate-300/90 mt-0.5 line-clamp-1">
                  {isAr ? cue.noteAr : cue.noteEn}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
