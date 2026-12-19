import { useState, useCallback } from "react";
import { Language } from "../../lib/i18n";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { Heart, RefreshCw, Sparkles, Trophy } from "lucide-react";

interface WordItem {
  wordAr: string;
  wordEn: string;
  hintAr: string;
  hintEn: string;
  categoryAr: string;
  categoryEn: string;
}

const WORD_BANK: WordItem[] = [
  { wordAr: "كونان", wordEn: "CONAN", hintAr: "المحقق الصغير ذو النظارة", hintEn: "The shrunken detective", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "شينتشي", wordEn: "SHINICHI", hintAr: "الرصاصة الفضية ومحقّق الشرق", hintEn: "Great Detective of the East", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "هايبرا", wordEn: "HAIBARA", hintAr: "شيهو ميانو بعد تقلصها", hintEn: "Former Black Org scientist", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "فيرموث", wordEn: "VERMOUTH", hintAr: "خبيرة التنكر في المنظمة السوداء", hintEn: "Master of disguise in Black Org", categoryAr: "المنظمة", categoryEn: "Black Org" },
  { wordAr: "بوربون", wordEn: "BOURBON", hintAr: "عميل مقهى بوارو والشرطة السرية", hintEn: "Café Poirot waiter & spy", categoryAr: "المنظمة", categoryEn: "Black Org" },
  { wordAr: "هيجي", wordEn: "HEIJI", hintAr: "محقق الغرب القادم من أوساكا", hintEn: "Detective of the West from Osaka", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "اغاسا", wordEn: "AGASA", hintAr: "مخترع ساعة التخدير وربطة العنق", hintEn: "Inventor of Conan's gadgets", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "كوكورو", wordEn: "KOGORO", hintAr: "المحقق النائم الشهير", hintEn: "The Sleeping Detective", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "كايتو", wordEn: "KAITO", hintAr: "اللص النبيل الذي يخاف السمك", hintEn: "Phantom thief scared of fish", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "بيكا", wordEn: "BEIKA", hintAr: "الحي الذي يعيش فيه كونان", hintEn: "District where Conan lives", categoryAr: "مكان", categoryEn: "Location" },
  { wordAr: "بوارو", wordEn: "POIROT", hintAr: "المقهى الواقع أسفل مكتب التحقيقات", hintEn: "Café below Mori Agency", categoryAr: "مكان", categoryEn: "Location" },
  { wordAr: "تيتان", wordEn: "TEITAN", hintAr: "اسم مدرسة شينتشي وران الثانوية", hintEn: "Shinichi and Ran's high school", categoryAr: "مكان", categoryEn: "Location" },
  { wordAr: "اكاي", wordEn: "AKAI", hintAr: "قناص مكتب التحقيقات الفيدرالي FBI", hintEn: "Elite FBI sniper", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "سوبارو", wordEn: "SUBARU", hintAr: "الضيف المقيم في منزل عائلة كودو", hintEn: "Resident at the Kudo house", categoryAr: "شخصية", categoryEn: "Character" },
  { wordAr: "راي", wordEn: "REI", hintAr: "الاسم الحقيقي لتورو أمورو", hintEn: "Toru Amuro's real first name", categoryAr: "شخصية", categoryEn: "Character" },
];

const AR_LETTERS = [
  "ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص",
  "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي",
];

const EN_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const MAX_WRONG = 6;

function normalizeAr(ch: string): string {
  return ch.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
}

function pickRandomWord(exclude?: string): WordItem {
  const pool = WORD_BANK.filter((w) => w.wordEn !== exclude);
  return pool[Math.floor(Math.random() * pool.length)] || WORD_BANK[0];
}

interface WordGuessGameProps {
  language: Language;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

export default function WordGuessGame({ language, onComplete }: WordGuessGameProps) {
  const isAr = language === "ar";
  const [target, setTarget] = useState<WordItem>(() => pickRandomWord());
  const [guessed, setGuessed] = useState<string[]>([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [roundStatus, setRoundStatus] = useState<"playing" | "won" | "lost">("playing");

  const secretWord = isAr ? normalizeAr(target.wordAr) : target.wordEn.toUpperCase();
  const letters = isAr ? AR_LETTERS : EN_LETTERS;

  const isSolved = secretWord.split("").every((ch) => ch === " " || guessed.includes(ch));

  const nextWord = useCallback(() => {
    playConanChime();
    setTarget((prev) => pickRandomWord(prev.wordEn));
    setGuessed([]);
    setWrongCount(0);
    setRoundStatus("playing");
  }, []);

  const pressLetter = (ch: string) => {
    if (roundStatus !== "playing" || guessed.includes(ch)) return;
    const nextGuessed = [...guessed, ch];
    setGuessed(nextGuessed);

    if (secretWord.includes(ch)) {
      playSuccessBell();
      const solvedNow = secretWord.split("").every((c) => c === " " || nextGuessed.includes(c));
      if (solvedNow) {
        playDeductionChord();
        setRoundStatus("won");
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        const left = Math.max(0, MAX_WRONG - wrongCount);
        onComplete(35 + left * 8, 120 + left * 30 + nextStreak * 15, nextStreak);
      }
    } else {
      playButtonClick();
      const nextWrong = wrongCount + 1;
      setWrongCount(nextWrong);
      if (nextWrong >= MAX_WRONG) {
        playWrongTone();
        setRoundStatus("lost");
        setStreak(0);
        onComplete(5, 0, 0);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Info */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/35 text-red-300 font-bold">
          {isAr ? target.categoryAr : target.categoryEn}
        </span>

        <div className="flex items-center gap-1" aria-label={isAr ? "المحاولات المتبقية" : "Lives left"}>
          {Array.from({ length: MAX_WRONG }).map((_, i) => (
            <Heart
              key={i}
              className={`w-4 h-4 transition-all ${
                i < MAX_WRONG - wrongCount ? "text-red-500 fill-red-500" : "text-slate-700"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Hint Card */}
      <div className="p-4 rounded-2xl bg-[#07090E] border border-white/12 text-center space-y-4">
        <div className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isAr ? target.hintAr : target.hintEn}</span>
        </div>

        {/* Letter Tiles */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {secretWord.split("").map((ch, i) => {
            const show = roundStatus !== "playing" || guessed.includes(ch);
            return (
              <div
                key={i}
                className={`w-10 h-11 sm:w-11 sm:h-12 rounded-xl border-2 flex items-center justify-center text-lg sm:text-xl font-bold transition-all ${
                  roundStatus === "won"
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                    : roundStatus === "lost" && !guessed.includes(ch)
                    ? "border-red-500/60 bg-red-500/15 text-red-200"
                    : show
                    ? "border-amber-400/70 bg-amber-500/10 text-white"
                    : "border-white/20 bg-white/[0.03] text-transparent"
                }`}
              >
                {show ? ch : "•"}
              </div>
            );
          })}
        </div>

        {roundStatus !== "playing" && (
          <div className="space-y-3 pt-1">
            <div className={`text-xs font-bold ${isSolved || roundStatus === "won" ? "text-emerald-400" : "text-red-400"}`}>
              {roundStatus === "won"
                ? isAr
                  ? `أحسنت! سلسلة انتصاراتك: ${streak}`
                  : `Solved! Win streak: ${streak}`
                : isAr
                ? `الكلمة كانت: ${target.wordAr}`
                : `The word was: ${target.wordEn}`}
            </div>
            <button
              type="button"
              onClick={nextWord}
              className="px-5 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {roundStatus === "won" ? <Trophy className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
              <span>{isAr ? "كلمة جديدة" : "Next Word"}</span>
            </button>
          </div>
        )}
      </div>

      {/* On-Screen Keyboard */}
      <div className="grid grid-cols-7 gap-1.5">
        {letters.map((ch) => {
          const used = guessed.includes(ch);
          const hit = used && secretWord.includes(ch);
          const miss = used && !secretWord.includes(ch);
          return (
            <button
              key={ch}
              type="button"
              disabled={used || roundStatus !== "playing"}
              onClick={() => pressLetter(ch)}
              className={`min-h-[40px] rounded-lg border text-sm font-bold transition-all ${
                hit
                  ? "bg-emerald-600/25 border-emerald-400/60 text-emerald-200 cursor-default"
                  : miss
                  ? "bg-white/[0.02] border-white/5 text-slate-600 opacity-45 cursor-default"
                  : "bg-[#0D111A] border-white/15 text-white hover:border-red-500/50 hover:bg-white/[0.08] active:scale-95 cursor-pointer"
              }`}
            >
              {ch}
            </button>
          );
        })}
      </div>
    </div>
  );
}
