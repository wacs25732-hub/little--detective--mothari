import { useState, useEffect, useMemo, useCallback } from "react";
import { ConanCharacter, ImageLibraryItem } from "../../types";
import { Language } from "../../lib/i18n";
import { resolveImageKey } from "../../utils";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { Clock, RefreshCw, Sparkles, Trophy } from "lucide-react";

interface MemoryMatchGameProps {
  language: Language;
  characters: ConanCharacter[];
  imageLibrary: ImageLibraryItem[];
  phoneMode?: boolean;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

interface CardItem {
  uid: string;
  pairId: string;
  label: string;
  image: string;
  flipped: boolean;
  matched: boolean;
}

type PairCount = 6 | 8 | 10;

const FALLBACK_SYMBOLS = [
  { id: "fb-1", ar: "النظارة", en: "Glasses", icon: "🕶️" },
  { id: "fb-2", ar: "ربطة العنق", en: "Bowtie", icon: "🎀" },
  { id: "fb-3", ar: "الساعة", en: "Watch", icon: "⌚" },
  { id: "fb-4", ar: "لوح التزلج", en: "Skateboard", icon: "🛹" },
  { id: "fb-5", ar: "كرة القدم", en: "Soccer", icon: "⚽" },
  { id: "fb-6", ar: "شارة التحري", en: "Badge", icon: "🛡️" },
  { id: "fb-7", ar: "العدسة", en: "Magnifier", icon: "🔍" },
  { id: "fb-8", ar: "رسالة كيد", en: "Kid Card", icon: "🃏" },
  { id: "fb-9", ar: "القصر", en: "Mansion", icon: "🏰" },
  { id: "fb-10", ar: "البصمة", en: "Print", icon: "🧬" },
];

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function MemoryMatchGame({
  language,
  characters,
  imageLibrary,
  phoneMode = false,
  onComplete,
}: MemoryMatchGameProps) {
  const isAr = language === "ar";
  const [pairCount, setPairCount] = useState<PairCount>(6);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>([]);

  const sourcePool = useMemo(() => {
    const withImgs = characters
      .map((c) => ({
        id: c.id,
        label: isAr ? c.nameAr : c.nameEn || c.nameAr,
        image: resolveImageKey(c.portraitImage, imageLibrary) || "",
      }))
      .filter((c) => Boolean(c.image));

    if (withImgs.length >= 6) {
      return withImgs.slice(0, 10);
    }
    return [
      ...withImgs,
      ...FALLBACK_SYMBOLS.map((s) => ({
        id: s.id,
        label: isAr ? s.ar : s.en,
        image: "",
      })),
    ];
  }, [characters, imageLibrary, isAr]);

  const createDeck = useCallback(
    (pairs: PairCount): CardItem[] => {
      const safePairs = Math.min(pairs, sourcePool.length);
      const chosen = shuffle(sourcePool).slice(0, safePairs);
      const doubled: CardItem[] = chosen.flatMap((entry) => [
        { uid: `${entry.id}-a`, pairId: entry.id, label: entry.label, image: entry.image, flipped: false, matched: false },
        { uid: `${entry.id}-b`, pairId: entry.id, label: entry.label, image: entry.image, flipped: false, matched: false },
      ]);
      return shuffle(doubled);
    },
    [sourcePool]
  );

  const [cards, setCards] = useState<CardItem[]>(() => createDeck(6));

  const restart = useCallback(
    (nextPairs: PairCount = pairCount) => {
      playConanChime();
      setPairCount(nextPairs);
      setCards(createDeck(nextPairs));
      setMoves(0);
      setSeconds(0);
      setCombo(0);
      setBestCombo(0);
      setLocked(false);
      setWon(false);
      setOpenIds([]);
    },
    [createDeck, pairCount]
  );

  useEffect(() => {
    if (won) return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [won]);

  const handleFlip = (uid: string) => {
    if (locked || won) return;
    const target = cards.find((c) => c.uid === uid);
    if (!target || target.flipped || target.matched) return;
    if (openIds.includes(uid)) return;

    playButtonClick();
    const nextCards = cards.map((c) => (c.uid === uid ? { ...c, flipped: true } : c));
    const nextOpen = [...openIds, uid];
    setCards(nextCards);
    setOpenIds(nextOpen);

    if (nextOpen.length === 2) {
      setMoves((m) => m + 1);
      const [firstId, secondId] = nextOpen;
      const first = nextCards.find((c) => c.uid === firstId);
      const second = nextCards.find((c) => c.uid === secondId);

      if (first && second && first.pairId === second.pairId) {
        playSuccessBell();
        const updatedCombo = combo + 1;
        setCombo(updatedCombo);
        setBestCombo((b) => Math.max(b, updatedCombo));
        const matchedDeck = nextCards.map((c) =>
          c.pairId === first.pairId ? { ...c, matched: true } : c
        );
        setCards(matchedDeck);
        setOpenIds([]);

        if (matchedDeck.every((c) => c.matched)) {
          playDeductionChord();
          setWon(true);
          const totalMoves = moves + 1;
          const score = Math.max(120, pairCount * 140 - totalMoves * 12 + updatedCombo * 30);
          const xp = Math.max(30, pairCount * 8 + updatedCombo * 6);
          onComplete(xp, score, updatedCombo);
        }
      } else {
        setLocked(true);
        setCombo(0);
        playWrongTone();
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) =>
              c.uid === firstId || c.uid === secondId ? { ...c, flipped: false } : c
            )
          );
          setOpenIds([]);
          setLocked(false);
        }, 720);
      }
    }
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const gridCols =
    pairCount === 6
      ? "grid-cols-3 sm:grid-cols-4"
      : pairCount === 8
      ? "grid-cols-4"
      : phoneMode
      ? "grid-cols-4"
      : "grid-cols-5";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([6, 8, 10] as PairCount[]).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => restart(cnt)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                pairCount === cnt
                  ? "bg-red-600 border-red-400/60 text-white"
                  : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06]"
              }`}
            >
              {cnt} {isAr ? "أزواج" : "Pairs"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-slate-300 tabular-nums">
          <span>
            {isAr ? "حركات:" : "Moves:"} <strong className="text-white">{moves}</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <Clock className="w-3.5 h-3.5" />
            {formatTime(seconds)}
          </span>
        </div>
      </div>

      {won && (
        <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/45 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-emerald-400 shrink-0" />
            <div className="text-start">
              <div className="text-sm font-bold text-white">
                {isAr ? "اكتملت مطابقة الأدلة!" : "All Evidence Matched!"}
              </div>
              <div className="text-[11px] text-emerald-200/90 font-mono">
                {moves} {isAr ? "حركة" : "moves"} · {formatTime(seconds)} · {isAr ? "أعلى كومبو" : "Best"} {bestCombo}x
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => restart(pairCount)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? "إعادة اللعب" : "Play Again"}</span>
          </button>
        </div>
      )}

      <div className={`grid gap-2 ${gridCols}`}>
        {cards.map((card) => {
          const revealed = card.flipped || card.matched;
          const fallback = FALLBACK_SYMBOLS.find((f) => f.id === card.pairId);
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleFlip(card.uid)}
              className={`aspect-[4/4.6] rounded-xl border relative overflow-hidden transition-all duration-200 cursor-pointer flex flex-col items-center justify-center p-1 ${
                card.matched
                  ? "bg-emerald-950/45 border-emerald-400/70 scale-[0.98]"
                  : revealed
                  ? "bg-[#111827] border-red-400/70"
                  : "bg-[#07090E] border-white/12 hover:border-red-500/45 hover:bg-white/[0.04] active:scale-95"
              }`}
              aria-label={revealed ? card.label : isAr ? "بطاقة مخفية" : "Hidden card"}
            >
              {revealed ? (
                <>
                  {card.image ? (
                    <img
                      src={card.image}
                      alt={card.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top rounded-lg"
                    />
                  ) : (
                    <span className="text-2xl">{fallback?.icon || "🔎"}</span>
                  )}
                  <span className="absolute inset-x-1 bottom-1 px-1 py-0.5 rounded bg-black/80 text-[10px] font-semibold text-white truncate">
                    {card.label}
                  </span>
                </>
              ) : (
                <Sparkles className="w-5 h-5 text-red-500/60" />
              )}
            </button>
          );
        })}
      </div>

      {!won && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => restart(pairCount)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? "خلط البطاقات من جديد" : "Reshuffle"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
