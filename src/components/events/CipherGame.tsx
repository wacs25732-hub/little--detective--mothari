import { useState, useCallback, useEffect } from "react";
import { Language } from "../../lib/i18n";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { Delete, KeyRound, Lock, RefreshCw, Trophy, Unlock } from "lucide-react";

interface CipherGameProps {
  language: Language;
  phoneMode?: boolean;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

type CipherDifficulty = 3 | 4 | 5;
type MarkState = "exact" | "present" | "absent";

interface GuessEntry {
  digits: string;
  marks: MarkState[];
}

function generateSecret(length: CipherDifficulty): string {
  const pool = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const result: string[] = [];
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool[idx]);
    pool.splice(idx, 1); // unique digits for fairer, clearer deduction
  }
  return result.join("");
}

function evaluateGuess(secret: string, guess: string): MarkState[] {
  return guess.split("").map((d, i) => {
    if (secret[i] === d) return "exact";
    if (secret.includes(d)) return "present";
    return "absent";
  });
}

export default function CipherGame({ language, phoneMode = false, onComplete }: CipherGameProps) {
  const isAr = language === "ar";
  const [length, setLength] = useState<CipherDifficulty>(4);
  const [secret, setSecret] = useState<string>(() => generateSecret(4));
  const [currentInput, setCurrentInput] = useState<string>("");
  const [guesses, setGuesses] = useState<GuessEntry[]>([]);
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");
  const [notice, setNotice] = useState<string>("");

  const maxAttempts = length === 3 ? 6 : length === 4 ? 7 : 8;

  const resetGame = useCallback((nextLen: CipherDifficulty = length) => {
    playConanChime();
    setLength(nextLen);
    setSecret(generateSecret(nextLen));
    setCurrentInput("");
    setGuesses([]);
    setStatus("playing");
    setNotice("");
  }, [length]);

  const appendDigit = useCallback((digit: string) => {
    if (status !== "playing") return;
    setNotice("");
    setCurrentInput((prev) => {
      if (prev.length >= length) return prev;
      if (prev.includes(digit)) {
        setNotice(isAr ? "الأرقام في الشفرة لا تتكرر!" : "Digits in this cipher do not repeat!");
        return prev;
      }
      playButtonClick();
      return prev + digit;
    });
  }, [status, length, isAr]);

  const removeDigit = useCallback(() => {
    if (status !== "playing") return;
    setNotice("");
    setCurrentInput((prev) => prev.slice(0, -1));
  }, [status]);

  const submitGuess = useCallback(() => {
    if (status !== "playing") return;
    if (currentInput.length !== length) {
      setNotice(
        isAr ? `أدخل ${length} أرقام مختلفة أولاً` : `Enter ${length} unique digits first`
      );
      return;
    }
    const marks = evaluateGuess(secret, currentInput);
    const nextGuesses = [{ digits: currentInput, marks }, ...guesses];
    setGuesses(nextGuesses);
    setCurrentInput("");
    setNotice("");

    const isExactMatch = marks.every((m) => m === "exact");
    if (isExactMatch) {
      playDeductionChord();
      setStatus("won");
      const remaining = Math.max(0, maxAttempts - nextGuesses.length);
      const score = (length * 100) + (remaining * 45);
      const xp = 45 + (remaining * 15) + (length - 3) * 20;
      onComplete(xp, score, remaining + 1);
    } else if (nextGuesses.length >= maxAttempts) {
      playWrongTone();
      setStatus("lost");
      onComplete(10, 0, 0);
    } else {
      const exactCount = marks.filter((m) => m === "exact").length;
      if (exactCount > 0) playSuccessBell();
      else playWrongTone();
    }
  }, [status, currentInput, length, secret, guesses, maxAttempts, isAr, onComplete]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== "playing") return;
      if (/^[0-9]$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === "Backspace") {
        removeDigit();
      } else if (e.key === "Enter") {
        e.preventDefault();
        submitGuess();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, appendDigit, removeDigit, submitGuess]);

  const markStyle = (m: MarkState) => {
    if (m === "exact") return "bg-emerald-500/25 border-emerald-400 text-emerald-200";
    if (m === "present") return "bg-amber-500/25 border-amber-400 text-amber-200";
    return "bg-white/[0.04] border-white/10 text-slate-500";
  };

  return (
    <div className="space-y-4">
      {/* Mode selector & Attempts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([3, 4, 5] as CipherDifficulty[]).map((len) => (
            <button
              key={len}
              type="button"
              onClick={() => resetGame(len)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                length === len
                  ? "bg-red-600 border-red-400/60 text-white"
                  : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06]"
              }`}
            >
              {len} {isAr ? "أرقام" : "Digits"}
            </button>
          ))}
        </div>

        <span className="text-xs font-mono text-slate-400 tabular-nums">
          {isAr ? "المحاولات:" : "Tries:"}{" "}
          <strong className="text-white">
            {maxAttempts - guesses.length}/{maxAttempts}
          </strong>
        </span>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-400 bg-[#07090E] border border-white/10 rounded-xl px-3 py-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
          {isAr ? "رقم ومكان صحيح" : "Exact match"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
          {isAr ? "موجود بمكان آخر" : "Wrong spot"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-600" />
          {isAr ? "غير موجود" : "Not in code"}
        </span>
      </div>

      {/* Vault Display */}
      <div className="rounded-2xl bg-[#07090E] border border-white/12 p-4 text-center space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
          {status === "won" ? <Unlock className="w-4 h-4 text-emerald-400" /> : <Lock className="w-4 h-4" />}
          <span>
            {status === "won"
              ? isAr
                ? "تم فتح خزنة الدكتور أغاسا بنجاح!"
                : "Agasa's Vault Unlocked!"
              : status === "lost"
              ? isAr
                ? `انتهت المحاولات — الشفرة كانت ${secret}`
                : `Out of tries — Code was ${secret}`
              : isAr
              ? "خمّن الشفرة السرية (أرقام غير مكررة)"
              : "Crack the secret unique-digit code"}
          </span>
        </div>

        <div className="flex items-center justify-center gap-2" dir="ltr">
          {Array.from({ length }).map((_, idx) => {
            const shown =
              status === "playing"
                ? currentInput[idx] || ""
                : secret[idx] || "";
            return (
              <div
                key={idx}
                className={`w-11 h-12 sm:w-12 sm:h-14 rounded-xl border-2 flex items-center justify-center text-xl font-mono font-extrabold tabular-nums transition-all ${
                  status === "won"
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                    : status === "lost"
                    ? "border-red-500/60 bg-red-500/15 text-red-200"
                    : shown
                    ? "border-amber-400/70 bg-amber-500/10 text-white"
                    : "border-white/15 bg-white/[0.03] text-slate-600"
                }`}
              >
                {shown || "•"}
              </div>
            );
          })}
        </div>

        {notice && <p className="text-[11px] font-semibold text-amber-300">{notice}</p>}
      </div>

      {/* Numeric Keypad (while playing) */}
      {status === "playing" ? (
        <div className="space-y-2" dir="ltr">
          <div className={`grid grid-cols-5 gap-1.5 ${phoneMode ? "sm:gap-2" : "sm:gap-2"}`}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((digit) => {
              const used = currentInput.includes(digit);
              return (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendDigit(digit)}
                  disabled={used}
                  className={`min-h-[44px] rounded-xl border font-mono text-base font-bold transition-all ${
                    used
                      ? "bg-white/[0.02] border-white/5 text-slate-600 cursor-not-allowed"
                      : "bg-[#0D111A] border-white/15 text-white hover:bg-white/[0.09] hover:border-red-500/50 active:scale-95 cursor-pointer"
                  }`}
                >
                  {digit}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={removeDigit}
              className="min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Delete className="w-4 h-4" />
              <span>{isAr ? "حذف" : "Del"}</span>
            </button>
            <button
              type="button"
              onClick={submitGuess}
              className="col-span-2 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{isAr ? "تجربة الشفرة" : "Check Code"}</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => resetGame(length)}
          className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {status === "won" ? <Trophy className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
          <span>{isAr ? "شفرة جديدة" : "New Cipher"}</span>
        </button>
      )}

      {/* Attempt History */}
      {guesses.length > 0 && (
        <div className="space-y-1.5 max-h-44 overflow-y-auto pe-1">
          {guesses.map((entry, rowIdx) => (
            <div
              key={`${entry.digits}-${rowIdx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#07090E] border border-white/[0.07]"
              dir="ltr"
            >
              <span className="text-[11px] font-mono text-slate-500">
                #{guesses.length - rowIdx}
              </span>
              <div className="flex items-center gap-1.5">
                {entry.digits.split("").map((d, i) => (
                  <span
                    key={i}
                    className={`w-8 h-8 rounded-lg border font-mono text-sm font-bold flex items-center justify-center ${markStyle(
                      entry.marks[i]
                    )}`}
                  >
                    {d}
                  </span>
                ))}
              </div>
              <span className="text-[11px] font-mono text-emerald-400">
                {entry.marks.filter((m) => m === "exact").length}✓
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
