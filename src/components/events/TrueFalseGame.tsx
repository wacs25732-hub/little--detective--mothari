import { useState, useEffect, useCallback } from "react";
import { Language } from "../../lib/i18n";
import {
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { CheckCircle2, Clock, Flame, RefreshCw, Trophy, XCircle } from "lucide-react";

interface TrueFalseItem {
  statementAr: string;
  statementEn: string;
  answer: boolean;
  factAr: string;
  factEn: string;
}

const TRUE_FALSE_BANK: TrueFalseItem[] = [
  {
    statementAr: "تقلّص جسد شينتشي كودو بسبب عقار APTX 4869 الذي صنعه البروفيسور أغاسا.",
    statementEn: "Shinichi Kudo shrunk because of APTX 4869 invented by Professor Agasa.",
    answer: false,
    factAr: "صنعته شيهو ميانو (هايبرا آي) لصالح المنظمة السوداء، وليس أغاسا.",
    factEn: "It was created by Shiho Miyano (Ai Haibara) for the Black Organization.",
  },
  {
    statementAr: "اسم مدرسة شينتشي وران الثانوية هو ثانوية تيتان.",
    statementEn: "Shinichi and Ran attend Teitan High School.",
    answer: true,
    factAr: "صحيح! وكلمة Teitan مقتبسة من كلمة 'محقق' (Tantei) بقلب مقاطعها.",
    factEn: "True! 'Teitan' is a play on 'Tantei' (detective).",
  },
  {
    statementAr: "كايتو كيد هو في الحقيقة ابن عم شينتشي كودو بالدم.",
    statementEn: "Kaito Kid is actually Shinichi Kudo's biological cousin.",
    answer: false,
    factAr: "ليسا أولاد عم، لكن والديهما (يوساكو وتويتشي) كانا خصمين وأشقاءً في الروايات المتأخرة كشف غوشو عن صلة بينهما؛ في الأصل المعتقد الشائع أنهما فقط متشابهان. (انتظر: في فيلم 27 كُشف أن يوساكو وتويتشي أخوان توأمان!)",
    factEn: "In Movie 27 it was revealed Yusaku and Toichi are twin brothers — making them cousins!",
  },
  {
    statementAr: "مفتاح الأمان الرئيسي لسيارة شينتشي أو ساعة التخدير هو اختراع دكتور أغاسا.",
    statementEn: "The stun-gun wristwatch used by Conan was invented by Professor Agasa.",
    answer: true,
    factAr: "صحيح! كما اخترع له ربطة العنق المغيّرة للصوت والحذاء المعزز للطاقة.",
    factEn: "True! Agasa also made the voice-changing bowtie and power-enhancing shoes.",
  },
  {
    statementAr: "العميل شويتشي أكاي يستخدم حالياً الاسم المستعار سوبارو أوكيا.",
    statementEn: "FBI agent Shuichi Akai currently lives under the disguise Subaru Okiya.",
    answer: true,
    factAr: "صحيح! يسكن في منزل عائلة كودو لحماية هايبرا آي ومراقبة التحركات.",
    factEn: "True! He resides at the Kudo house to watch over Ai Haibara.",
  },
  {
    statementAr: "تورو أمورو (بوربون) يعمل في مقهى بوارو أسفل مكتب كوغورو موري.",
    statementEn: "Toru Amuro (Bourbon) works at Café Poirot underneath Kogoro Mori's agency.",
    answer: true,
    factAr: "صحيح! وهو أيضاً عميل سري في الشرطة الأمنية اليابانية (ري فورويا).",
    factEn: "True! He is also Rei Furuya of Japan's Public Security Bureau.",
  },
  {
    statementAr: "هيجي هاتوري هو محقق شرق اليابان المشهور في طوكيو.",
    statementEn: "Heiji Hattori is known as the Great Detective of the East from Tokyo.",
    answer: false,
    factAr: "هيجي هو «محقق الغرب» من أوساكا، بينما شينتشي هو «محقق الشرق».",
    factEn: "Heiji is the Detective of the West (Osaka), while Shinichi is from the East (Tokyo).",
  },
  {
    statementAr: "عبارة بوابة الهوية السرية لزعيم المنظمة السوداء هي أغنية «الأطفال السبعة» (Nanatsu no Ko).",
    statementEn: "The Boss's phone number melody is the children's song 'Nanatsu no Ko'.",
    answer: true,
    factAr: "صحيح! والرقم هو #969#6261 المرتبط بأغنية الغربان السبعة.",
    factEn: "True! The dial tones #969#6261 play 'Seven Children'.",
  },
  {
    statementAr: "شخصية فيرموث تُلقّب بالرصاصة الفضية من قبل زعيم المنظمة.",
    statementEn: "Vermouth is nicknamed the 'Silver Bullet' by the Boss.",
    answer: false,
    factAr: "«الرصاصة الفضية» هو لقب أكاي ولاحقاً كونان؛ أما شعار فيرموث فهو «السر يجعل المرأة أجمل».",
    factEn: "'Silver Bullet' refers to Akai and Conan; Vermouth's catchphrase is 'A secret makes a woman woman'.",
  },
  {
    statementAr: "يوساكو كودو والد شينتشي كاتب روايات بوليسية عالمي الشهير.",
    statementEn: "Yusaku Kudo, Shinichi's father, is a famous mystery novelist.",
    answer: true,
    factAr: "صحيح! وهو مؤلف سلسلة روايات «بارون الليل» الشهيرة.",
    factEn: "True! He authored the famous Night Baron series.",
  },
  {
    statementAr: "رقم الحلقات في أرشيف المحقق كونان لم يتجاوز 500 حلقة بعد.",
    statementEn: "Detective Conan has fewer than 500 anime episodes.",
    answer: false,
    factAr: "تجاوز الأنمي أكثر من 1100 حلقة وما زال مستمراً منذ عام 1996.",
    factEn: "The anime has aired over 1,100 episodes since 1996.",
  },
  {
    statementAr: "كايتو كيد يخاف من الأسماك بشكل فكاهي في القصة.",
    statementEn: "Kaito Kid has a comical fear of fish.",
    answer: true,
    factAr: "صحيح! هذا أحد أشهر أسرار ونقاط ضعف كايتو كيد.",
    factEn: "True! Fish are famously one of Kaito Kid's phobias.",
  },
  {
    statementAr: "العميلة كير (ميزوناشي رينا) هي في الحقيقة عميلة في وكالة المخابرات المركزية CIA.",
    statementEn: "Kir (Rena Mizunashi) is actually an undercover CIA agent.",
    answer: true,
    factAr: "صحيح! اسمها الحقيقي هيديمي هوندو.",
    factEn: "True! Her real name is Hidemi Hondo.",
  },
  {
    statementAr: "أول ظهور لهايبرا آي (شيهو ميانو) كان في الحلقة الأولى من الأنمي.",
    statementEn: "Ai Haibara made her first appearance in Episode 1 of the anime.",
    answer: false,
    factAr: "ظهرت لأول مرة في الحلقة 129 (الفتاة التي أتت من المنظمة السوداء).",
    factEn: "She debuted in Episode 129 ('The Girl from the Black Organization').",
  },
  {
    statementAr: "يستطيع كونان تقليد صوت أي شخص بمجرد لف القرص خلف ربطة العنق.",
    statementEn: "Conan can imitate anyone's voice by adjusting the dial on his bowtie.",
    answer: true,
    factAr: "صحيح! ويُعد الصوت رقم 59 هو صوت كوغورو موري.",
    factEn: "True! Dial setting #59 is famously Kogoro Mori's voice.",
  },
  {
    statementAr: "يُجيد شينتشي كودو الغناء بشكل رائع ومثالي تماماً.",
    statementEn: "Shinichi Kudo is known to be an extraordinary, pitch-perfect singer.",
    answer: false,
    factAr: "شينتشي سيّء جداً في الغناء ونشاز النغمة، رغم أنه يمتلك أذناً موسيقية حادة لتمييز الترددات!",
    factEn: "He is famously tone-deaf when singing, despite having sharp pitch recognition!",
  },
];

// Exclude the ambiguous cousin question cleanly so every item is 100% indisputable.
const SAFE_BANK = TRUE_FALSE_BANK.filter(
  (item) => !item.statementEn.includes("biological cousin")
);

function pickRound(count = 8): TrueFalseItem[] {
  const arr = [...SAFE_BANK];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}

interface TrueFalseGameProps {
  language: Language;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

const QUESTION_TIMER = 12;

export default function TrueFalseGame({ language, onComplete }: TrueFalseGameProps) {
  const isAr = language === "ar";
  const [items, setItems] = useState<TrueFalseItem[]>(() => pickRound(8));
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIMER);
  const [finished, setFinished] = useState(false);

  const current = items[idx];
  const answered = picked !== null || timedOut;

  const restart = useCallback(() => {
    playConanChime();
    setItems(pickRound(8));
    setIdx(0);
    setPicked(null);
    setTimedOut(false);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setTimeLeft(QUESTION_TIMER);
    setFinished(false);
  }, []);

  const answerChoice = useCallback(
    (choice: boolean | null) => {
      if (answered || finished || !current) return;
      if (choice === null) {
        setTimedOut(true);
        setStreak(0);
        playWrongTone();
        return;
      }
      setPicked(choice);
      if (choice === current.answer) {
        playSuccessBell();
        setScore((s) => s + 1);
        setStreak((prev) => {
          const next = prev + 1;
          setMaxStreak((ms) => Math.max(ms, next));
          return next;
        });
      } else {
        playWrongTone();
        setStreak(0);
      }
    },
    [answered, finished, current]
  );

  useEffect(() => {
    if (finished || answered) return;
    if (timeLeft <= 0) {
      answerChoice(null);
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [finished, answered, timeLeft, answerChoice]);

  const next = () => {
    if (idx + 1 >= items.length) {
      playDeductionChord();
      setFinished(true);
      onComplete(score * 15 + 10, score * 100 + maxStreak * 25, maxStreak);
      return;
    }
    playConanChime();
    setIdx((i) => i + 1);
    setPicked(null);
    setTimedOut(false);
    setTimeLeft(QUESTION_TIMER);
  };

  if (finished) {
    const pct = Math.round((score / items.length) * 100);
    return (
      <div className="py-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <div className="text-3xl font-bold font-mono text-white tabular-nums">
            {score} / {items.length}
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {pct}% · {isAr ? "أعلى سلسلة:" : "Best Streak:"} {maxStreak}
          </p>
        </div>
        <button
          type="button"
          onClick={restart}
          className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isAr ? "جولة حقائق جديدة" : "Play Again"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <span className="text-slate-400">
          {idx + 1} / {items.length}
        </span>
        <div className="flex items-center gap-2.5">
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
              <Flame className="w-3.5 h-3.5" />
              {streak}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${
              timeLeft <= 4
                ? "bg-red-500/20 border-red-500/50 text-red-300"
                : "bg-white/5 border-white/10 text-slate-200"
            }`}
          >
            <Clock className="w-3 h-3" />
            {timeLeft}s
          </span>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className={`h-full transition-all duration-1000 linear ${
            timeLeft <= 4 ? "bg-red-500" : timeLeft <= 7 ? "bg-amber-400" : "bg-emerald-400"
          }`}
          style={{ width: `${(timeLeft / QUESTION_TIMER) * 100}%` }}
        />
      </div>

      <div className="p-5 rounded-2xl bg-[#07090E] border border-white/12 text-center min-h-[120px] flex items-center justify-center">
        <h3 className="text-sm sm:text-base font-bold text-white leading-relaxed">
          {isAr ? current.statementAr : current.statementEn}
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[true, false].map((val) => {
          const isChosen = picked === val;
          const isRight = answered && val === current.answer;
          const isWrong = answered && isChosen && val !== current.answer;
          return (
            <button
              key={String(val)}
              type="button"
              disabled={answered}
              onClick={() => answerChoice(val)}
              className={`min-h-[56px] rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-all ${
                isRight
                  ? "bg-emerald-600/25 border-emerald-400 text-emerald-100"
                  : isWrong
                  ? "bg-red-600/25 border-red-400 text-red-100"
                  : answered
                  ? "bg-[#07090E] border-white/5 text-slate-500"
                  : val
                  ? "bg-emerald-600/12 border-emerald-500/40 text-emerald-200 hover:bg-emerald-600/22 cursor-pointer active:scale-95"
                  : "bg-red-600/12 border-red-500/40 text-red-200 hover:bg-red-600/22 cursor-pointer active:scale-95"
              }`}
            >
              {val ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              <span>{val ? (isAr ? "صحيح" : "True") : isAr ? "خطأ" : "False"}</span>
            </button>
          );
        })}
      </div>

      {answered && (
        <div
          className={`p-4 rounded-xl border space-y-3 ${
            picked === current.answer
              ? "bg-emerald-950/30 border-emerald-500/35"
              : "bg-red-950/30 border-red-500/35"
          }`}
        >
          <p className="text-xs text-slate-200 leading-relaxed">
            {timedOut ? (isAr ? "انتهى الوقت! " : "Time's up! ") : ""}
            {isAr ? current.factAr : current.factEn}
          </p>
          <button
            type="button"
            onClick={next}
            className="w-full min-h-[42px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
          >
            {idx + 1 < items.length
              ? isAr
                ? "المعلومة التالية"
                : "Next Fact"
              : isAr
              ? "عرض النتيجة"
              : "View Results"}
          </button>
        </div>
      )}
    </div>
  );
}
