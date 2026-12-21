import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { lazyWithRetry } from "../../lib/lazyWithRetry";
import { Language } from "../../lib/i18n";
import {
  playDeductionChord,
  playSuccessBell,
  playTranquilizerDart,
  playWrongTone,
} from "../../lib/conanSfx";
import { Crosshair, Play, RefreshCw, ShieldCheck, Trophy, Watch } from "lucide-react";

const AgasaGadgets3DViewport = lazyWithRetry(() => import("./AgasaGadgets3DViewport"));

interface StunWatchGameProps {
  language: Language;
  phoneMode?: boolean;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

type GamePhase = "idle" | "playing" | "finished";

interface WatchTarget {
  id: number;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  baseX: number; // percentage 18..82
  baseY: number; // percentage 26..72
  speed: number;
  ampX: number;
  ampY: number;
  sweetOffsetY: number; // relative to target center (-7 = neck/shoulder sweet spot)
  accent: string;
}

const TARGET_SCENARIOS: Omit<WatchTarget, "id">[] = [
  {
    nameAr: "كوغورو موري (المتحري النائم)",
    nameEn: "Kogoro Mouri",
    roleAr: "ثبّت الجرعة قبل أن يتحرك عن الكرسي",
    roleEn: "Tranquilize cleanly for the deduction speech",
    baseX: 50,
    baseY: 48,
    speed: 1.25,
    ampX: 16,
    ampY: 6,
    sweetOffsetY: -4,
    accent: "#38bdf8",
  },
  {
    nameAr: "سارق اللوحة الغامض",
    nameEn: "Gallery Culprit",
    roleAr: "أوقف الجاني قبل وصوله للمخرج الخلفي",
    roleEn: "Stop the fleeing thief before exit reach",
    baseX: 50,
    baseY: 44,
    speed: 1.75,
    ampX: 24,
    ampY: 9,
    sweetOffsetY: -5,
    accent: "#ef4444",
  },
  {
    nameAr: "سونوكو سوزوكي",
    nameEn: "Sonoko Suzuki",
    roleAr: "تصويب دقيق خلف العنق قبل الكشف",
    roleEn: "Precise shoulder/neck lock before reveal",
    baseX: 52,
    baseY: 50,
    speed: 1.55,
    ampX: 20,
    ampY: 8,
    sweetOffsetY: -4,
    accent: "#f59e0b",
  },
  {
    nameAr: "المتسلل المقنّع",
    nameEn: "Masked Intruder",
    roleAr: "يتحرك بسرعة في الظلام — انتظر الثبات",
    roleEn: "Fast erratic movement — track the red dot",
    baseX: 48,
    baseY: 46,
    speed: 2.25,
    ampX: 28,
    ampY: 12,
    sweetOffsetY: -5,
    accent: "#a855f7",
  },
  {
    nameAr: "المجرم المسلح عند السطح",
    nameEn: "Rooftop Suspect",
    roleAr: "الهدف النهائي — أصِب نقطة التخدير الذهبية!",
    roleEn: "Final target — hit the golden sleep spot!",
    baseX: 50,
    baseY: 42,
    speed: 2.6,
    ampX: 30,
    ampY: 13,
    sweetOffsetY: -5,
    accent: "#fbbf24",
  },
];

const MAX_DARTS = 8;

export default function StunWatchGame({
  language,
  phoneMode = false,
  onComplete,
}: StunWatchGameProps) {
  const isAr = language === "ar";

  const [phase, setPhase] = useState<GamePhase>("idle");
  const [coverOpen, setCoverOpen] = useState(true);
  const [roundIdx, setRoundIdx] = useState(0);
  const [dartsLeft, setDartsLeft] = useState(MAX_DARTS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [bullseyes, setBullseyes] = useState(0);
  const [feedback, setFeedback] = useState<{
    textAr: string;
    textEn: string;
    tone: "ok" | "gold" | "miss";
  } | null>(null);

  // Target live position & scope reticle position (percentage 0..100)
  const [targetPos, setTargetPos] = useState({ x: 50, y: 48 });
  const [aimPos, setAimPos] = useState({ x: 50, y: 50 });
  const [dartFlash, setDartFlash] = useState(false);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const aimPosRef = useRef({ x: 50, y: 50 });
  const targetPosRef = useRef({ x: 50, y: 48 });
  const scoreRef = useRef(0);
  const maxStreakRef = useRef(0);
  const finishHandledRef = useRef(false);

  const currentScenario = TARGET_SCENARIOS[Math.min(roundIdx, TARGET_SCENARIOS.length - 1)];

  const finishGame = useCallback(() => {
    if (finishHandledRef.current) return;
    finishHandledRef.current = true;
    setPhase("finished");
    playDeductionChord();
    const finalScore = scoreRef.current;
    const finalStreak = maxStreakRef.current;
    const xp = Math.max(25, Math.min(180, Math.round(finalScore / 8)));
    onComplete(xp, finalScore, finalStreak);
  }, [onComplete]);

  const startGame = () => {
    finishHandledRef.current = false;
    scoreRef.current = 0;
    maxStreakRef.current = 0;
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setBullseyes(0);
    setDartsLeft(MAX_DARTS);
    setRoundIdx(0);
    setFeedback(null);
    setCoverOpen(true);
    aimPosRef.current = { x: 50, y: 50 };
    setAimPos({ x: 50, y: 50 });
    setPhase("playing");
  };

  // Smooth target sway animation loop
  useEffect(() => {
    if (phase !== "playing") return;
    let rafId = 0;
    const startMs = performance.now();

    const tick = (now: number) => {
      const t = (now - startMs) / 1000;
      const sc = TARGET_SCENARIOS[Math.min(roundIdx, TARGET_SCENARIOS.length - 1)];
      const nx =
        sc.baseX +
        Math.sin(t * sc.speed) * sc.ampX +
        Math.cos(t * sc.speed * 0.63) * (sc.ampX * 0.25);
      const ny =
        sc.baseY +
        Math.cos(t * sc.speed * 1.15) * sc.ampY +
        Math.sin(t * 1.8) * 1.8;

      const clamped = {
        x: Math.max(14, Math.min(86, nx)),
        y: Math.max(20, Math.min(78, ny)),
      };
      targetPosRef.current = clamped;
      setTargetPos(clamped);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, roundIdx]);

  const fireDart = useCallback(() => {
    if (phase !== "playing" || !coverOpen || dartsLeft <= 0) return;

    playTranquilizerDart();
    setDartFlash(true);
    window.setTimeout(() => setDartFlash(false), 180);

    const sc = TARGET_SCENARIOS[Math.min(roundIdx, TARGET_SCENARIOS.length - 1)];
    const aim = aimPosRef.current;
    const tgt = targetPosRef.current;

    const dxSweet = aim.x - tgt.x;
    const dySweet = aim.y - (tgt.y + sc.sweetOffsetY);
    const distSweet = Math.hypot(dxSweet, dySweet);
    const distBody = Math.hypot(aim.x - tgt.x, aim.y - tgt.y);

    const remainingDarts = dartsLeft - 1;
    setDartsLeft(remainingDarts);

    if (distSweet <= 6.2) {
      // Bullseye Tranquilizer Lock!
      playSuccessBell();
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      if (nextStreak > maxStreakRef.current) {
        maxStreakRef.current = nextStreak;
        setMaxStreak(nextStreak);
      }
      setBullseyes((b) => b + 1);
      const pts = 220 + (nextStreak - 1) * 35;
      scoreRef.current += pts;
      setScore(scoreRef.current);
      setFeedback({
        textAr: `إصابة تخدير مثالية! +${pts}`,
        textEn: `PERFECT SLEEP LOCK! +${pts}`,
        tone: "gold",
      });

      if (roundIdx + 1 >= TARGET_SCENARIOS.length || remainingDarts <= 0) {
        window.setTimeout(() => finishGame(), 480);
      } else {
        setRoundIdx((r) => r + 1);
      }
    } else if (distBody <= 12.5) {
      // Body hit
      playSuccessBell();
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      if (nextStreak > maxStreakRef.current) {
        maxStreakRef.current = nextStreak;
        setMaxStreak(nextStreak);
      }
      const pts = 110 + (nextStreak - 1) * 20;
      scoreRef.current += pts;
      setScore(scoreRef.current);
      setFeedback({
        textAr: `تم التنويم بنجاح +${pts}`,
        textEn: `TARGET STUNNED +${pts}`,
        tone: "ok",
      });

      if (roundIdx + 1 >= TARGET_SCENARIOS.length || remainingDarts <= 0) {
        window.setTimeout(() => finishGame(), 480);
      } else {
        setRoundIdx((r) => r + 1);
      }
    } else {
      // Miss!
      playWrongTone();
      setStreak(0);
      setFeedback({
        textAr: "أخطأت الإبرة! اضبط التصويب نحو النقطة الحمراء",
        textEn: "Missed dart! Align with the neck pulse dot",
        tone: "miss",
      });
      if (remainingDarts <= 0) {
        window.setTimeout(() => finishGame(), 480);
      }
    }
  }, [phase, coverOpen, dartsLeft, roundIdx, streak, finishGame]);

  const handlePointerMove = (clientX: number, clientY: number) => {
    const el = arenaRef.current;
    if (!el || phase !== "playing") return;
    const rect = el.getBoundingClientRect();
    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((clientY - rect.top) / rect.height) * 100;
    const next = {
      x: Math.max(6, Math.min(94, xPct)),
      y: Math.max(8, Math.min(92, yPct)),
    };
    aimPosRef.current = next;
    setAimPos(next);
  };

  if (phase === "idle") {
    return (
      <div className="space-y-4">
        <Suspense
          fallback={
            <div className="h-[260px] rounded-2xl bg-[#050811] border border-sky-400/25 flex items-center justify-center">
              <div className="w-7 h-7 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <AgasaGadgets3DViewport language={language} initialFocus="watch" compact />
        </Suspense>

        <div className="rounded-2xl bg-[#07090E] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-sky-600/20 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0">
              <Watch className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-white">
                {isAr ? "ساعة التخدير المخدرة" : "Stun-Gun Wristwatch"}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {isAr
                  ? "افتح غطاء ساعة الدكتور أغاسا، تتبّع حركة الهدف داخل عدسة التصويب الحمراء، وأطلق إبرة التخدير على النقطة الذهبية لتنويم المشتبه بهم خلال 5 مراحل."
                  : "Flip open Agasa's Stun-Gun Wristwatch lens, track swaying targets with the red laser reticle, and fire tranquilizer darts onto the golden sleep zone across 5 stages."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <div className="font-bold text-amber-300">
                {isAr ? "إصابة مثالية (+220)" : "Sleep Lock (+220)"}
              </div>
              <p className="text-slate-400 mt-1">
                {isAr ? "أصِب الدائرة الذهبية خلف العنق" : "Hit the golden neck pulse center"}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <div className="font-bold text-sky-300">
                {isAr ? "إصابة عادية (+110)" : "Standard Stun (+110)"}
              </div>
              <p className="text-slate-400 mt-1">
                {isAr ? "أصِب جسم الهدف المتحرك" : "Hit anywhere inside the silhouette"}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <div className="font-bold text-emerald-300">
                {isAr ? `${MAX_DARTS} إبر مخدرة` : `${MAX_DARTS} Tranquilizer Darts`}
              </div>
              <p className="text-slate-400 mt-1">
                {isAr ? "اضغط على الهدف أو زر الإطلاق للتصويب" : "Tap target or Fire button to shoot"}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-sfx="deduction"
            onClick={startGame}
            className="w-full min-h-[46px] px-5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-sky-600/25"
          >
            <Play className="w-4 h-4" />
            <span>{isAr ? "افتح عدسة الساعة وابدأ التصويب" : "Open Watch Sight & Start"}</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === "finished") {
    return (
      <div className="rounded-2xl bg-[#07090E] border border-white/10 p-6 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center mx-auto">
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">
            {isAr ? "انتهت مهمة ساعة التخدير!" : "Stun-Gun Watch Mission Complete!"}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {isAr
              ? "دقة عالية في إطلاق إبر التخدير على الأهداف."
              : "Sharp laser tracking with Dr. Agasa's wristwatch."}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-amber-300 text-lg font-extrabold">{score}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "النقاط" : "Score"}</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-sky-300 text-lg font-extrabold">{bullseyes}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "إصابة ذهبية" : "Sleep Locks"}</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-emerald-300 text-lg font-extrabold">x{Math.max(1, maxStreak)}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "أفضل سلسلة" : "Best Streak"}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={startGame}
          className="w-full min-h-[46px] px-5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isAr ? "إعادة التجربة" : "Play Again"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#07090E] border border-white/10 px-3.5 py-2.5 text-xs font-mono tabular-nums">
        <div className="flex items-center gap-3">
          <span className="text-sky-300 font-bold">
            {isAr ? `الهدف ${roundIdx + 1}/${TARGET_SCENARIOS.length}` : `TARGET ${roundIdx + 1}/${TARGET_SCENARIOS.length}`}
          </span>
          <span className="text-amber-300 font-extrabold">
            {isAr ? "النقاط:" : "SCORE:"} {score}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-emerald-300 font-bold">
            {isAr ? "الإبر المتبقية:" : "DARTS:"} {dartsLeft}
          </span>
          <button
            type="button"
            onClick={() => setCoverOpen((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
              coverOpen
                ? "bg-red-600/20 border-red-400/50 text-red-200"
                : "bg-white/5 border-white/15 text-slate-300"
            }`}
          >
            {coverOpen ? (isAr ? "العدسة مفتوحة" : "LENS OPEN") : isAr ? "افتح العدسة" : "OPEN LENS"}
          </button>
        </div>
      </div>

      {/* Target Info Strip */}
      <div className="rounded-xl bg-[#090E18] border border-white/10 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <div className="font-bold text-white truncate">
            {isAr ? currentScenario.nameAr : currentScenario.nameEn}
          </div>
          <div className="text-[11px] text-slate-400 truncate">
            {isAr ? currentScenario.roleAr : currentScenario.roleEn}
          </div>
        </div>
        <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
      </div>

      {/* Wristwatch Scope Arena */}
      <div
        ref={arenaRef}
        onPointerMove={(e) => handlePointerMove(e.clientX, e.clientY)}
        onPointerDown={(e) => {
          handlePointerMove(e.clientX, e.clientY);
          if (!phoneMode) fireDart();
        }}
        className="relative h-[280px] sm:h-[320px] rounded-2xl overflow-hidden border-2 border-slate-700/80 bg-gradient-to-b from-[#050811] via-[#091122] to-[#050811] select-none touch-none cursor-crosshair"
      >
        {/* Radial Watch Bezel Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at center, transparent 42%, rgba(2, 6, 23, 0.72) 82%, rgba(2, 6, 23, 0.96) 100%)",
          }}
        />

        {/* Target Silhouette */}
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{ left: `${targetPos.x}%`, top: `${targetPos.y}%` }}
        >
          <div className="relative flex flex-col items-center">
            {/* Head */}
            <div
              className="w-8 h-8 rounded-full border-2 flex items-center justify-center bg-slate-900/90"
              style={{ borderColor: currentScenario.accent }}
            >
              <span className="text-[10px] font-bold text-white">●</span>
            </div>
            {/* Neck / Shoulder Golden Sleep Spot */}
            <div
              className="w-5 h-5 -mt-1.5 rounded-full border-2 border-amber-300 bg-amber-400/35 flex items-center justify-center shadow-[0_0_12px_rgba(251,191,36,0.75)]"
              title={isAr ? "نقطة التخدير" : "Sleep spot"}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-200" />
            </div>
            {/* Shoulders */}
            <div
              className="w-14 h-9 -mt-1 rounded-t-2xl border-2 bg-slate-900/85"
              style={{ borderColor: currentScenario.accent }}
            />
          </div>
        </div>

        {/* Red Laser Reticle */}
        {coverOpen && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${aimPos.x}%`, top: `${aimPos.y}%` }}
          >
            <div
              className={`relative w-12 h-12 rounded-full border-2 flex items-center justify-center transition-transform ${
                dartFlash ? "scale-75 border-amber-300" : "border-red-500/90"
              }`}
            >
              <Crosshair className="w-5 h-5 text-red-400" />
              <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]" />
            </div>
          </div>
        )}

        {/* Watch Glass Closed Curtain */}
        {!coverOpen && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
            <Watch className="w-10 h-10 text-sky-400" />
            <p className="text-xs text-slate-300">
              {isAr ? "غطاء الساعة مغلق — افتحه للتصويب" : "Watch glass is closed — flip open to aim"}
            </p>
            <button
              type="button"
              onClick={() => setCoverOpen(true)}
              className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? "افتح الغطاء الآن" : "Flip Open Cover"}
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs font-bold text-center ${
            feedback.tone === "gold"
              ? "bg-amber-500/15 border-amber-400/50 text-amber-200"
              : feedback.tone === "ok"
              ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-200"
              : "bg-red-500/15 border-red-400/50 text-red-200"
          }`}
        >
          {isAr ? feedback.textAr : feedback.textEn}
        </div>
      )}

      {/* Action Footer */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">
          {isAr
            ? "حرّك المؤشر أو اسحب بإصبعك فوق الهدف ثم أطلق الإبرة"
            : "Move reticle over the golden spot, then fire the tranquilizer dart"}
        </span>
        <button
          type="button"
          disabled={!coverOpen || dartsLeft <= 0}
          onClick={fireDart}
          className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Crosshair className="w-4 h-4" />
          <span>{isAr ? "إطلاق الإبرة المخدرة" : "Fire Tranquilizer"}</span>
        </button>
      </div>
    </div>
  );
}
