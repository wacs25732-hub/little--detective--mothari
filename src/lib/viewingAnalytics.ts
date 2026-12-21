import { Episode, Show } from "../types";
import { Language, translateEpisodeType } from "./i18n";
import { EpisodeProgressMap, WatchLogMap, getLocalDateKey } from "./useLibrary";
import { getEpisodeWatchState } from "./watchProgress";

export type AnalyticsScope = "all" | "episodes" | "movies";
export type AnalyticsRangeDays = 7 | 14 | 30;
export type AnalyticsMetricMode = "minutes" | "count";

export interface TypeBreakdownRow {
  key: string;
  label: string;
  color: string;
  totalCount: number;
  completedCount: number;
  inProgressCount: number;
  unwatchedCount: number;
  totalMinutes: number;
  watchedMinutes: number;
  remainingMinutes: number;
  avgMinutes: number;
  completionPct: number;
  shareOfWatchedPct: number;
}

export interface DurationTierRow {
  key: "short" | "medium" | "long" | "feature";
  label: string;
  shortLabel: string;
  color: string;
  totalCount: number;
  completedCount: number;
  inProgressCount: number;
  unwatchedCount: number;
  totalMinutes: number;
  watchedMinutes: number;
  remainingMinutes: number;
  avgMinutes: number;
  completionPct: number;
  shareOfWatchedPct: number;
}

export interface DailyActivityPoint {
  dateKey: string;
  label: string;
  minutes: number;
  cumulativeMinutes: number;
}

export interface ViewingAnalyticsResult {
  totalCount: number;
  completedCount: number;
  inProgressCount: number;
  unwatchedCount: number;
  completionPct: number;
  totalCatalogMinutes: number;
  totalWatchedMinutes: number;
  remainingMinutes: number;
  avgWatchedMinutes: number;
  avgCatalogMinutes: number;
  longestWatchedMinutes: number;
  longestWatchedTitle: string;
  dominantType: TypeBreakdownRow | null;
  typeBreakdown: TypeBreakdownRow[];
  durationBreakdown: DurationTierRow[];
  dailyActivity: DailyActivityPoint[];
}

const TYPE_META: Record<
  string,
  { color: string; ar: string; en: string }
> = {
  manga: { color: "#ef4444", ar: "من المانجا", en: "Manga Canon" },
  special: { color: "#f59e0b", ar: "حلقة خاصة", en: "TV Special" },
  filler: { color: "#64748b", ar: "فلر", en: "Filler" },
  anime_original: { color: "#38bdf8", ar: "فلر أصلي", en: "Anime Original" },
  mixed: { color: "#a855f7", ar: "مختلط", en: "Mixed" },
  movie: { color: "#dc2626", ar: "فيلم سينمائي", en: "Theatrical Movie" },
  standard: { color: "#10b981", ar: "حلقات عامة", en: "Standard Episode" },
};

const DURATION_TIERS: Array<{
  key: DurationTierRow["key"];
  min: number;
  max: number;
  color: string;
  ar: string;
  en: string;
  shortAr: string;
  shortEn: string;
}> = [
  {
    key: "short",
    min: 0,
    max: 30,
    color: "#ef4444",
    ar: "قصيرة (حتى 30 د)",
    en: "Standard (<= 30m)",
    shortAr: "<= 30 د",
    shortEn: "<= 30m",
  },
  {
    key: "medium",
    min: 31,
    max: 60,
    color: "#f59e0b",
    ar: "ممتدة (31 – 60 د)",
    en: "Extended (31–60m)",
    shortAr: "31-60 د",
    shortEn: "31-60m",
  },
  {
    key: "long",
    min: 61,
    max: 95,
    color: "#38bdf8",
    ar: "طويلة (61 – 95 د)",
    en: "Long Special (61–95m)",
    shortAr: "61-95 د",
    shortEn: "61-95m",
  },
  {
    key: "feature",
    min: 96,
    max: Infinity,
    color: "#10b981",
    ar: "أفلام وخاصة (> 95 د)",
    en: "Feature (> 95m)",
    shortAr: "> 95 د",
    shortEn: "> 95m",
  },
];

export function formatAnalyticsDuration(totalMinutes: number, language: Language): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (language === "ar") {
    if (h === 0) return `${m} د`;
    return m > 0 ? `${h} س ${m} د` : `${h} س`;
  }
  if (h === 0) return `${m}m`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function normalizeItemTypeKey(item: Episode): string {
  const isMovie = item.showId === "conan-movies" || item.type === "movie";
  if (isMovie) return "movie";
  const raw = (item.type || "").trim().toLowerCase();
  if (raw && raw !== "episode" && raw in TYPE_META) {
    return raw;
  }
  if (raw && raw !== "episode") {
    return raw;
  }
  return "standard";
}

function getTypeLabel(key: string, language: Language): string {
  if (key in TYPE_META) {
    return language === "ar" ? TYPE_META[key].ar : TYPE_META[key].en;
  }
  const translated = translateEpisodeType(key, language);
  return translated || (language === "ar" ? "غير مصنف" : "Other");
}

function getTypeColor(key: string): string {
  return TYPE_META[key]?.color || "#94a3b8";
}

export function computeViewingAnalytics(params: {
  shows: Show[];
  watched: string[];
  progressMap: EpisodeProgressMap;
  watchLog: WatchLogMap;
  language: Language;
  scope?: AnalyticsScope;
  rangeDays?: AnalyticsRangeDays;
}): ViewingAnalyticsResult {
  const {
    shows,
    watched,
    progressMap,
    watchLog,
    language,
    scope = "all",
    rangeDays = 7,
  } = params;

  const episodesShow = shows.find((s) => s.id === "conan-episodes") || shows[0];
  const moviesShow = shows.find((s) => s.id === "conan-movies");

  const allEpisodes = (episodesShow?.episodes || []).filter((e) => e.status !== "draft");
  const allMovies = (moviesShow?.episodes || []).filter((m) => m.status !== "draft");

  const scopedItems: Episode[] =
    scope === "episodes"
      ? allEpisodes
      : scope === "movies"
      ? allMovies
      : [...allEpisodes, ...allMovies];

  const watchedSet = new Set(watched);

  let completedCount = 0;
  let inProgressCount = 0;
  let unwatchedCount = 0;
  let totalCatalogMinutes = 0;
  let totalWatchedMinutes = 0;
  let weightedCompletionSum = 0;
  let longestWatchedMinutes = 0;
  let longestWatchedTitle = "";
  let activeWatchedItemsCount = 0;

  const typeBuckets = new Map<
    string,
    {
      totalCount: number;
      completedCount: number;
      inProgressCount: number;
      unwatchedCount: number;
      totalMinutes: number;
      watchedMinutes: number;
      weightedSum: number;
    }
  >();

  const durationBuckets = new Map<
    DurationTierRow["key"],
    {
      totalCount: number;
      completedCount: number;
      inProgressCount: number;
      unwatchedCount: number;
      totalMinutes: number;
      watchedMinutes: number;
      weightedSum: number;
    }
  >();

  for (const tier of DURATION_TIERS) {
    durationBuckets.set(tier.key, {
      totalCount: 0,
      completedCount: 0,
      inProgressCount: 0,
      unwatchedCount: 0,
      totalMinutes: 0,
      watchedMinutes: 0,
      weightedSum: 0,
    });
  }

  for (const item of scopedItems) {
    const st = getEpisodeWatchState(item, watchedSet, progressMap);
    totalCatalogMinutes += st.totalMinutes;
    totalWatchedMinutes += st.watchedMinutes;

    if (st.completed) {
      completedCount += 1;
      weightedCompletionSum += 1;
    } else if (st.status === "in_progress") {
      inProgressCount += 1;
      weightedCompletionSum += st.progressPct / 100;
    } else {
      unwatchedCount += 1;
    }

    if (st.watchedMinutes > 0) {
      activeWatchedItemsCount += 1;
      if (st.watchedMinutes >= longestWatchedMinutes) {
        longestWatchedMinutes = st.watchedMinutes;
        longestWatchedTitle = item.title;
      }
    }

    // Type aggregation
    const typeKey = normalizeItemTypeKey(item);
    const tBucket = typeBuckets.get(typeKey) || {
      totalCount: 0,
      completedCount: 0,
      inProgressCount: 0,
      unwatchedCount: 0,
      totalMinutes: 0,
      watchedMinutes: 0,
      weightedSum: 0,
    };
    tBucket.totalCount += 1;
    tBucket.totalMinutes += st.totalMinutes;
    tBucket.watchedMinutes += st.watchedMinutes;
    if (st.completed) {
      tBucket.completedCount += 1;
      tBucket.weightedSum += 1;
    } else if (st.status === "in_progress") {
      tBucket.inProgressCount += 1;
      tBucket.weightedSum += st.progressPct / 100;
    } else {
      tBucket.unwatchedCount += 1;
    }
    typeBuckets.set(typeKey, tBucket);

    // Duration tier aggregation
    const matchedTier =
      DURATION_TIERS.find(
        (t) => st.totalMinutes >= t.min && st.totalMinutes <= t.max
      ) || DURATION_TIERS[0];
    const dBucket = durationBuckets.get(matchedTier.key)!;
    dBucket.totalCount += 1;
    dBucket.totalMinutes += st.totalMinutes;
    dBucket.watchedMinutes += st.watchedMinutes;
    if (st.completed) {
      dBucket.completedCount += 1;
      dBucket.weightedSum += 1;
    } else if (st.status === "in_progress") {
      dBucket.inProgressCount += 1;
      dBucket.weightedSum += st.progressPct / 100;
    } else {
      dBucket.unwatchedCount += 1;
    }
  }

  const totalCount = scopedItems.length;
  const remainingMinutes = Math.max(0, totalCatalogMinutes - totalWatchedMinutes);
  const completionPct =
    totalCount > 0 ? Math.min(100, Math.round((weightedCompletionSum / totalCount) * 100)) : 0;

  // Include watchLog total when viewing "all" scope (covers any watch time logged outside current catalog filters)
  const logTotalAll = Object.values(watchLog).reduce((acc, v) => acc + (Number(v) || 0), 0);
  const effectiveWatchedMinutes =
    scope === "all" ? Math.max(totalWatchedMinutes, logTotalAll) : totalWatchedMinutes;

  const avgCatalogMinutes = totalCount > 0 ? Math.round(totalCatalogMinutes / totalCount) : 0;
  const avgWatchedMinutes =
    activeWatchedItemsCount > 0 ? Math.round(totalWatchedMinutes / activeWatchedItemsCount) : 0;

  const typeDenominator = Math.max(1, totalWatchedMinutes);
  const typeBreakdown: TypeBreakdownRow[] = Array.from(typeBuckets.entries())
    .map(([key, b]) => ({
      key,
      label: getTypeLabel(key, language),
      color: getTypeColor(key),
      totalCount: b.totalCount,
      completedCount: b.completedCount,
      inProgressCount: b.inProgressCount,
      unwatchedCount: b.unwatchedCount,
      totalMinutes: b.totalMinutes,
      watchedMinutes: b.watchedMinutes,
      remainingMinutes: Math.max(0, b.totalMinutes - b.watchedMinutes),
      avgMinutes: b.totalCount > 0 ? Math.round(b.totalMinutes / b.totalCount) : 0,
      completionPct:
        b.totalCount > 0
          ? Math.min(100, Math.round((b.weightedSum / b.totalCount) * 100))
          : 0,
      shareOfWatchedPct:
        totalWatchedMinutes > 0
          ? Math.round((b.watchedMinutes / typeDenominator) * 100)
          : b.totalCount > 0 && totalCount > 0
          ? Math.round((b.totalCount / totalCount) * 100)
          : 0,
    }))
    .sort((a, b) => {
      if (b.watchedMinutes !== a.watchedMinutes) return b.watchedMinutes - a.watchedMinutes;
      return b.totalCount - a.totalCount;
    });

  const durationBreakdown: DurationTierRow[] = DURATION_TIERS.map((tier) => {
    const b = durationBuckets.get(tier.key)!;
    return {
      key: tier.key,
      label: language === "ar" ? tier.ar : tier.en,
      shortLabel: language === "ar" ? tier.shortAr : tier.shortEn,
      color: tier.color,
      totalCount: b.totalCount,
      completedCount: b.completedCount,
      inProgressCount: b.inProgressCount,
      unwatchedCount: b.unwatchedCount,
      totalMinutes: b.totalMinutes,
      watchedMinutes: b.watchedMinutes,
      remainingMinutes: Math.max(0, b.totalMinutes - b.watchedMinutes),
      avgMinutes: b.totalCount > 0 ? Math.round(b.totalMinutes / b.totalCount) : 0,
      completionPct:
        b.totalCount > 0
          ? Math.min(100, Math.round((b.weightedSum / b.totalCount) * 100))
          : 0,
      shareOfWatchedPct:
        totalWatchedMinutes > 0
          ? Math.round((b.watchedMinutes / typeDenominator) * 100)
          : b.totalCount > 0 && totalCount > 0
          ? Math.round((b.totalCount / totalCount) * 100)
          : 0,
    };
  });

  const dominantType =
    typeBreakdown.find((t) => t.watchedMinutes > 0) || typeBreakdown[0] || null;

  // Daily activity series for selected rangeDays
  const allUnscopedMinutes = [...allEpisodes, ...allMovies].reduce(
    (sum, item) => sum + getEpisodeWatchState(item, watchedSet, progressMap).watchedMinutes,
    0
  );
  const unloggedMinutes = Math.max(0, allUnscopedMinutes - logTotalAll);
  const todayKey = getLocalDateKey();

  const dailyActivity: DailyActivityPoint[] = [];
  let runningTotal = 0;

  for (let offset = rangeDays - 1; offset >= 0; offset--) {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const key = getLocalDateKey(d);
    const baseMins = Number(watchLog[key] || 0);
    const mins = key === todayKey ? baseMins + unloggedMinutes : baseMins;
    runningTotal += mins;
    const label =
      offset === 0
        ? language === "ar"
          ? "اليوم"
          : "Today"
        : rangeDays <= 7
        ? d.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", {
            weekday: "short",
          })
        : d.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", {
            month: "numeric",
            day: "numeric",
          });
    dailyActivity.push({
      dateKey: key,
      label,
      minutes: mins,
      cumulativeMinutes: runningTotal,
    });
  }

  return {
    totalCount,
    completedCount,
    inProgressCount,
    unwatchedCount,
    completionPct,
    totalCatalogMinutes,
    totalWatchedMinutes: effectiveWatchedMinutes,
    remainingMinutes,
    avgWatchedMinutes,
    avgCatalogMinutes,
    longestWatchedMinutes,
    longestWatchedTitle,
    dominantType,
    typeBreakdown,
    durationBreakdown,
    dailyActivity,
  };
}
