import { useState, useMemo, useCallback } from "react";
import { ConanCharacter, ImageLibraryItem } from "../../types";
import { Language } from "../../lib/i18n";
import { resolveImageKey } from "../../utils";
import {
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { CheckCircle2, Eye, RefreshCw, Sparkles, Trophy, XCircle } from "lucide-react";

interface WhoAmIGameProps {
  language: Language;
  characters: ConanCharacter[];
  imageLibrary: ImageLibraryItem[];
  onComplete: (xp: number, score: number, streak?: number) => void;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const TOTAL_ROUNDS = 6;

export default function WhoAmIGame({
  language,
  characters,
  imageLibrary,
  onComplete,
}: WhoAmIGameProps) {
  const isAr = language === "ar";
  const usableChars = useMemo(
    () => characters.filter((c) => c.nameAr && (c.roleAr || c.aliasAr || c.affiliationLabelAr)),
    [characters]
  );

  const buildDeck = useCallback(() => {
    const targets = shuffle(usableChars).slice(0, Math.min(TOTAL_ROUNDS, usableChars.length));
    return targets.map((target) => {
      const distractors = shuffle(usableChars.filter((c) => c.id !== target.id)).slice(0, 3);
      return {
        target,
        options: shuffle([target, ...distractors]),
      };
    });
  }, [usableChars]);

  const [deck, setDeck] = useState(() => buildDeck());
  const [roundIdx, setRoundIdx] = useState(0);
  const [cluesShown, setCluesShown] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  if (usableChars.length < 4 || deck.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-400">
        {isAr ? "لا توجد شخصيات كافية لبدء هذه اللعبة حالياً." : "Not enough characters available to start."}
      </div>
    );
  }

  const current = deck[roundIdx];
  const portrait = resolveImageKey(current.target.portraitImage, imageLibrary);
  const answered = selectedId !== null;
  const isRight = answered && selectedId === current.target.id;

  const clues = [
    {
      label: isAr ? "الانتماء" : "Affiliation",
      value: isAr ? current.target.affiliationLabelAr : current.target.affiliationLabelEn || current.target.affiliationLabelAr,
    },
    {
      label: isAr ? "الدور" : "Role",
      value: isAr ? current.target.roleAr : current.target.roleEn || current.target.roleAr,
    },
    {
      label: isAr ? "اللقب / الظهور" : "Alias / Debut",
      value:
        (isAr ? current.target.aliasAr : current.target.aliasEn || current.target.aliasAr) ||
        (isAr ? current.target.firstAppearanceAr : current.target.firstAppearanceEn || current.target.firstAppearanceAr),
    },
  ].filter((c) => Boolean(c.value));

  const blurClass = answered
    ? "blur-0 scale-100"
    : cluesShown >= 3
    ? "blur-[4px] scale-105"
    : cluesShown === 2
    ? "blur-[10px] scale-110"
    : "blur-[18px] scale-110";

  const handleRevealClue = () => {
    if (answered || cluesShown >= clues.length) return;
    playConanChime();
    setCluesShown((c) => c + 1);
  };

  const handlePick = (charId: string) => {
    if (answered) return;
    setSelectedId(charId);
    if (charId === current.target.id) {
      playSuccessBell();
      const roundPts = Math.max(50, 160 - (cluesShown - 1) * 40);
      setScore((s) => s + roundPts);
      setStreak((prev) => {
        const next = prev + 1;
        setMaxStreak((ms) => Math.max(ms, next));
        return next;
      });
    } else {
      playWrongTone();
      setStreak(0);
    }
  };

  const handleNext = () => {
    if (roundIdx + 1 >= deck.length) {
      playDeductionChord();
      setFinished(true);
      onComplete(Math.max(20, Math.round(score / 8)), score, maxStreak);
      return;
    }
    playConanChime();
    setRoundIdx((r) => r + 1);
    setCluesShown(1);
    setSelectedId(null);
  };

  const restart = () => {
    playConanChime();
    setDeck(buildDeck());
    setRoundIdx(0);
    setCluesShown(1);
    setSelectedId(null);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setFinished(false);
  };

  if (finished) {
    return (
      <div className="py-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center">
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <div className="text-3xl font-bold font-mono text-white tabular-nums">{score} pts</div>
          <p className="text-xs text-slate-400 mt-1">
            {isAr ? "أعلى سلسلة تخمينات صحيحة:" : "Best Streak:"} {maxStreak}
          </p>
        </div>
        <button
          type="button"
          onClick={restart}
          className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isAr ? "جولة شخصيات جديدة" : "New Characters Round"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="text-slate-400">
          {roundIdx + 1} / {deck.length}
        </span>
        <span className="text-amber-400 font-bold">{score} pts</span>
      </div>

      {/* Blurred Portrait Mystery Box */}
      <div className="rounded-2xl bg-[#07090E] border border-white/12 p-4 flex flex-col sm:flex-row items-center gap-4">
        <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shrink-0 relative">
          {portrait ? (
            <img
              src={portrait}
              alt="?"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover object-top transition-all duration-500 ${blurClass}`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-3xl font-bold text-slate-500">
              ?
            </div>
          )}
          {!answered && (
            <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none">
              <span className="text-2xl font-extrabold text-white drop-shadow">؟</span>
            </div>
          )}
        </div>

        <div className="flex-1 w-full space-y-2 text-start">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-red-400 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAr ? "الأدلة المكشوفة" : "Revealed Clues"}</span>
            </span>
            {!answered && cluesShown < clues.length && (
              <button
                type="button"
                onClick={handleRevealClue}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-bold hover:bg-amber-500/25 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>{isAr ? "اكشف دليلاً" : "Reveal Clue"}</span>
              </button>
            )}
          </div>

          {clues.slice(0, cluesShown).map((clue, i) => (
            <div
              key={i}
              className="px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs"
            >
              <span className="text-slate-400">{clue.label}: </span>
              <strong className="text-white">{clue.value}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {current.options.map((opt) => {
          const isTarget = opt.id === current.target.id;
          const isPicked = selectedId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered}
              onClick={() => handlePick(opt.id)}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-all ${
                answered && isTarget
                  ? "bg-emerald-600/20 border-emerald-400 text-emerald-100"
                  : answered && isPicked
                  ? "bg-red-600/20 border-red-400 text-red-100"
                  : answered
                  ? "bg-[#07090E] border-white/5 text-slate-500"
                  : "bg-[#0D111A] border-white/12 text-white hover:border-red-500/50 hover:bg-white/[0.06] cursor-pointer active:scale-[0.98]"
              }`}
            >
              <span className="truncate">{isAr ? opt.nameAr : opt.nameEn || opt.nameAr}</span>
              {answered && isTarget && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {answered && isPicked && !isTarget && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <span className={`text-xs font-bold ${isRight ? "text-emerald-400" : "text-red-400"}`}>
            {isRight
              ? isAr
                ? `إجابة صحيحة! +${Math.max(50, 160 - (cluesShown - 1) * 40)}`
                : `Correct! +${Math.max(50, 160 - (cluesShown - 1) * 40)}`
              : isAr
              ? `الشخصية هي: ${current.target.nameAr}`
              : `It was: ${current.target.nameEn || current.target.nameAr}`}
          </span>
          <button
            type="button"
            onClick={handleNext}
            className="px-5 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            {roundIdx + 1 < deck.length ? (isAr ? "التالي" : "Next") : isAr ? "النتيجة" : "Finish"}
          </button>
        </div>
      )}
    </div>
  );
}
