import { ArrowLeft, ArrowRight, CheckCircle2, Layers, Play } from "lucide-react";
import { Language } from "../lib/i18n";

interface ConanWorksHubProps {
  language: Language;
  phoneMode: boolean;
  episodeCount: number;
  watchedCount: number;
  seasonCount: number;
  title?: string;
  description?: string;
  poster?: string;
  yearsLabel?: string;
  onOpenAnimeEpisodes: () => void;
}

const DEFAULT_CONAN_ANIME_POSTER = "/assets/aistudio/image_4d22f24a.png";

export default function ConanWorksHub({
  language,
  phoneMode,
  episodeCount,
  watchedCount,
  seasonCount,
  title,
  description,
  poster,
  yearsLabel,
  onOpenAnimeEpisodes,
}: ConanWorksHubProps) {
  const isAr = language === "ar";
  const resolvedTitle =
    (title || "").trim() || (isAr ? "أنمي كونان" : "Detective Conan Anime");
  const resolvedDescription =
    (description || "").trim() ||
    (isAr
      ? "السلسلة الأساسية الكاملة للمحقق كونان — رحلة شينتشي كودو في حل أخطر القضايا ومواجهة المنظمة السوداء. ادخل الآن لتصفح جميع الحلقات، المواسم، والأركات المختارة."
      : "The complete flagship Detective Conan anime series following Shinichi Kudo as he solves intricate mysteries and confronts the Black Organization.");
  const resolvedPoster = (poster || "").trim() || DEFAULT_CONAN_ANIME_POSTER;
  const resolvedYears =
    (yearsLabel || "").trim() || (isAr ? "1996 – مستمر" : "1996 – Ongoing");
  const progressPct =
    episodeCount > 0 ? Math.min(100, Math.round((watchedCount / episodeCount) * 100)) : 0;
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <section
      aria-label={isAr ? "الأعمال الكونانية" : "Conan Works"}
      className="section-enter space-y-6"
    >
      {/* Section Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-white/[0.08] pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-red-400 shrink-0" />
            <h2 className="text-2xl font-bold text-white">
              {isAr ? "الأعمال الكونانية" : "Conan Works"}
            </h2>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            {isAr
              ? "اختر العمل الكوناني للدخول مباشرة إلى قائمة الحلقات والمشاهدة."
              : "Choose a Conan title to browse and watch all episodes."}
          </p>
        </div>

        <span className="text-xs font-mono tabular-nums text-slate-400">
          {isAr ? "1 عمل متاح" : "1 work available"}
        </span>
      </div>

      {/* Featured Clickable Work Card: Detective Conan Anime */}
      <button
        type="button"
        data-sfx="deduction"
        onClick={onOpenAnimeEpisodes}
        className={`group w-full text-start glass-surface border border-white/12 hover:border-red-500/60 rounded-2xl overflow-hidden transition-all duration-300 cursor-pointer focus:outline-none focus:ring-2 focus:ring-red-500/60 ${
          phoneMode
            ? "flex flex-col"
            : "grid grid-cols-1 md:grid-cols-[270px_1fr] lg:grid-cols-[290px_1fr]"
        }`}
      >
        {/* Crisp 3:4 Vertical Poster */}
        <div className="relative aspect-[3/4] w-full bg-[#090D16] overflow-hidden shrink-0">
          <img
            src={resolvedPoster}
            alt={resolvedTitle}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

          {/* Hover Play Affordance */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none bg-black/25">
            <span className="w-14 h-14 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-xl">
              <Play className="w-6 h-6 fill-current" />
            </span>
          </div>

          {progressPct > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/70 pointer-events-none">
              <div
                className={`h-full transition-all duration-500 ${
                  progressPct >= 100 ? "bg-emerald-500" : "bg-red-500"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Details & Entry CTA */}
        <div
          className={`flex flex-col justify-between gap-6 ${
            phoneMode ? "p-5" : "p-7 lg:p-9"
          }`}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
              <span className="font-sans font-semibold text-red-400">
                {isAr ? "الأعمال الكونانية" : "Conan Works"}
              </span>
              <span aria-hidden="true">·</span>
              <span>{resolvedYears}</span>
              {seasonCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAr ? `${seasonCount} مواسم` : `${seasonCount} seasons`}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {isAr ? `${episodeCount} حلقة` : `${episodeCount} episodes`}
              </span>
            </div>

            <div>
              <h3
                className={`font-bold text-white group-hover:text-red-400 transition-colors ${
                  phoneMode ? "text-2xl" : "text-3xl lg:text-4xl"
                }`}
              >
                {resolvedTitle}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed mt-3 max-w-2xl">
                {resolvedDescription}
              </p>
            </div>

            {/* Clean unboxed stats line */}
            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <div>
                <span className="block text-[11px] text-slate-400">
                  {isAr ? "عدد الحلقات" : "Episodes"}
                </span>
                <span className="font-mono font-bold text-white tabular-nums text-lg">
                  {episodeCount}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-400">
                  {isAr ? "تمت مشاهدتها" : "Watched"}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-emerald-400 tabular-nums text-lg">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{watchedCount}</span>
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-400">
                  {isAr ? "نسبة الإنجاز" : "Progress"}
                </span>
                <span className="font-mono font-bold text-white tabular-nums text-lg">
                  {progressPct}%
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <span className="glass-btn-active inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl text-sm font-bold text-white">
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{isAr ? "الدخول إلى الحلقات" : "Open Episodes"}</span>
              <ArrowIcon className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:-translate-x-0.5 ltr:group-hover:translate-x-0.5" />
            </span>

            <span className="text-xs text-slate-400">
              {isAr
                ? "اضغط على البطاقة لفتح جميع حلقات الأنمي"
                : "Click anywhere on the card to browse all episodes"}
            </span>
          </div>
        </div>
      </button>
    </section>
  );
}
