import { useMemo } from "react";
import { Episode } from "../types";
import { Language } from "../lib/i18n";
import { BookOpen, Compass, Flame, Layers, Play, Sparkles, X } from "lucide-react";

interface StoryArcGuideModalProps {
  open: boolean;
  onClose: () => void;
  episodes: Episode[];
  language: Language;
  onActivateArc: (arcKey: string) => void;
  onFilterCanonOnly: () => void;
}

interface ArcRoadmapItem {
  arcKey: string;
  chapterNum: string;
  titleAr: string;
  titleEn: string;
  spanAr: string;
  spanEn: string;
  summaryAr: string;
  summaryEn: string;
  importanceAr: string;
  importanceEn: string;
  accent: string;
}

const CONAN_ROADMAP: ArcRoadmapItem[] = [
  {
    arcKey: "black_org",
    chapterNum: "01",
    titleAr: "ملاحقة المنظمة السوداء وعقار APTX",
    titleEn: "Black Organization & APTX 4869",
    spanAr: "حلقات محورية · جين، فيرموث، بوربون، رام",
    spanEn: "Core Story · Gin, Vermouth, Bourbon, Rum",
    summaryAr: "الحلقات الأساسية التي تكشف أسرار عقار التقلص، وظهور آي هايبارا، ومواجهات القطارات السريعة وهوية الرؤساء.",
    summaryEn: "The core manga-canon storyline uncovering APTX 4869, Haibara's escape, Vermouth's secret, and Rum's shadow.",
    importanceAr: "كانون أساسي 100%",
    importanceEn: "100% Essential Canon",
    accent: "border-red-500/40 bg-red-950/20",
  },
  {
    arcKey: "fbi_psb",
    chapterNum: "02",
    titleAr: "تحالف FBI والشرطة السرية اليابانية",
    titleEn: "FBI & Public Security Bureau",
    spanAr: "شويتشي أكاي · جودي · أمورو تورو",
    spanEn: "Shuichi Akai · Jodie · Rei Furuya",
    summaryAr: "العمليات المشتركة والاستخباراتية التي تنسق بين أكاي وأمورو وكونان لتفكيك خلايا المنظمة في طوكيو.",
    summaryEn: "Covert counter-intelligence operations uniting Akai, Amuro, and Conan against Black Org cells.",
    importanceAr: "صدام استخباراتي",
    importanceEn: "Espionage Arc",
    accent: "border-sky-500/40 bg-sky-950/20",
  },
  {
    arcKey: "kaito_kid",
    chapterNum: "03",
    titleAr: "نزالات اللص الطائر كايتو كيد (1412)",
    titleEn: "Kaito Kid Heist Showdowns",
    spanAr: "سرقات مسرحية · خدع بصرية · رسائل مشفرة",
    spanEn: "Illusion Heists · Coded Notices",
    summaryAr: "مواجهات الذكاء والبراعة بين كونان وساحر السطو كايتو كيد لسرقة الجواهر النادرة وإحباط الفخاخ.",
    summaryEn: "High-stakes battles of wits between Conan and phantom thief Kaito Kid over priceless jewels.",
    importanceAr: "حلقات وأفلام خاصة",
    importanceEn: "Rivalry Specials",
    accent: "border-indigo-400/40 bg-indigo-950/20",
  },
  {
    arcKey: "heiji_osaka",
    chapterNum: "04",
    titleAr: "تحقيقات هيجي هاتوري — متحري الغرب",
    titleEn: "Heiji Hattori & Osaka Cases",
    spanAr: "أوساكا · كيوتو · قضايا غرف مغلقة",
    spanEn: "Osaka · Kyoto · Locked-Room Mysteries",
    summaryAr: "شراكة التحقيق الذهبية بين سينشي وهيجي في أصعب جرائم الغرف المغلقة والتاريخ الياباني.",
    summaryEn: "Kudo and Hattori teaming up across Osaka and Kyoto to crack impossible locked-room crimes.",
    importanceAr: "ثنائي الاستنتاج",
    importanceEn: "Twin Detectives",
    accent: "border-emerald-500/40 bg-emerald-950/20",
  },
  {
    arcKey: "detective_boys",
    chapterNum: "05",
    titleAr: "مغامرات فرقة المتحرين الصغار والدكتور أغاسا",
    titleEn: "Detective Boys & Dr. Agasa Expeditions",
    spanAr: "تخييم · كنوز · اختبارات أدوات أغاسا",
    spanEn: "Camping · Treasure Hunts · Gadget Tests",
    summaryAr: "رحلات استكشافية تتحول إلى ألغاز مشوّقة يختبر فيها كونان وأصدقاؤه أحدث اختراعات الدكتور أغاسا.",
    summaryEn: "Field trips turning into sharp puzzles where Conan and friends test Agasa's newest gadgets.",
    importanceAr: "ألغاز ميدانية",
    importanceEn: "Field Mysteries",
    accent: "border-amber-500/40 bg-amber-950/20",
  },
];

export default function StoryArcGuideModal({
  open,
  onClose,
  episodes,
  language,
  onActivateArc,
  onFilterCanonOnly,
}: StoryArcGuideModalProps) {
  const isAr = language === "ar";

  const stats = useMemo(() => {
    const total = episodes.length || 1;
    let canon = 0;
    let specials = 0;
    let filler = 0;
    for (const ep of episodes) {
      if (ep.type === "special") {
        specials += 1;
      } else if (ep.type === "manga" || ep.type === "mixed") {
        canon += 1;
      } else {
        filler += 1;
      }
    }
    return {
      total: episodes.length,
      canon,
      specials,
      filler,
      canonPct: Math.round((canon / total) * 100),
      specialsPct: Math.round((specials / total) * 100),
      fillerPct: Math.round((filler / total) * 100),
    };
  }, [episodes]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-3xl bg-[#090d16] border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/40 text-red-400 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                {isAr ? "دليل القصة والأركات — Canon vs Filler" : "Story Arc & Canon vs Filler Guide"}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {isAr
                  ? "تعرّف على نسبة الحلقات الأساسية وابدأ مشاهدة أي أرك بضغطة واحدة"
                  : "Inspect Canon vs Filler breakdown and launch any major story arc immediately"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Close"}
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Canon vs Specials vs Filler Ratio Breakdown */}
          <div className="rounded-2xl bg-[#07090E] border border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Layers className="w-4 h-4 text-red-400" />
                <span>
                  {isAr
                    ? `توزيع الأرشيف الحالي (${stats.total} حلقة)`
                    : `Archive Breakdown (${stats.total} Episodes)`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onFilterCanonOnly();
                  onClose();
                }}
                className="min-h-[34px] px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>{isAr ? "اعرض حلقات القصة الأساسية فقط" : "Show Canon Episodes Only"}</span>
              </button>
            </div>

            {/* Stacked Visual Bar */}
            <div className="h-3 w-full rounded-full bg-white/5 overflow-hidden flex">
              <div
                style={{ width: `${stats.canonPct}%` }}
                className="bg-red-500 h-full"
                title={`Canon ${stats.canonPct}%`}
              />
              <div
                style={{ width: `${stats.specialsPct}%` }}
                className="bg-amber-400 h-full"
                title={`Specials ${stats.specialsPct}%`}
              />
              <div
                style={{ width: `${stats.fillerPct}%` }}
                className="bg-slate-600 h-full"
                title={`Filler ${stats.fillerPct}%`}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-1">
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5">
                <div className="text-red-400 font-extrabold">
                  {stats.canon} ({stats.canonPct}%)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {isAr ? "قصة أساسية (Canon)" : "Manga Canon"}
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5">
                <div className="text-amber-300 font-extrabold">
                  {stats.specials} ({stats.specialsPct}%)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {isAr ? "حلقات خاصة (Specials)" : "Specials"}
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5">
                <div className="text-slate-300 font-extrabold">
                  {stats.filler} ({stats.fillerPct}%)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {isAr ? "حلقات جانبية (Filler)" : "Anime Original"}
                </div>
              </div>
            </div>
          </div>

          {/* Story Arcs Roadmap */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <BookOpen className="w-4 h-4 text-sky-400" />
              <span>{isAr ? "أبرز أركات القصة — اضغط لفتح قائمة التشغيل" : "Major Story Arcs"}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CONAN_ROADMAP.map((arc) => (
                <div
                  key={arc.arcKey}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${arc.accent}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="font-mono font-bold text-white/80">
                        {arc.chapterNum}. {isAr ? arc.importanceAr : arc.importanceEn}
                      </span>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    </div>
                    <h3 className="text-sm font-bold text-white">
                      {isAr ? arc.titleAr : arc.titleEn}
                    </h3>
                    <div className="text-[11px] text-slate-400">
                      {isAr ? arc.spanAr : arc.spanEn}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isAr ? arc.summaryAr : arc.summaryEn}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onActivateArc(arc.arcKey);
                      onClose();
                    }}
                    className="w-full min-h-[38px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 text-red-400" />
                    <span>{isAr ? "تصفية وتشغيل هذا الأرك" : "Filter & Play This Arc"}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
