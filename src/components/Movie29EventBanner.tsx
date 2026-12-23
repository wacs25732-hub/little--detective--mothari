import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, MessageSquare, Star } from "lucide-react";
import {
  buildMovie29EventUrl,
  fetchMovie29Event,
  getMovie29VoterKey,
  MOVIE29_POSTER_URL,
  Movie29Summary,
} from "../lib/movie29Event";
import { copyTextToClipboard } from "../utils";

interface Movie29EventBannerProps {
  language: "ar" | "en";
  onOpen: () => void;
}

export default function Movie29EventBanner({ language, onOpen }: Movie29EventBannerProps) {
  const isAr = language === "ar";
  const [summary, setSummary] = useState<Movie29Summary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const key = getMovie29VoterKey(null);
    fetchMovie29Event(key)
      .then((res) => {
        if (active) setSummary(res.summary);
      })
      .catch(() => {
        /* silently ignore on banner preview */
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyTextToClipboard(buildMovie29EventUrl());
    if (ok) {
      setCopied(true);
      toast.success(isAr ? "تم نسخ رابط فعالية الفيلم 29!" : "Event link copied!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group relative overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0A101C] hover:border-sky-300/70 transition-colors cursor-pointer"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-l from-sky-900/25 via-[#0A101C]/85 to-red-950/20 pointer-events-none"
      />
      <div className="relative z-10 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl overflow-hidden border border-white/15 shrink-0 bg-[#07090E]">
          <img
            src={MOVIE29_POSTER_URL}
            alt={isAr ? "فعالية تقييم الفيلم 29" : "Movie 29 Rating Event"}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-sky-300 font-semibold">
            <span>{isAr ? "فعالية خاصة" : "Featured Event"}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-300 font-mono">
              {isAr ? "تقييم من 0 إلى 10" : "0–10 Rating"}
            </span>
            {summary && summary.totalRatings > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-amber-300 tabular-nums">
                  <Star className="w-3 h-3 fill-current" />
                  {summary.averageScore.toFixed(1)}/10 ({summary.totalRatings})
                </span>
              </>
            )}
          </div>
          <h2 className="text-base sm:text-xl font-bold text-white leading-snug">
            {isAr
              ? "فعالية تقييم فيلم المحقق كونان 29 ومناقشة آراء الجمهور"
              : "Detective Conan Movie 29 Rating & Opinions Event"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 line-clamp-2">
            {isAr
              ? "قيّم من 0 إلى 10، أضف تقييم القصة والأكشن والشخصيات، صوّت في الاستطلاعات، وشارك برأيك مع رابط مباشر للمشاركة."
              : "Rate from 0 to 10, vote in polls, discuss opinions with spoiler controls, and share the direct event link."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isAr ? "قيّم وناقش الآن" : "Rate & Discuss"}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#07090E] hover:bg-white/10 border border-white/15 text-slate-200 hover:text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ الرابط" : "Copy Link"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
