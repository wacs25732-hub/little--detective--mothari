import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Episode } from "../types";
import { Language } from "../lib/i18n";
import { playButtonClick, playSuccessBell } from "../lib/conanSfx";
import {
  buildReleaseForecast,
  computeCountdown,
  DEFAULT_FORECAST_OVERRIDES,
  downloadReleaseCalendarIcs,
  ForecastMode,
  loadForecastOverrides,
  ReleaseForecastOverrides,
  resetForecastOverrides,
  saveForecastOverrides,
} from "../lib/releaseForecast";
import {
  BookOpen,
  Calendar,
  CalendarPlus,
  Clapperboard,
  Clock,
  RotateCcw,
  SlidersHorizontal,
  Tv,
} from "lucide-react";

interface ReleaseForecastSectionProps {
  episodes: Episode[];
  movies: Episode[];
  language: Language;
  phoneMode?: boolean;
  onJumpToManga?: () => void;
  onJumpToEpisodes?: () => void;
}

function CountdownUnit({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl bg-[#07090E] border border-white/10 py-2 px-1">
      <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-white leading-none">
        {String(value).padStart(2, "0")}
      </span>
      <span className="text-[10px] text-slate-400 mt-1">{label}</span>
    </div>
  );
}

export default function ReleaseForecastSection({
  episodes,
  movies,
  language,
  phoneMode = false,
  onJumpToManga,
  onJumpToEpisodes,
}: ReleaseForecastSectionProps) {
  const isAr = language === "ar";
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [overrides, setOverrides] = useState<ReleaseForecastOverrides>(() =>
    loadForecastOverrides()
  );
  const [editingSchedule, setEditingSchedule] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const forecast = useMemo(
    () => buildReleaseForecast(episodes, movies, overrides, nowMs),
    [episodes, movies, overrides, nowMs]
  );

  const mangaCountdown = useMemo(
    () => computeCountdown(forecast.nextMangaDate.getTime(), nowMs),
    [forecast.nextMangaDate, nowMs]
  );

  const episodeCountdown = useMemo(
    () => computeCountdown(forecast.nextEpisodeDate.getTime(), nowMs),
    [forecast.nextEpisodeDate, nowMs]
  );

  const formatDate = (date: Date) => {
    try {
      return new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
    } catch {
      return date.toISOString().slice(0, 10);
    }
  };

  const formatTimeLocal = (date: Date) => {
    try {
      return new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
    } catch {
      return "";
    }
  };

  const updateOverrides = (partial: Partial<ReleaseForecastOverrides>) => {
    setOverrides((prev) => {
      const next = { ...prev, ...partial };
      saveForecastOverrides(next);
      return next;
    });
  };

  const handleReset = () => {
    playButtonClick();
    const fresh = resetForecastOverrides();
    setOverrides(fresh);
    toast.success(
      isAr ? "تمت استعادة الجدول التلقائي" : "Restored automatic broadcast schedule"
    );
  };

  const isCustomized =
    overrides.mangaMode !== DEFAULT_FORECAST_OVERRIDES.mangaMode ||
    overrides.episodeMode !== DEFAULT_FORECAST_OVERRIDES.episodeMode ||
    overrides.mangaNextNumber !== null ||
    overrides.episodeNextNumber !== null ||
    Boolean(overrides.customNoteAr || overrides.customNoteEn);

  const daysUntilMovie = Math.max(
    1,
    Math.ceil((forecast.nextMovieDate.getTime() - nowMs) / (1000 * 60 * 60 * 24))
  );

  return (
    <section
      aria-label={isAr ? "توقعات نزول المانجا والحلقات" : "Manga & Episode Release Forecast"}
      className="rounded-2xl glass-surface border border-white/12 p-4 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Calendar className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              {isAr
                ? "جدول الصدور المتوقع بتوقيت جهازك"
                : "Projected Release Schedule (Local Time)"}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white mt-1">
            {isAr
              ? "توقعات مواعيد نزول المانجا والحلقات"
              : "Manga & Episode Release Forecast"}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCustomized && (
            <button
              type="button"
              onClick={handleReset}
              className="glass-btn min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>{isAr ? "الجدول التلقائي" : "Auto Reset"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              playButtonClick();
              setEditingSchedule((v) => !v);
            }}
            aria-expanded={editingSchedule}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              editingSchedule ? "glass-btn-active text-white" : "glass-btn text-slate-200 hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-red-400" />
            <span>{isAr ? "ضبط التوقع" : "Calibrate"}</span>
          </button>
        </div>
      </div>

      {/* Custom Note Banner (if user added a hiatus or break note) */}
      {(isAr ? overrides.customNoteAr : overrides.customNoteEn) && (
        <div className="rounded-xl bg-amber-950/25 border border-amber-400/30 px-4 py-2.5 text-xs text-amber-200">
          {isAr ? overrides.customNoteAr : overrides.customNoteEn}
        </div>
      )}

      {/* Optional Calibration Controls Drawer */}
      {editingSchedule && (
        <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Manga Calibration */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>{isAr ? "إعدادات توقع المانجا (File)" : "Manga File Forecast"}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { key: "regular", ar: "منتظم", en: "Weekly" },
                    { key: "break", ar: "استراحة", en: "Hiatus" },
                    { key: "custom", ar: "تاريخ مخصص", en: "Custom" },
                  ] as Array<{ key: ForecastMode; ar: string; en: string }>
                ).map((opt) => (
                  <button
                    key={`m-mode-${opt.key}`}
                    type="button"
                    onClick={() => updateOverrides({ mangaMode: opt.key })}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                      overrides.mangaMode === opt.key
                        ? "bg-amber-500/20 border-amber-400/60 text-amber-200"
                        : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    {isAr ? opt.ar : opt.en}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    {isAr ? "رقم الفصل القادم" : "Next File #"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={overrides.mangaNextNumber ?? forecast.nextMangaFileNumber}
                    onChange={(e) =>
                      updateOverrides({
                        mangaNextNumber: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-3 py-1.5 text-xs font-mono tabular-nums text-white outline-none focus:border-amber-400"
                  />
                </div>
                {overrides.mangaMode === "break" ? (
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      {isAr ? "أسابيع التوقف" : "Break Weeks"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={overrides.mangaBreakWeeks}
                      onChange={(e) =>
                        updateOverrides({
                          mangaBreakWeeks: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-3 py-1.5 text-xs font-mono tabular-nums text-white outline-none focus:border-amber-400"
                    />
                  </div>
                ) : overrides.mangaMode === "custom" ? (
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      {isAr ? "التاريخ المتوقع" : "Target Date"}
                    </label>
                    <input
                      type="date"
                      value={overrides.mangaCustomDate}
                      onChange={(e) => updateOverrides({ mangaCustomDate: e.target.value })}
                      className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-amber-400"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-1.5 text-[11px] text-slate-500">
                    {isAr ? "كل أربعاء (Shonen Sunday)" : "Every Wednesday JST"}
                  </div>
                )}
              </div>
            </div>

            {/* Episode Calibration */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-red-400" />
                <span>{isAr ? "إعدادات توقع الحلقة القادمة" : "Episode Forecast"}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { key: "regular", ar: "أسبوعي", en: "Weekly" },
                    { key: "break", ar: "تأجيل", en: "Delayed" },
                    { key: "custom", ar: "تاريخ مخصص", en: "Custom" },
                  ] as Array<{ key: ForecastMode; ar: string; en: string }>
                ).map((opt) => (
                  <button
                    key={`ep-mode-${opt.key}`}
                    type="button"
                    onClick={() => updateOverrides({ episodeMode: opt.key })}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                      overrides.episodeMode === opt.key
                        ? "bg-red-500/20 border-red-400/60 text-red-200"
                        : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    {isAr ? opt.ar : opt.en}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    {isAr ? "رقم الحلقة القادمة" : "Next Episode #"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={overrides.episodeNextNumber ?? forecast.nextEpisodeNumber}
                    onChange={(e) =>
                      updateOverrides({
                        episodeNextNumber: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-3 py-1.5 text-xs font-mono tabular-nums text-white outline-none focus:border-red-400"
                  />
                </div>
                {overrides.episodeMode === "break" ? (
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      {isAr ? "أسابيع التأجيل" : "Delay Weeks"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={overrides.episodeBreakWeeks}
                      onChange={(e) =>
                        updateOverrides({
                          episodeBreakWeeks: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-3 py-1.5 text-xs font-mono tabular-nums text-white outline-none focus:border-red-400"
                    />
                  </div>
                ) : overrides.episodeMode === "custom" ? (
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      {isAr ? "التاريخ المتوقع" : "Target Date"}
                    </label>
                    <input
                      type="date"
                      value={overrides.episodeCustomDate}
                      onChange={(e) => updateOverrides({ episodeCustomDate: e.target.value })}
                      className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-red-400"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-1.5 text-[11px] text-slate-500">
                    {isAr ? "كل سبت 18:00 بتوقيت اليابان" : "Every Saturday 18:00 JST"}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-slate-400 block mb-1">
              {isAr ? "ملاحظة التحديث (اختياري — مثل سبب التوقف)" : "Optional Forecast Note"}
            </label>
            <input
              type="text"
              value={isAr ? overrides.customNoteAr : overrides.customNoteEn}
              onChange={(e) =>
                updateOverrides(
                  isAr ? { customNoteAr: e.target.value } : { customNoteEn: e.target.value }
                )
              }
              placeholder={
                isAr
                  ? "مثال: إجازة مجلة شونين صنداي أو حلقة خاصة بساعة كاملة..."
                  : "Example: Magazine break or 1-hour television special..."
              }
              className="w-full rounded-lg bg-[#0D111A] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-red-400"
            />
          </div>
        </div>
      )}

      {/* Dual Forecast Panels: Next Manga File + Next Anime Episode */}
      <div className={`grid gap-4 ${phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"}`}>
        {/* 1. Manga Chapter Forecast */}
        <div className="rounded-xl bg-[#090D16] border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>{isAr ? "فصل المانجا القادم" : "Next Manga Chapter"}</span>
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-bold">
                FILE {forecast.nextMangaFileNumber}
              </span>
            </div>

            <div className="text-sm sm:text-base font-bold text-white">
              {formatDate(forecast.nextMangaDate)}
              {formatTimeLocal(forecast.nextMangaDate) && (
                <span className="text-xs font-mono font-normal text-slate-400 ms-2 tabular-nums">
                  {formatTimeLocal(forecast.nextMangaDate)}
                </span>
              )}
            </div>

            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
              <span>{isAr ? forecast.mangaStatusAr : forecast.mangaStatusEn}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isAr
                  ? "ترجمة الفصول تتبع الصدور الياباني بـ 12–24 ساعة"
                  : "Translation typically follows JST drop by 12–24h"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <CountdownUnit value={mangaCountdown.days} label={isAr ? "يوم" : "Days"} />
            <CountdownUnit value={mangaCountdown.hours} label={isAr ? "ساعة" : "Hrs"} />
            <CountdownUnit value={mangaCountdown.minutes} label={isAr ? "دقيقة" : "Min"} />
            <CountdownUnit value={mangaCountdown.seconds} label={isAr ? "ثانية" : "Sec"} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                playSuccessBell();
                downloadReleaseCalendarIcs({
                  title: isAr
                    ? `توقع صدور مانجا كونان — الملف ${forecast.nextMangaFileNumber}`
                    : `Detective Conan Manga FILE ${forecast.nextMangaFileNumber} Forecast`,
                  description: isAr ? forecast.mangaStatusAr : forecast.mangaStatusEn,
                  startDate: forecast.nextMangaDate,
                  filename: `conan-manga-file-${forecast.nextMangaFileNumber}.ics`,
                });
                toast.success(isAr ? "تم تنزيل تذكير التقويم" : "Calendar reminder downloaded");
              }}
              className="glass-btn min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-amber-400" />
              <span>{isAr ? "أضف للتقويم" : "Add to Calendar"}</span>
            </button>

            {onJumpToManga && (
              <button
                type="button"
                onClick={onJumpToManga}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
              >
                {isAr ? "فتح قارئ المانجا" : "Open Manga Reader"}
              </button>
            )}
          </div>
        </div>

        {/* 2. Anime Episode Forecast */}
        <div className="rounded-xl bg-[#090D16] border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-400">
                <Tv className="w-4 h-4 shrink-0" />
                <span>{isAr ? "الحلقة القادمة (الأنمي)" : "Next Anime Episode"}</span>
              </span>
              <span className="font-mono tabular-nums text-red-400 font-bold">
                {isAr ? `الحلقة ${forecast.nextEpisodeNumber}` : `EP ${forecast.nextEpisodeNumber}`}
              </span>
            </div>

            <div className="text-sm sm:text-base font-bold text-white">
              {formatDate(forecast.nextEpisodeDate)}
              {formatTimeLocal(forecast.nextEpisodeDate) && (
                <span className="text-xs font-mono font-normal text-slate-400 ms-2 tabular-nums">
                  {formatTimeLocal(forecast.nextEpisodeDate)}
                </span>
              )}
            </div>

            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
              <span>{isAr ? forecast.episodeStatusAr : forecast.episodeStatusEn}</span>
              <span aria-hidden="true">·</span>
              <span>{isAr ? forecast.episodeLikelihoodAr : forecast.episodeLikelihoodEn}</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <CountdownUnit value={episodeCountdown.days} label={isAr ? "يوم" : "Days"} />
            <CountdownUnit value={episodeCountdown.hours} label={isAr ? "ساعة" : "Hrs"} />
            <CountdownUnit value={episodeCountdown.minutes} label={isAr ? "دقيقة" : "Min"} />
            <CountdownUnit value={episodeCountdown.seconds} label={isAr ? "ثانية" : "Sec"} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                playSuccessBell();
                downloadReleaseCalendarIcs({
                  title: isAr
                    ? `توقع عرض حلقة المحقق كونان ${forecast.nextEpisodeNumber}`
                    : `Detective Conan Episode ${forecast.nextEpisodeNumber} Broadcast`,
                  description: isAr ? forecast.episodeStatusAr : forecast.episodeStatusEn,
                  startDate: forecast.nextEpisodeDate,
                  filename: `conan-episode-${forecast.nextEpisodeNumber}.ics`,
                });
                toast.success(isAr ? "تم تنزيل تذكير التقويم" : "Calendar reminder downloaded");
              }}
              className="glass-btn min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-red-400" />
              <span>{isAr ? "أضف للتقويم" : "Add to Calendar"}</span>
            </button>

            {onJumpToEpisodes && (
              <button
                type="button"
                onClick={onJumpToEpisodes}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-red-300 hover:text-red-200 cursor-pointer whitespace-nowrap"
              >
                {isAr ? "أرشيف الحلقات" : "Episodes Archive"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Upcoming 4-Release Schedule Strip + Annual Movie Horizon */}
      <div className="pt-2 border-t border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
            <Clock className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>{isAr ? "الجدول القريب المتوقع" : "Upcoming Forecast Timeline"}</span>
          </div>

          <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-300">
            <Clapperboard className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              {isAr
                ? `الفيلم #${forecast.nextMovieNumber}: ${formatDate(forecast.nextMovieDate)} (متبقي ${daysUntilMovie} يوم)`
                : `Movie #${forecast.nextMovieNumber}: ${formatDate(forecast.nextMovieDate)} (${daysUntilMovie}d)`}
            </span>
          </div>
        </div>

        <div className="divide-y divide-white/[0.07] rounded-xl bg-[#07090E] border border-white/10">
          {forecast.upcomingTimeline.map((slot) => (
            <div
              key={`${slot.kind}-${slot.labelNumber}`}
              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`font-mono font-bold tabular-nums shrink-0 ${
                    slot.kind === "manga" ? "text-amber-300" : "text-red-400"
                  }`}
                >
                  {slot.labelNumber}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-300 truncate">
                  {isAr ? slot.noteAr : slot.noteEn}
                </span>
              </div>
              <span className="font-mono tabular-nums text-slate-400 shrink-0">
                {formatDate(slot.date)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
