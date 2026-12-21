import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { lazyWithRetry } from "../../lib/lazyWithRetry";
import { Language } from "../../lib/i18n";
import {
  playBowtieLock,
  playDeductionChord,
  playWrongTone,
} from "../../lib/conanSfx";
import { AudioLines, CheckCircle2, Play, RefreshCw, Trophy } from "lucide-react";

const AgasaGadgets3DViewport = lazyWithRetry(() => import("./AgasaGadgets3DViewport"));

interface VoiceBowtieGameProps {
  language: Language;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

type VoiceBand = "bass" | "mid" | "treble";

interface VoiceTargetProfile {
  id: string;
  nameAr: string;
  nameEn: string;
  quoteAr: string;
  quoteEn: string;
  targetFreq: number; // 20..100
  targetBand: VoiceBand;
  accent: string;
}

const VOICE_PROFILES: VoiceTargetProfile[] = [
  {
    id: "kogoro",
    nameAr: "كوغورو موري (المتحري النائم)",
    nameEn: "Kogoro Mouri",
    quoteAr: "لقد عرفتُ الجاني منذ البداية... والسر يكمن في المفتاح!",
    quoteEn: "I knew the culprit from the very beginning!",
    targetFreq: 38,
    targetBand: "bass",
    accent: "#38bdf8",
  },
  {
    id: "shinichi",
    nameAr: "سينشي كودو",
    nameEn: "Shinichi Kudo",
    quoteAr: "الحقيقة دائماً واحدة مهما حاول المجرم إخفاءها.",
    quoteEn: "There is always only one truth!",
    targetFreq: 64,
    targetBand: "mid",
    accent: "#ef4444",
  },
  {
    id: "agasa",
    nameAr: "الدكتور هيروشي أغاسا",
    nameEn: "Dr. Hiroshi Agasa",
    quoteAr: "هو هو! هذا الاختراع الجديد سيساعدك في حل القضية يا سينشي.",
    quoteEn: "Ho ho! This new gadget will help solve the case!",
    targetFreq: 29,
    targetBand: "bass",
    accent: "#f59e0b",
  },
  {
    id: "sonoko",
    nameAr: "سونوكو سوزوكي",
    nameEn: "Sonoko Suzuki",
    quoteAr: "الملكة سونوكو وصلت لحل هذا اللغز المحيّر!",
    quoteEn: "Deduction Queen Sonoko has solved the mystery!",
    targetFreq: 84,
    targetBand: "treble",
    accent: "#ec4899",
  },
  {
    id: "megure",
    nameAr: "المفتش جوزو ميغوري",
    nameEn: "Inspector Megure",
    quoteAr: "فهمت تماماً! طوّقوا المخارج حالاً ولا تدعوا أحداً يغادر!",
    quoteEn: "Seal all exits immediately and detain the suspect!",
    targetFreq: 44,
    targetBand: "mid",
    accent: "#22c55e",
  },
];

const ROUND_SECONDS = 50;

function bandOffset(band: VoiceBand): number {
  if (band === "bass") return 0.7;
  if (band === "mid") return 1.15;
  return 1.65;
}

function buildWavePath(freq: number, band: VoiceBand, phaseShift: number): string {
  const width = 360;
  const midY = 54;
  const mult = bandOffset(band);
  const pts: string[] = [];
  for (let x = 0; x <= width; x += 6) {
    const t = (x / width) * Math.PI * 2 * (1.8 + (freq / 100) * 3.2) * mult + phaseShift;
    const amp = 16 + (freq / 100) * 18;
    const y = midY + Math.sin(t) * amp * Math.cos(t * 0.25);
    pts.push(`${x === 0 ? "M" : "L"} ${x} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

export default function VoiceBowtieGame({ language, onComplete }: VoiceBowtieGameProps) {
  const isAr = language === "ar";
  const [phase, setPhase] = useState<"idle" | "playing" | "finished">("idle");
  const [roundIdx, setRoundIdx] = useState(0);
  const [freq, setFreq] = useState(55);
  const [band, setBand] = useState<VoiceBand>("mid");
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [waveTick, setWaveTick] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const scoreRef = useRefState(0);
  const maxStreakRef = useRefState(0);
  const finishOnceRef = useRefState(false);

  const currentProfile = VOICE_PROFILES[Math.min(roundIdx, VOICE_PROFILES.length - 1)];

  const syncPct = useMemo(() => {
    const diff = Math.abs(freq - currentProfile.targetFreq);
    const bandPenalty = band === currentProfile.targetBand ? 0 : 24;
    return Math.max(0, Math.min(100, Math.round(100 - diff * 1.9 - bandPenalty)));
  }, [freq, band, currentProfile]);

  const finishGame = useCallback(
    (finalScoreValue: number, bestStreakValue: number) => {
      if (finishOnceRef.current) return;
      finishOnceRef.current = true;
      setPhase("finished");
      playDeductionChord();
      const xp = Math.max(20, Math.min(160, Math.round(finalScoreValue / 8)));
      onComplete(xp, finalScoreValue, bestStreakValue);
    },
    [onComplete, finishOnceRef]
  );

  const startGame = () => {
    finishOnceRef.current = false;
    scoreRef.current = 0;
    maxStreakRef.current = 0;
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setRoundIdx(0);
    setFreq(55);
    setBand("mid");
    setTimeLeft(ROUND_SECONDS);
    setStatusMsg(null);
    setPhase("playing");
  };

  // Gentle live wave animation
  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(() => setWaveTick((w) => (w + 0.35) % (Math.PI * 2)), 70);
    return () => window.clearInterval(id);
  }, [phase]);

  // Countdown timer
  useEffect(() => {
    if (phase !== "playing") return;
    if (timeLeft <= 0) {
      finishGame(scoreRef.current, maxStreakRef.current);
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [phase, timeLeft, finishGame, scoreRef, maxStreakRef]);

  const handleLockVoice = () => {
    if (phase !== "playing") return;

    if (syncPct >= 88) {
      playBowtieLock();
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      if (nextStreak > maxStreakRef.current) {
        maxStreakRef.current = nextStreak;
        setMaxStreak(nextStreak);
      }
      const pts = syncPct >= 96 ? 220 : 150;
      scoreRef.current += pts;
      setScore(scoreRef.current);
      setStatusMsg(
        isAr
          ? `تمت مطابقة الصوت بنسبة ${syncPct}%! (+${pts})`
          : `Voice synced at ${syncPct}%! (+${pts})`
      );

      if (roundIdx + 1 >= VOICE_PROFILES.length) {
        window.setTimeout(() => finishGame(scoreRef.current, maxStreakRef.current), 450);
      } else {
        setRoundIdx((r) => r + 1);
      }
    } else {
      playWrongTone();
      setStreak(0);
      setStatusMsg(
        isAr
          ? `التطابق ${syncPct}% فقط — تحتاج 88% أو أكثر (تحقّق من التردد والنبرة)`
          : `Sync is ${syncPct}% — need at least 88% (adjust Hz & Band)`
      );
    }
  };

  if (phase === "idle") {
    return (
      <div className="space-y-4">
        <Suspense
          fallback={
            <div className="h-[260px] rounded-2xl bg-[#050811] border border-rose-400/25 flex items-center justify-center">
              <div className="w-7 h-7 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <AgasaGadgets3DViewport language={language} initialFocus="bowtie" compact />
        </Suspense>

        <div className="rounded-2xl bg-[#07090E] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-rose-600/20 border border-rose-400/40 text-rose-300 flex items-center justify-center shrink-0">
              <AudioLines className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-white">
                {isAr ? "ربطة العنق المغيّرة للأصوات" : "Voice-Changing Bowtie Tuner"}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {isAr
                  ? "اضبط قرص التردد (Hz) ونطاق النبرة الصوتية على ربطة عنق الدكتور أغاسا لمطابقة الموجة الذهبية لكل شخصية قبل بدء الاستنتاج!"
                  : "Tune Dr. Agasa's Voice-Changing Bowtie frequency dial and resonance band to lock onto 5 iconic character voice waves before time runs out."}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-sfx="deduction"
            onClick={startGame}
            className="w-full min-h-[46px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-600/25"
          >
            <Play className="w-4 h-4" />
            <span>{isAr ? "اضبط ربطة العنق وابدأ" : "Start Bowtie Tuning"}</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === "finished") {
    return (
      <div className="rounded-2xl bg-[#07090E] border border-white/10 p-6 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-300 flex items-center justify-center mx-auto">
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">
            {isAr ? "اكتمل تقليد الأصوات بنجاح!" : "Voice Calibration Complete!"}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {isAr ? "ربطة العنق جاهزة لجلسة كشف الحقيقة." : "Your Voice-Changing Bowtie is ready for the reveal."}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-amber-300 text-lg font-extrabold">{score}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "النقاط" : "Score"}</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-emerald-300 text-lg font-extrabold">x{Math.max(1, maxStreak)}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "أفضل سلسلة" : "Best Streak"}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={startGame}
          className="w-full min-h-[46px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isAr ? "العب مجدداً" : "Play Again"}</span>
        </button>
      </div>
    );
  }

  const targetWave = buildWavePath(currentProfile.targetFreq, currentProfile.targetBand, waveTick);
  const playerWave = buildWavePath(freq, band, waveTick);
  const synced = syncPct >= 88;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#07090E] border border-white/10 px-3.5 py-2.5 text-xs font-mono tabular-nums">
        <span className="text-rose-300 font-bold">
          {isAr ? `الشخصية ${roundIdx + 1}/${VOICE_PROFILES.length}` : `VOICE ${roundIdx + 1}/${VOICE_PROFILES.length}`}
        </span>
        <span className="text-amber-300 font-extrabold">
          {isAr ? "النقاط:" : "SCORE:"} {score}
        </span>
        <span className={`font-bold ${timeLeft <= 10 ? "text-red-400" : "text-slate-200"}`}>
          {timeLeft}s
        </span>
      </div>

      {/* Target Character Card */}
      <div className="rounded-2xl bg-[#090E18] border border-white/10 p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-white">
            {isAr ? currentProfile.nameAr : currentProfile.nameEn}
          </div>
          <span
            className={`text-xs font-mono font-extrabold tabular-nums ${
              synced ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            {syncPct}% {isAr ? "تطابق" : "SYNC"}
          </span>
        </div>
        <p className="text-xs text-slate-300 italic">
          "{isAr ? currentProfile.quoteAr : currentProfile.quoteEn}"
        </p>
      </div>

      {/* Live Dual-Waveform Oscilloscope */}
      <div className="rounded-2xl bg-[#04070E] border border-white/15 p-3">
        <svg viewBox="0 0 360 108" className="w-full h-28 block">
          <line x1="0" y1="54" x2="360" y2="54" stroke="rgba(148,163,184,0.18)" strokeDasharray="4 4" />
          <path
            d={targetWave}
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2.5"
            strokeOpacity="0.65"
          />
          <path
            d={playerWave}
            fill="none"
            stroke={synced ? "#22c55e" : "#ef4444"}
            strokeWidth="2.8"
          />
        </svg>
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 px-1">
          <span className="text-amber-300">{isAr ? "الموجة المطلوبة (ذهبي)" : "Target Wave (Gold)"}</span>
          <span className={synced ? "text-emerald-300 font-bold" : "text-rose-300"}>
            {isAr ? "موجة ربطة العنق" : "Your Bowtie Output"}
          </span>
        </div>
      </div>

      {/* Frequency & Band Controls */}
      <div className="rounded-2xl bg-[#07090E] border border-white/10 p-4 space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200">
              {isAr ? "تردد الصوت (القرص الدوّار)" : "Frequency Dial"}
            </span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">{freq} Hz</span>
          </div>
          <input
            type="range"
            min={20}
            max={100}
            value={freq}
            onChange={(e) => setFreq(Number(e.target.value))}
            aria-label={isAr ? "قرص التردد" : "Frequency dial"}
            className="w-full accent-rose-500 cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "bass", ar: "عميق (Bass)", en: "Bass" },
              { id: "mid", ar: "متوسط (Mid)", en: "Mid" },
              { id: "treble", ar: "حاد (Treble)", en: "Treble" },
            ] as const
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBand(b.id)}
              className={`min-h-[42px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                band === b.id
                  ? "bg-rose-600 border-rose-400 text-white"
                  : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
              }`}
            >
              {isAr ? b.ar : b.en}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="text-xs text-center font-semibold text-amber-200">{statusMsg}</div>
        )}

        <button
          type="button"
          onClick={handleLockVoice}
          className={`w-full min-h-[46px] rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            synced
              ? "bg-emerald-600 hover:bg-emerald-500 text-white"
              : "bg-rose-600 hover:bg-rose-500 text-white"
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{isAr ? "تثبيت الصوت والبدء بالاستنتاج" : "Lock Voice & Deduce"}</span>
        </button>
      </div>
    </div>
  );
}

// Small ref helper so closures inside timeouts always read latest values cleanly
function useRefState<T>(initial: T): { current: T } {
  const [box] = useState<{ current: T }>(() => ({ current: initial }));
  return box;
}
