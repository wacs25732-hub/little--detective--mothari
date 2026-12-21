import { Episode } from "../types";
import { safeStorageGetJson, safeStorageSetJson } from "./storage";

export type ForecastMode = "regular" | "break" | "custom";

export interface ReleaseForecastOverrides {
  mangaMode: ForecastMode;
  mangaBreakWeeks: number;
  mangaNextNumber: number | null;
  mangaCustomDate: string; // YYYY-MM-DD
  episodeMode: ForecastMode;
  episodeBreakWeeks: number;
  episodeNextNumber: number | null;
  episodeCustomDate: string; // YYYY-MM-DD
  customNoteAr: string;
  customNoteEn: string;
}

const FORECAST_PREFS_KEY = "conan_release_forecast_prefs_v1";

export const DEFAULT_FORECAST_OVERRIDES: ReleaseForecastOverrides = {
  mangaMode: "regular",
  mangaBreakWeeks: 2,
  mangaNextNumber: null,
  mangaCustomDate: "",
  episodeMode: "regular",
  episodeBreakWeeks: 1,
  episodeNextNumber: null,
  episodeCustomDate: "",
  customNoteAr: "",
  customNoteEn: "",
};

export function loadForecastOverrides(): ReleaseForecastOverrides {
  const saved = safeStorageGetJson<Partial<ReleaseForecastOverrides>>(FORECAST_PREFS_KEY, {});
  return {
    ...DEFAULT_FORECAST_OVERRIDES,
    ...saved,
    mangaBreakWeeks: Math.min(12, Math.max(1, Number(saved.mangaBreakWeeks) || 2)),
    episodeBreakWeeks: Math.min(8, Math.max(1, Number(saved.episodeBreakWeeks) || 1)),
  };
}

export function saveForecastOverrides(next: ReleaseForecastOverrides): void {
  safeStorageSetJson(FORECAST_PREFS_KEY, next);
}

export function resetForecastOverrides(): ReleaseForecastOverrides {
  saveForecastOverrides(DEFAULT_FORECAST_OVERRIDES);
  return DEFAULT_FORECAST_OVERRIDES;
}

/**
 * Compute next occurrence of a target weekday in Tokyo time (JST = UTC+9).
 * weekday: 0=Sun ... 3=Wed ... 6=Sat
 */
function getNextTokyoSlot(
  nowMs: number,
  targetWeekdayJst: number,
  hourJst: number,
  minuteJst: number,
  extraWeeks = 0
): Date {
  const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
  const nowJst = new Date(nowMs + JST_OFFSET_MS);

  const curWeekday = nowJst.getUTCDay();
  let daysAhead = (targetWeekdayJst - curWeekday + 7) % 7;

  const candidateJstMs = Date.UTC(
    nowJst.getUTCFullYear(),
    nowJst.getUTCMonth(),
    nowJst.getUTCDate() + daysAhead,
    hourJst,
    minuteJst,
    0,
    0
  );

  let utcMs = candidateJstMs - JST_OFFSET_MS;
  if (utcMs <= nowMs) {
    utcMs += 7 * 24 * 60 * 60 * 1000;
  }
  if (extraWeeks > 0) {
    utcMs += extraWeeks * 7 * 24 * 60 * 60 * 1000;
  }
  return new Date(utcMs);
}

function parseCustomJstDate(dateStr: string, hourJst: number, minuteJst: number): Date | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
  return new Date(Date.UTC(y, m - 1, d, hourJst, minuteJst, 0, 0) - JST_OFFSET_MS);
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isDueNow: boolean;
}

export function computeCountdown(targetMs: number, nowMs: number): CountdownParts {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isDueNow: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, isDueNow: false };
}

export interface UpcomingSlotItem {
  index: number;
  labelNumber: string;
  date: Date;
  kind: "manga" | "episode";
  noteAr: string;
  noteEn: string;
}

export interface ReleaseForecastSummary {
  nextMangaDate: Date;
  nextMangaFileNumber: number;
  mangaStatusAr: string;
  mangaStatusEn: string;
  mangaConfidence: "weekly" | "break" | "pinned";

  nextEpisodeDate: Date;
  nextEpisodeNumber: number;
  episodeStatusAr: string;
  episodeStatusEn: string;
  episodeLikelihoodAr: string;
  episodeLikelihoodEn: string;
  episodeConfidence: "weekly" | "break" | "pinned";

  nextMovieDate: Date;
  nextMovieNumber: number;

  catalogCanonShare: number;
  upcomingTimeline: UpcomingSlotItem[];
}

export function buildReleaseForecast(
  episodes: Episode[],
  movies: Episode[],
  overrides: ReleaseForecastOverrides,
  nowMs: number = Date.now()
): ReleaseForecastSummary {
  // Analyze catalog for latest episode number, canon vs filler cadence, and latest movie
  let maxCatalogEpisode = 0;
  let latestEpReleaseMs = 0;
  let canonCount = 0;
  let fillerCount = 0;

  for (const ep of episodes) {
    if (ep.episodeNumber > maxCatalogEpisode) {
      maxCatalogEpisode = ep.episodeNumber;
    }
    if (ep.releaseDate) {
      const parsed = Date.parse(ep.releaseDate);
      if (!Number.isNaN(parsed) && parsed > latestEpReleaseMs) {
        latestEpReleaseMs = parsed;
      }
    }
    if (ep.type === "manga" || ep.type === "mixed") {
      canonCount += 1;
    } else if (ep.type === "filler" || ep.type === "anime_original") {
      fillerCount += 1;
    }
  }

  let maxCatalogMovie = 27;
  for (const m of movies) {
    if (m.episodeNumber > maxCatalogMovie) {
      maxCatalogMovie = m.episodeNumber;
    }
  }

  // Real-world Detective Conan reference baseline (late 2026: ~Ep 1185+, Manga File ~1165+, Movie 29/30)
  const yearsSince2024 = Math.max(0, (nowMs - Date.UTC(2024, 0, 1)) / (365.25 * 86400 * 1000));
  const estimatedRealWorldEp = 1110 + Math.floor(yearsSince2024 * 38);
  const autoNextEpisodeNum =
    overrides.episodeNextNumber && overrides.episodeNextNumber > 0
      ? overrides.episodeNextNumber
      : Math.max(maxCatalogEpisode + 1, estimatedRealWorldEp);

  // Manga File estimation (~30 files/year with magazine breaks)
  const estimatedRealWorldFile = 1123 + Math.floor(yearsSince2024 * 24);
  const autoNextMangaNum =
    overrides.mangaNextNumber && overrides.mangaNextNumber > 0
      ? overrides.mangaNextNumber
      : estimatedRealWorldFile;

  // Weekly Shonen Sunday hits shelves every Wednesday 00:00 JST
  const mangaExtraWeeks =
    overrides.mangaMode === "break" ? Math.max(1, overrides.mangaBreakWeeks) : 0;
  const parsedCustomManga =
    overrides.mangaMode === "custom"
      ? parseCustomJstDate(overrides.mangaCustomDate, 0, 0)
      : null;
  const nextMangaDate =
    parsedCustomManga || getNextTokyoSlot(nowMs, 3, 0, 0, mangaExtraWeeks);

  const mangaConfidence: "weekly" | "break" | "pinned" = parsedCustomManga
    ? "pinned"
    : overrides.mangaMode === "break"
    ? "break"
    : "weekly";

  const mangaStatusAr =
    mangaConfidence === "pinned"
      ? "موعد محدد يدوياً"
      : mangaConfidence === "break"
      ? `توقف مؤقت (${overrides.mangaBreakWeeks} أسابيع)`
      : "دورة Weekly Shonen Sunday (الأربعاء)";
  const mangaStatusEn =
    mangaConfidence === "pinned"
      ? "Custom Pinned Date"
      : mangaConfidence === "break"
      ? `Hiatus Window (${overrides.mangaBreakWeeks}w)`
      : "Weekly Shonen Sunday (Wed JST)";

  // Detective Conan Anime airs every Saturday 18:00 JST on YTV/NTV
  const episodeExtraWeeks =
    overrides.episodeMode === "break" ? Math.max(1, overrides.episodeBreakWeeks) : 0;
  const parsedCustomEp =
    overrides.episodeMode === "custom"
      ? parseCustomJstDate(overrides.episodeCustomDate, 18, 0)
      : null;
  const nextEpisodeDate =
    parsedCustomEp || getNextTokyoSlot(nowMs, 6, 18, 0, episodeExtraWeeks);

  const episodeConfidence: "weekly" | "break" | "pinned" = parsedCustomEp
    ? "pinned"
    : overrides.episodeMode === "break"
    ? "break"
    : "weekly";

  const episodeStatusAr =
    episodeConfidence === "pinned"
      ? "موعد بث محدد يدوياً"
      : episodeConfidence === "break"
      ? `تأجيل بث (${overrides.episodeBreakWeeks} أسابيع)`
      : "البث الأسبوعي · السبت 18:00 بتوقيت طوكيو";
  const episodeStatusEn =
    episodeConfidence === "pinned"
      ? "Custom Air Date"
      : episodeConfidence === "break"
      ? `Broadcast Break (${overrides.episodeBreakWeeks}w)`
      : "Weekly Slot · Sat 18:00 JST (YTV/NTV)";

  const typedTotal = canonCount + fillerCount;
  const catalogCanonShare =
    typedTotal > 0 ? Math.round((canonCount / typedTotal) * 100) : 58;

  // Likelihood note based on catalog ratio + weekly cadence
  const isLikelyCanonSlot = autoNextEpisodeNum % 4 === 0 || catalogCanonShare >= 65;
  const episodeLikelihoodAr = isLikelyCanonSlot
    ? "احتمال مرتفع لحلقة مقتبسة من المانجا (Canon) أو قضية من جزأين"
    : "ضمن دورة البث الأسبوعية (قضية أصلية أو إعادة عرض محسّنة)";
  const episodeLikelihoodEn = isLikelyCanonSlot
    ? "High likelihood of Manga Canon or 2-part mystery case"
    : "Standard weekly broadcast rotation (Anime Original / Canon mix)";

  // Annual Detective Conan Film premiere window (mid-April Friday in Japan)
  const nowDate = new Date(nowMs);
  let targetMovieYear = nowDate.getUTCFullYear();
  const thisYearApril = new Date(Date.UTC(targetMovieYear, 3, 17, 0, 0, 0));
  if (nowMs > thisYearApril.getTime()) {
    targetMovieYear += 1;
  }
  // Find 2nd/3rd Friday of April (usually April 12–18)
  const apr12 = new Date(Date.UTC(targetMovieYear, 3, 12, 0, 0, 0));
  const aprDay = apr12.getUTCDay();
  const daysToFri = (5 - aprDay + 7) % 7;
  const nextMovieDate = new Date(Date.UTC(targetMovieYear, 3, 12 + daysToFri, 0, 0, 0));
  const nextMovieNumber = Math.max(maxCatalogMovie + 1, targetMovieYear - 1997);

  // Build upcoming 4-step merged timeline (next 2 episodes + next 2 manga releases)
  const timelineSlots: UpcomingSlotItem[] = [
    {
      index: 0,
      labelNumber: `FILE ${autoNextMangaNum}`,
      date: nextMangaDate,
      kind: "manga",
      noteAr:
        mangaConfidence === "break"
          ? "عودة متوقعة بعد الاستراحة"
          : "الصدور الرقمي في Shonen Sunday",
      noteEn:
        mangaConfidence === "break"
          ? "Expected return post-hiatus"
          : "Shonen Sunday Wednesday Drop",
    },
    {
      index: 1,
      labelNumber: `FILE ${autoNextMangaNum + 1}`,
      date: new Date(nextMangaDate.getTime() + 7 * 86400 * 1000),
      kind: "manga",
      noteAr: "استمرار القضية الحالية (توقع أسبوعي)",
      noteEn: "Case continuation (weekly cadence)",
    },
    {
      index: 2,
      labelNumber: `EP ${autoNextEpisodeNum}`,
      date: nextEpisodeDate,
      kind: "episode",
      noteAr: "بث قناة YTV ثم توفر الترجمة العربية",
      noteEn: "YTV broadcast + subtitled release",
    },
    {
      index: 3,
      labelNumber: `EP ${autoNextEpisodeNum + 1}`,
      date: new Date(nextEpisodeDate.getTime() + 7 * 86400 * 1000),
      kind: "episode",
      noteAr: "الحلقة الأسبوعية التالية",
      noteEn: "Following Saturday slot",
    },
  ];
  const timeline = timelineSlots.sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    nextMangaDate,
    nextMangaFileNumber: autoNextMangaNum,
    mangaStatusAr,
    mangaStatusEn,
    mangaConfidence,
    nextEpisodeDate,
    nextEpisodeNumber: autoNextEpisodeNum,
    episodeStatusAr,
    episodeStatusEn,
    episodeLikelihoodAr,
    episodeLikelihoodEn,
    episodeConfidence,
    nextMovieDate,
    nextMovieNumber,
    catalogCanonShare,
    upcomingTimeline: timeline,
  };
}

export function downloadReleaseCalendarIcs(params: {
  title: string;
  description: string;
  startDate: Date;
  filename: string;
}): void {
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

  const endDate = new Date(params.startDate.getTime() + 30 * 60 * 1000);
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mothari Conan Vault//Release Forecast//AR",
    "BEGIN:VEVENT",
    `UID:mothari-${params.startDate.getTime()}@conan-vault`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(params.startDate)}`,
    `DTEND:${fmt(endDate)}`,
    `SUMMARY:${params.title.replace(/\n/g, " ")}`,
    `DESCRIPTION:${params.description.replace(/\n/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = params.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
