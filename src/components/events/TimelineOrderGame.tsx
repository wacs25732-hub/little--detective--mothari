import { useState, useCallback } from "react";
import { Language } from "../../lib/i18n";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playWrongTone,
} from "../../lib/conanSfx";
import { ArrowDown, ArrowUp, CheckCircle2, RefreshCw, Trophy, XCircle } from "lucide-react";

interface TimelineEvent {
  id: string;
  labelAr: string;
  labelEn: string;
  order: number; // 1 = earliest, 4 = latest
  eraHintAr: string;
  eraHintEn: string;
}

interface TimelineRound {
  titleAr: string;
  titleEn: string;
  events: TimelineEvent[];
}

const TIMELINE_ROUNDS: TimelineRound[] = [
  {
    titleAr: "بداية رحلة المحقق كونان",
    titleEn: "The Beginning of Detective Conan",
    events: [
      { id: "a1", order: 1, labelAr: "قضية الأفعوانية في مدينة الألعاب وتقلص شينتشي", labelEn: "Roller Coaster Murder Case & shrinking", eraHintAr: "الحلقة 1", eraHintEn: "Ep 1" },
      { id: "a2", order: 2, labelAr: "اختراع ساعة التخدير وربطة العنق والانتقال لمنزل موري", labelEn: "Gadgets invented & moving into Mori Agency", eraHintAr: "الحلقات الأولى", eraHintEn: "Early Eps" },
      { id: "a3", order: 3, labelAr: "ظهور هيجي هاتوري لأول مرة في تحدي مع شينتشي", labelEn: "Heiji Hattori debuts & discovers Conan's secret", eraHintAr: "الحلقة 48–58", eraHintEn: "Ep 48–58" },
      { id: "a4", order: 4, labelAr: "ظهور شيهو ميانو (هايبرا آي) الهاربة من المنظمة", labelEn: "Ai Haibara escapes the Black Org", eraHintAr: "الحلقة 129", eraHintEn: "Ep 129" },
    ],
  },
  {
    titleAr: "أحداث المنظمة السوداء ومكتب FBI",
    titleEn: "Black Organization & FBI Arc",
    events: [
      { id: "b1", order: 1, labelAr: "ظهور جودي وشيويشي أكاي في طوكيو", labelEn: "Jodie & Shuichi Akai appear in Tokyo", eraHintAr: "بداية الصراع", eraHintEn: "Early Arc" },
      { id: "b2", order: 2, labelAr: "ليلة البدر ومواجهة فيرموث مع جودي وهايبرا", labelEn: "Full Moon confrontation with Vermouth", eraHintAr: "الحلقة 345", eraHintEn: "Ep 345" },
      { id: "b3", order: 3, labelAr: "اصطدام الأحمر والأسود وخطة أكاي السرية مع كير", labelEn: "Clash of Red & Black (Kir / Akai plan)", eraHintAr: "الحلقات 491–504", eraHintEn: "Ep 491–504" },
      { id: "b4", order: 4, labelAr: "ظهور سوبارو أوكيا وانتقاله لمنزل شينتشي", labelEn: "Subaru Okiya moves into Kudo house", eraHintAr: "الحلقة 509", eraHintEn: "Ep 509" },
    ],
  },
  {
    titleAr: "سلسلة أفلام المحقق كونان (من الأقدم للأحدث)",
    titleEn: "Classic Conan Movies (Oldest to Newest)",
    events: [
      { id: "c1", order: 1, labelAr: "العد التنازلي لناطحة السحاب (الفيلم 1)", labelEn: "The Time-Bombed Skyscraper (Movie 1)", eraHintAr: "1997", eraHintEn: "1997" },
      { id: "c2", order: 2, labelAr: "الهدف الرابع عشر (الفيلم 2)", labelEn: "The Fourteenth Target (Movie 2)", eraHintAr: "1998", eraHintEn: "1998" },
      { id: "c3", order: 3, labelAr: "شبح شارع بيكر (الفيلم 6)", labelEn: "The Phantom of Baker Street (Movie 6)", eraHintAr: "2002", eraHintEn: "2002" },
      { id: "c4", order: 4, labelAr: "الكابوس الأشد سواداً (الفيلم 20)", labelEn: "The Darkest Nightmare (Movie 20)", eraHintAr: "2016", eraHintEn: "2016" },
    ],
  },
  {
    titleAr: "قصة بوربون والقطار الغامض",
    titleEn: "Bourbon & Mystery Train Arc",
    events: [
      { id: "d1", order: 1, labelAr: "ظهور تورو أمورو كمتدرب عند كوغورو موري", labelEn: "Toru Amuro becomes Kogoro's apprentice", eraHintAr: "الحلقة 667", eraHintEn: "Ep 667" },
      { id: "d2", order: 2, labelAr: "حادثة القطار الغامض والكمين ضد هايبرا", labelEn: "Mystery Train ambush targeting Haibara", eraHintAr: "الحلقات 701–704", eraHintEn: "Ep 701–704" },
      { id: "d3", order: 3, labelAr: "مواجهة القرمزي وكشف حقيقة سوبارو أوكيا", labelEn: "Scarlet Showdown & Subaru reveal", eraHintAr: "الحلقات 779–783", eraHintEn: "Ep 779–783" },
      { id: "d4", order: 4, labelAr: "بدء التحقيق في هوية زعيم المنظمة وRUM", labelEn: "Investigation shifts to RUM's identity", eraHintAr: "ما بعد القرمزي", eraHintEn: "Post-Scarlet" },
    ],
  },
  {
    titleAr: "أحدث قمم أفلام المحقق كونان",
    titleEn: "Recent Detective Conan Movies",
    events: [
      { id: "e1", order: 1, labelAr: "الجلاد زيرو (الفيلم 22)", labelEn: "Zero the Enforcer (Movie 22)", eraHintAr: "2018", eraHintEn: "2018" },
      { id: "e2", order: 2, labelAr: "الرصاصة القرمزية (الفيلم 24)", labelEn: "The Scarlet Bullet (Movie 24)", eraHintAr: "2021", eraHintEn: "2021" },
      { id: "e3", order: 3, labelAr: "عروس الهالوين (الفيلم 25)", labelEn: "The Bride of Halloween (Movie 25)", eraHintAr: "2022", eraHintEn: "2022" },
      { id: "e4", order: 4, labelAr: "الغواصة الحديدية السوداء (الفيلم 26)", labelEn: "Black Iron Submarine (Movie 26)", eraHintAr: "2023", eraHintEn: "2023" },
    ],
  },
];

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface TimelineOrderGameProps {
  language: Language;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

export default function TimelineOrderGame({ language, onComplete }: TimelineOrderGameProps) {
  const isAr = language === "ar";
  const [roundIndex, setRoundIndex] = useState(0);
  const [items, setItems] = useState<TimelineEvent[]>(() => shuffle(TIMELINE_ROUNDS[0].events));
  const [checked, setChecked] = useState(false);
  const [perfectCount, setPerfectCount] = useState(0);

  const currentRound = TIMELINE_ROUNDS[roundIndex % TIMELINE_ROUNDS.length];

  const move = (idx: number, delta: -1 | 1) => {
    if (checked) return;
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    playButtonClick();
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };

  const checkOrder = () => {
    setChecked(true);
    const correctSlots = items.filter((ev, i) => ev.order === i + 1).length;
    if (correctSlots === items.length) {
      playDeductionChord();
      setPerfectCount((p) => p + 1);
      onComplete(60, 200, perfectCount + 1);
    } else {
      playWrongTone();
      onComplete(15 + correctSlots * 5, correctSlots * 35, 0);
    }
  };

  const nextRound = useCallback(() => {
    playConanChime();
    const nextIdx = (roundIndex + 1) % TIMELINE_ROUNDS.length;
    setRoundIndex(nextIdx);
    setItems(shuffle(TIMELINE_ROUNDS[nextIdx].events));
    setChecked(false);
  }, [roundIndex]);

  const correctCount = checked ? items.filter((ev, i) => ev.order === i + 1).length : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">
            {isAr ? currentRound.titleAr : currentRound.titleEn}
          </h3>
          <p className="text-[11px] text-slate-400">
            {isAr
              ? "رتّب الأحداث من الأقدم (1) إلى الأحدث (4)"
              : "Arrange events from earliest (1) to latest (4)"}
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
          {roundIndex + 1}/{TIMELINE_ROUNDS.length}
        </span>
      </div>

      <div className="space-y-2">
        {items.map((ev, idx) => {
          const isExact = checked && ev.order === idx + 1;
          const isWrong = checked && ev.order !== idx + 1;
          return (
            <div
              key={ev.id}
              className={`p-3 rounded-xl border flex items-center gap-3 transition-all ${
                isExact
                  ? "bg-emerald-950/35 border-emerald-400/60"
                  : isWrong
                  ? "bg-red-950/35 border-red-400/60"
                  : "bg-[#07090E] border-white/12"
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                  isExact
                    ? "bg-emerald-500 text-white"
                    : isWrong
                    ? "bg-red-500 text-white"
                    : "bg-white/10 text-slate-200"
                }`}
              >
                {idx + 1}
              </span>

              <div className="flex-1 min-w-0 text-start">
                <p className="text-xs font-bold text-white leading-snug">
                  {isAr ? ev.labelAr : ev.labelEn}
                </p>
                {checked && (
                  <p className="text-[10px] font-mono text-slate-300 mt-0.5">
                    {isAr ? ev.eraHintAr : ev.eraHintEn} · ({isAr ? "الترتيب الصحيح:" : "Correct:"} #{ev.order})
                  </p>
                )}
              </div>

              {checked ? (
                isExact ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                )
              ) : (
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    aria-label={isAr ? "تحريك للأعلى" : "Move up"}
                    className="w-8 h-7 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-25 flex items-center justify-center text-slate-200 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, 1)}
                    aria-label={isAr ? "تحريك للأسفل" : "Move down"}
                    className="w-8 h-7 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-25 flex items-center justify-center text-slate-200 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!checked ? (
        <button
          type="button"
          onClick={checkOrder}
          className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{isAr ? "تحقق من الترتيب الزمني" : "Check Order"}</span>
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <span
            className={`text-xs font-bold ${
              correctCount === items.length ? "text-emerald-400" : "text-amber-300"
            }`}
          >
            {correctCount === items.length
              ? isAr
                ? "ترتيب مثالي! +60 نقطة خبرة"
                : "Perfect order! +60 XP"
              : isAr
              ? `أصبت في ${correctCount} من ${items.length}`
              : `${correctCount} of ${items.length} correct`}
          </span>
          <button
            type="button"
            onClick={nextRound}
            className="px-5 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {correctCount === items.length ? <Trophy className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
            <span>{isAr ? "قضية تالية" : "Next Case"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
