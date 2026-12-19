import { useState, useEffect, useCallback, useRef } from "react";
import { Language } from "../../lib/i18n";
import {
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { Crosshair, Flame, Heart, Play, RefreshCw, Shield, Skull, Trophy } from "lucide-react";

interface BlackOrgRadarGameProps {
  language: Language;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

interface RadarTile {
  index: number;
  kind: "empty" | "threat" | "ally";
  labelAr: string;
  labelEn: string;
}

const THREATS = [
  { ar: "جين", en: "GIN" },
  { ar: "فودكا", en: "VODKA" },
  { ar: "رم", en: "RUM" },
  { ar: "تشيانتي", en: "CHIANTI" },
  { ar: "كورن", en: "KORN" },
];

const ALLIES = [
  { ar: "كونان", en: "CONAN" },
  { ar: "هايبرا", en: "HAIBARA" },
  { ar: "ران", en: "RAN" },
  { ar: "أكاي", en: "AKAI" },
  { ar: "أغاسا", en: "AGASA" },
];

const ROUND_SECONDS = 25;
const MAX_LIVES = 3;

export default function BlackOrgRadarGame({ language, onComplete }: BlackOrgRadarGameProps) {
  const isAr = language === "ar";
  const [phase, setPhase] = useState<"idle" | "playing" | "finished">("idle");
  const [activeSlot, setActiveSlot] = useState<RadarTile>({
    index: -1,
    kind: "empty",
    labelAr: "",
    labelEn: "",
  });
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [flash, setFlash] = useState<{ idx: number; ok: boolean } | null>(null);

  const scoreRef = useRef(0);
  const maxStreakRef = useRef(0);
  const finishHandledRef = useRef(false);

  const finishGame = useCallback(() => {
    if (finishHandledRef.current) return;
    finishHandledRef.current = true;
    playDeductionChord();
    setPhase("finished");
    setActiveSlot({ index: -1, kind: "empty", labelAr: "", labelEn: "" });
    const finalScore = scoreRef.current;
    const finalStreak = maxStreakRef.current;
    onComplete(Math.max(15, Math.min(120, Math.round(finalScore / 15))), finalScore, finalStreak);
  }, [onComplete]);

  const spawnTarget = useCallback(() => {
    const idx = Math.floor(Math.random() * 9);
    const isThreat = Math.random() < 0.72;
    const pool = isThreat ? THREATS : ALLIES;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setActiveSlot({
      index: idx,
      kind: isThreat ? "threat" : "ally",
      labelAr: pick.ar,
      labelEn: pick.en,
    });
  }, []);

  const startGame = () => {
    finishHandledRef.current = false;
    scoreRef.current = 0;
    maxStreakRef.current = 0;
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setLives(MAX_LIVES);
    setTimeLeft(ROUND_SECONDS);
    setPhase("playing");
    setFlash(null);
    spawnTarget();
  };

  useEffect(() => {
    if (phase !== "playing") return;
    if (timeLeft <= 0 || lives <= 0) {
      finishGame();
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [phase, timeLeft, lives, finishGame]);

  useEffect(() => {
    if (phase !== "playing") return;
    // Escalate radar speed slightly as timer progresses
    const speedMs = Math.max(720, 1280 - (ROUND_SECONDS - timeLeft) * 18);
    const loop = window.setTimeout(() => spawnTarget(), speedMs);
    return () => window.clearTimeout(loop);
  }, [phase, activeSlot, timeLeft, spawnTarget]);

  const tapCell = (cellIdx: number) => {
    if (phase !== "playing") return;
    if (cellIdx !== activeSlot.index) {
      return;
    }
    if (activeSlot.kind === "threat") {
      playSuccessBell();
      const nextStreak = streak + 1;
      const bonus = Math.min(40, (nextStreak - 1) * 5);
      const nextScore = score + 25 + bonus;
      scoreRef.current = nextScore;
      maxStreakRef.current = Math.max(maxStreakRef.current, nextStreak);
      setScore(nextScore);
      setStreak(nextStreak);
      setMaxStreak(maxStreakRef.current);
      setFlash({ idx: cellIdx, ok: true });
      spawnTarget();
    } else if (activeSlot.kind === "ally") {
      playWrongTone();
      setStreak(0);
      setFlash({ idx: cellIdx, ok: false });
      setLives((prev) => Math.max(0, prev - 1));
      spawnTarget();
    }
    window.setTimeout(() => setFlash(null), 220);
  };

  if (phase === "idle") {
    return (
      <div className="py-6 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-red-600/15 border border-red-500/40 text-red-400 flex items-center justify-center">
          <Crosshair className="w-8 h-8" />
        </div>
        <div className="space-y-1.5 max-w-sm mx-auto">
          <h3 className="text-base font-bold text-white">
            {isAr ? "رادار المنظمة السوداء" : "Black Org Radar"}
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isAr
              ? "اضغط بسرعة على عناصر المنظمة السوداء (الأحمر) واجمع النقاط خلال 25 ثانية. تجنّب الضغط على الحلفاء (الأزرق/الأخضر) وإلا ستفقد روحاً!"
              : "Tap Black Organization targets (red) quickly for points in 25 seconds. Avoid allies (emerald) or you lose a life!"}
          </p>
        </div>
        <button
          type="button"
          onClick={startGame}
          className="px-6 min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{isAr ? "ابدأ المراقبة الآن" : "Start Radar"}</span>
        </button>
      </div>
    );
  }

  if (phase === "finished") {
    return (
      <div className="py-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-red-600/15 border border-red-500/40 text-red-400 flex items-center justify-center">
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <div className="text-3xl font-bold font-mono text-white tabular-nums">{score} pts</div>
          <p className="text-xs text-slate-400 mt-1">
            {isAr ? "أعلى سلسلة إصابات:" : "Max Streak:"} {maxStreak}
          </p>
        </div>
        <button
          type="button"
          onClick={startGame}
          className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isAr ? "جولة جديدة" : "Play Again"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <div className="flex items-center gap-2.5">
          <span className="text-white font-bold text-sm">{score} pts</span>
          {streak > 1 && (
            <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
              <Flame className="w-3.5 h-3.5" />
              {streak}x
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-0.5">
            {Array.from({ length: MAX_LIVES }).map((_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${i < lives ? "text-red-500 fill-red-500" : "text-slate-700"}`}
              />
            ))}
          </div>
          <span
            className={`px-2 py-0.5 rounded-md border font-bold ${
              timeLeft <= 6
                ? "bg-red-500/20 border-red-500/50 text-red-300"
                : "bg-white/5 border-white/10 text-slate-200"
            }`}
          >
            {timeLeft}s
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 max-w-[360px] mx-auto">
        {Array.from({ length: 9 }).map((_, idx) => {
          const isHere = activeSlot.index === idx;
          const isThreat = isHere && activeSlot.kind === "threat";
          const isAlly = isHere && activeSlot.kind === "ally";
          const isFlashed = flash?.idx === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => tapCell(idx)}
              className={`aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-100 select-none cursor-pointer active:scale-95 ${
                isThreat
                  ? "bg-red-600/25 border-red-400 text-red-100 shadow-[0_0_24px_rgba(239,68,68,0.4)]"
                  : isAlly
                  ? "bg-emerald-600/20 border-emerald-400 text-emerald-100 shadow-[0_0_18px_rgba(16,185,129,0.28)]"
                  : isFlashed
                  ? flash.ok
                    ? "bg-emerald-500/30 border-emerald-400"
                    : "bg-red-500/35 border-red-400"
                  : "bg-[#07090E] border-white/10 text-slate-700"
              }`}
            >
              {isThreat ? (
                <>
                  <Skull className="w-7 h-7 text-red-300" />
                  <span className="text-[11px] font-bold">{isAr ? activeSlot.labelAr : activeSlot.labelEn}</span>
                </>
              ) : isAlly ? (
                <>
                  <Shield className="w-7 h-7 text-emerald-300" />
                  <span className="text-[11px] font-bold">{isAr ? activeSlot.labelAr : activeSlot.labelEn}</span>
                </>
              ) : (
                <span className="w-2 h-2 rounded-full bg-white/10" />
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-center text-slate-400">
        {isAr
          ? "اضغط على الأحمر (المنظمة) وتجنّب الأخضر (الحلفاء)"
          : "Tap Red (Black Org) · Avoid Green (Allies)"}
      </p>
    </div>
  );
}
