import { useState, useRef, useEffect, useCallback } from "react";
import { Language } from "../../lib/i18n";
import {
  playButtonClick,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { Lightbulb, Play, RefreshCw, Trophy } from "lucide-react";

interface SequenceMemoryGameProps {
  language: Language;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

const PADS = [
  { id: 0, labelAr: "شارة حمراء", labelEn: "Crimson", idle: "bg-red-950/60 border-red-500/40", lit: "bg-red-500 border-red-200 shadow-[0_0_28px_rgba(239,68,68,0.85)] scale-[0.98]" },
  { id: 1, labelAr: "شارة زرقاء", labelEn: "Cobalt", idle: "bg-sky-950/60 border-sky-500/40", lit: "bg-sky-400 border-sky-100 shadow-[0_0_28px_rgba(56,189,248,0.85)] scale-[0.98]" },
  { id: 2, labelAr: "شارة ذهبية", labelEn: "Amber", idle: "bg-amber-950/60 border-amber-500/40", lit: "bg-amber-400 border-amber-100 shadow-[0_0_28px_rgba(251,191,36,0.85)] scale-[0.98]" },
  { id: 3, labelAr: "شارة زمردية", labelEn: "Emerald", idle: "bg-emerald-950/60 border-emerald-500/40", lit: "bg-emerald-400 border-emerald-100 shadow-[0_0_28px_rgba(52,211,153,0.85)] scale-[0.98]" },
];

export default function SequenceMemoryGame({ language, onComplete }: SequenceMemoryGameProps) {
  const isAr = language === "ar";
  const [phase, setPhase] = useState<"idle" | "showing" | "input" | "lost">("idle");
  const [sequence, setSequence] = useState<number[]>([]);
  const [inputIndex, setInputIndex] = useState(0);
  const [activePad, setActivePad] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const playSequence = useCallback(
    (seq: number[]) => {
      clearTimers();
      setPhase("showing");
      setActivePad(null);
      setInputIndex(0);

      seq.forEach((padId, idx) => {
        const showTimer = window.setTimeout(() => {
          setActivePad(padId);
          playButtonClick();
        }, idx * 620 + 260);
        const hideTimer = window.setTimeout(() => {
          setActivePad(null);
        }, idx * 620 + 560);
        timersRef.current.push(showTimer, hideTimer);
      });

      const endTimer = window.setTimeout(() => {
        setPhase("input");
      }, seq.length * 620 + 360);
      timersRef.current.push(endTimer);
    },
    [clearTimers]
  );

  const startGame = () => {
    const first = Math.floor(Math.random() * 4);
    const nextSeq = [first];
    setSequence(nextSeq);
    setRound(1);
    playSequence(nextSeq);
  };

  const handlePadTap = (padId: number) => {
    if (phase !== "input") return;
    setActivePad(padId);
    const resetTimer = window.setTimeout(() => setActivePad(null), 180);
    timersRef.current.push(resetTimer);

    if (sequence[inputIndex] !== padId) {
      playWrongTone();
      setPhase("lost");
      const completedRounds = Math.max(0, round - 1);
      onComplete(
        Math.max(10, completedRounds * 15),
        completedRounds * 80,
        completedRounds
      );
      return;
    }

    playSuccessBell();
    if (inputIndex + 1 === sequence.length) {
      playDeductionChord();
      const nextRound = round + 1;
      const nextSeq = [...sequence, Math.floor(Math.random() * 4)];
      setRound(nextRound);
      setSequence(nextSeq);
      const delayTimer = window.setTimeout(() => playSequence(nextSeq), 650);
      timersRef.current.push(delayTimer);
    } else {
      setInputIndex((i) => i + 1);
    }
  };

  return (
    <div className="space-y-4 text-center">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="text-slate-400">
          {isAr ? "المرحلة:" : "Level:"}{" "}
          <strong className="text-white">{round}</strong>
        </span>
        <span className="text-amber-300 font-semibold">
          {phase === "showing"
            ? isAr
              ? "راقب التسلسل..."
              : "Watch sequence..."
            : phase === "input"
            ? isAr
              ? `دورك (${inputIndex + 1}/${sequence.length})`
              : `Your turn (${inputIndex + 1}/${sequence.length})`
            : phase === "lost"
            ? isAr
              ? "انتهت المحاولة!"
              : "Sequence missed!"
            : isAr
            ? "مستعد؟"
            : "Ready?"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-[320px] mx-auto">
        {PADS.map((pad) => {
          const isLit = activePad === pad.id;
          return (
            <button
              key={pad.id}
              type="button"
              disabled={phase !== "input"}
              onClick={() => handlePadTap(pad.id)}
              className={`aspect-square rounded-2xl border-2 transition-all duration-150 flex flex-col items-center justify-center gap-1.5 ${
                isLit ? pad.lit : pad.idle
              } ${phase === "input" ? "cursor-pointer hover:brightness-110 active:scale-95" : "cursor-default"}`}
            >
              <Lightbulb className={`w-7 h-7 ${isLit ? "text-white" : "text-white/60"}`} />
              <span className="text-xs font-bold text-white/90">
                {isAr ? pad.labelAr : pad.labelEn}
              </span>
            </button>
          );
        })}
      </div>

      {phase === "idle" && (
        <button
          type="button"
          onClick={startGame}
          className="px-6 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{isAr ? "ابدأ اختبار الذاكرة" : "Start Pattern"}</span>
        </button>
      )}

      {phase === "lost" && (
        <div className="space-y-2.5 pt-1">
          <p className="text-xs text-emerald-300 font-semibold inline-flex items-center gap-1.5">
            <Trophy className="w-4 h-4" />
            <span>
              {isAr
                ? `تجاوزت ${Math.max(0, round - 1)} مراحل متتالية!`
                : `Cleared ${Math.max(0, round - 1)} levels!`}
            </span>
          </p>
          <div>
            <button
              type="button"
              onClick={startGame}
              className="px-6 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isAr ? "إعادة التحدي" : "Try Again"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
