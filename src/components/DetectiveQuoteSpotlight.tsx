import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Language } from "../lib/i18n";
import { playButtonClick, playSuccessBell } from "../lib/conanSfx";
import { ArrowLeft, ArrowRight, Check, Copy, Quote, Shuffle, UserCheck } from "lucide-react";

interface DetectiveQuote {
  id: string;
  characterId: string;
  speakerAr: string;
  speakerEn: string;
  contextAr: string;
  contextEn: string;
  textAr: string;
  textEn: string;
}

const DETECTIVE_QUOTES: DetectiveQuote[] = [
  {
    id: "q1",
    characterId: "conan-edogawa",
    speakerAr: "كونان إيدوغاوا / سينشي كودو",
    speakerEn: "Conan Edogawa / Shinichi Kudo",
    contextAr: "المبدأ الذهبي للتحقيق",
    contextEn: "The Golden Rule of Deduction",
    textAr: "هناك حقيقة واحدة دائماً لا تتغير، مهما تعددت الأدلة وتضاربت الشهادات!",
    textEn: "There is always only one truth, no matter how tangled the testimonies appear.",
  },
  {
    id: "q2",
    characterId: "ai-haibara",
    speakerAr: "آي هايبارا (شيهو ميانو)",
    speakerEn: "Ai Haibara (Shiho Miyano)",
    contextAr: "عن مواجهة القدر",
    contextEn: "On Facing Reality",
    textAr: "الناس لا يستطيعون إرجاع عقارب الزمن إلى الوراء؛ إذا أجبرتها على العودة بالقوة، فسينكسر العقرب.",
    textEn: "Time cannot be turned back; if you force it, the gears will shatter.",
  },
  {
    id: "q3",
    characterId: "conan-edogawa",
    speakerAr: "سينشي كودو",
    speakerEn: "Shinichi Kudo",
    contextAr: "عندما يغيب المنطق",
    contextEn: "When Logic Speaks",
    textAr: "بمجرد أن تستبعد المستحيل، فإن ما يتبقى — مهما بدا غير قابل للتصديق — لا بد أن يكون هو الحقيقة.",
    textEn: "Once you eliminate the impossible, whatever remains, however improbable, must be the truth.",
  },
  {
    id: "q4",
    characterId: "vermouth",
    speakerAr: "فيرموث",
    speakerEn: "Vermouth",
    contextAr: "الرسالة الغامضة",
    contextEn: "The Cryptic Maxim",
    textAr: "السرّ هو ما يصنع غموض المرأة، ولكن أحياناً... يمكن لرصاصة فضية واحدة أن تخترق كل الأسرار.",
    textEn: "A secret makes a woman woman — yet sometimes a single Silver Bullet pierces everything.",
  },
  {
    id: "q5",
    characterId: "heiji-hattori",
    speakerAr: "هيجي هاتوري",
    speakerEn: "Heiji Hattori",
    contextAr: "أخلاق المحقق",
    contextEn: "Detective's Honor",
    textAr: "الحياة ليست لغزاً نجمع منه النقاط؛ من يدفع إنساناً للانتحار أو الجريمة لا يملك أي عذر.",
    textEn: "Murder isn't a scoreboard — there is never a noble reason to take someone's life.",
  },
  {
    id: "q6",
    characterId: "shuichi-akai",
    speakerAr: "شويتشي أكاي",
    speakerEn: "Shuichi Akai",
    contextAr: "في مواجهة المنظمة",
    contextEn: "Confronting the Organization",
    textAr: "الخوف من الموت أسوأ من الموت نفسه؛ الهدوء في اللحظة الحاسمة هو سلاح القناص الحقيقي.",
    textEn: "Fear of death is worse than death itself; composure under pressure decides the shot.",
  },
  {
    id: "q7",
    characterId: "kaito-kid",
    speakerAr: "كايتو كيد (1412)",
    speakerEn: "Kaito Kid (1412)",
    contextAr: "عرض السطو المسرحي",
    contextEn: "Under the Spotlight",
    textAr: "الساحر الحقيقي لا يكشف خدعته أبداً؛ لكن المحقق الجيد يرى الخيط المخفي قبل سقوط الستار.",
    textEn: "A true phantom thief never reveals the trick, yet a sharp detective sees the hidden wire.",
  },
  {
    id: "q8",
    characterId: "ran-mouri",
    speakerAr: "ران موري",
    speakerEn: "Ran Mouri",
    contextAr: "الشجاعة والأمل",
    contextEn: "Courage & Hope",
    textAr: "الشجاعة كلمة نبيلة تمنحنا القوة لفعل الصواب، ولا ينبغي أبداً استخدامها كعذر للأذى.",
    textEn: "Courage is a word of justice that gives strength to do right, never an excuse to hurt.",
  },
];

interface DetectiveQuoteSpotlightProps {
  language: Language;
  onSelectCharacter?: (characterId: string) => void;
}

export default function DetectiveQuoteSpotlight({
  language,
  onSelectCharacter,
}: DetectiveQuoteSpotlightProps) {
  const isAr = language === "ar";
  const [quoteIndex, setQuoteIndex] = useState(() => {
    const dayOfYear = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
    return dayOfYear % DETECTIVE_QUOTES.length;
  });
  const [copied, setCopied] = useState(false);

  const current = useMemo(() => DETECTIVE_QUOTES[quoteIndex % DETECTIVE_QUOTES.length], [quoteIndex]);

  const stepQuote = (delta: number) => {
    playButtonClick();
    setQuoteIndex((prev) => (prev + delta + DETECTIVE_QUOTES.length) % DETECTIVE_QUOTES.length);
  };

  const randomQuote = () => {
    playButtonClick();
    if (DETECTIVE_QUOTES.length <= 1) return;
    let next = quoteIndex;
    while (next === quoteIndex) {
      next = Math.floor(Math.random() * DETECTIVE_QUOTES.length);
    }
    setQuoteIndex(next);
  };

  const handleCopy = async () => {
    const line = `"${isAr ? current.textAr : current.textEn}" — ${
      isAr ? current.speakerAr : current.speakerEn
    }`;
    try {
      await navigator.clipboard.writeText(line);
      playSuccessBell();
      setCopied(true);
      toast.success(isAr ? "تم نسخ الاقتباس" : "Quote copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(isAr ? "تعذر نسخ الاقتباس" : "Could not copy quote");
    }
  };

  return (
    <section
      aria-label={isAr ? "اقتباس المحقق اليومي" : "Daily Detective Quote"}
      className="rounded-2xl bg-gradient-to-br from-[#0e1424] via-[#090d18] to-[#07090e] border border-white/12 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Quote className="w-4 h-4 text-red-400 shrink-0" />
          <span className="font-bold text-white">
            {isAr ? "اقتباس المحقق اليومي" : "Daily Case Quote"}
          </span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="text-slate-400">
            {isAr ? current.contextAr : current.contextEn}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepQuote(-1)}
            aria-label={isAr ? "الاقتباس السابق" : "Previous quote"}
            className="min-w-[34px] min-h-[34px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={randomQuote}
            aria-label={isAr ? "اقتباس عشوائي" : "Random quote"}
            title={isAr ? "اقتباس عشوائي" : "Random quote"}
            className="min-w-[34px] min-h-[34px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepQuote(1)}
            aria-label={isAr ? "الاقتباس التالي" : "Next quote"}
            className="min-w-[34px] min-h-[34px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <blockquote className="py-3.5 text-sm sm:text-base font-medium text-slate-100 leading-relaxed">
        "{isAr ? current.textAr : current.textEn}"
      </blockquote>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-xs font-bold text-amber-300">
          — {isAr ? current.speakerAr : current.speakerEn}
        </span>

        <div className="flex items-center gap-2">
          {onSelectCharacter && (
            <button
              type="button"
              onClick={() => onSelectCharacter(current.characterId)}
              className="min-h-[34px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-red-400" />
              <span>{isAr ? "ملف الشخصية" : "Dossier"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[34px] px-3 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-500/35 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ" : "Copy"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
