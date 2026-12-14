import { Episode, Show } from "../types";
import {
  EpisodeProgressMap,
  PersonalWatchNote,
  WatchLogMap,
  formatTimestamp,
  getLocalDateKey,
  parseDurationMinutes,
} from "./useLibrary";
import { computeMovieProgressList, computeSeasonProgressList } from "./watchProgress";

interface ExportItemSummary {
  id: string;
  kind: "episode" | "movie";
  number: number;
  title: string;
  type: string;
  duration: string;
  minutes: number;
  arc: string;
}

export interface UserExportPayload {
  exportedAt: string;
  user: {
    name: string;
    email: string;
  };
  summary: {
    totalWatched: number;
    totalAvailable: number;
    completionPercentage: number;
    totalWatchMinutes: number;
    totalFavorites: number;
    totalWatchNotes: number;
  };
  seasonProgress: Array<{
    seasonNumber: number;
    completedCount: number;
    totalCount: number;
    completionPercentage: number;
  }>;
  movieProgress: Array<{
    movieNumber: number;
    title: string;
    progressPercentage: number;
    completed: boolean;
  }>;
  dailyWatchLog: Array<{ date: string; minutes: number }>;
  watchedItems: ExportItemSummary[];
  favorites: ExportItemSummary[];
  personalWatchNotes: Array<{
    id: string;
    episodeId: string;
    episodeTitle: string;
    category: string;
    title: string;
    content: string;
    timestamp: string;
    updatedAt: string;
  }>;
}

function mapExportItem(item: Episode): ExportItemSummary {
  const isMovie = item.type === "movie" || item.showId === "conan-movies";
  return {
    id: item.id,
    kind: isMovie ? "movie" : "episode",
    number: item.episodeNumber,
    title: item.title,
    type: item.type || (isMovie ? "movie" : "episode"),
    duration: item.duration || "",
    minutes: parseDurationMinutes(item.duration, isMovie),
    arc: item.arc || "",
  };
}

export function buildUserExportPayload(params: {
  shows: Show[];
  watched: string[];
  favorites: string[];
  watchLog: WatchLogMap;
  progressMap?: EpisodeProgressMap;
  watchNotes?: PersonalWatchNote[];
  userName?: string | null;
  userEmail?: string | null;
}): UserExportPayload {
  const {
    shows,
    watched,
    favorites,
    watchLog,
    progressMap = {},
    watchNotes = [],
    userName,
    userEmail,
  } = params;

  const episodesShow = shows.find((s) => s.id === "conan-episodes") || shows[0];
  const moviesShow = shows.find((s) => s.id === "conan-movies");

  const allEpisodes = (episodesShow?.episodes || []).filter((e) => e.status !== "draft");
  const allMovies = (moviesShow?.episodes || []).filter((m) => m.status !== "draft");
  const allItems = [...allEpisodes, ...allMovies];
  const itemMap = new Map(allItems.map((item) => [item.id, item]));

  const watchedItems = watched
    .map((id) => itemMap.get(id))
    .filter((ep): ep is Episode => Boolean(ep))
    .map(mapExportItem);

  const favoriteItems = favorites
    .map((id) => itemMap.get(id))
    .filter((ep): ep is Episode => Boolean(ep))
    .map(mapExportItem);

  const seasonProgress = computeSeasonProgressList(allEpisodes, watched, progressMap).map((s) => ({
    seasonNumber: s.seasonNumber,
    completedCount: s.completedCount,
    totalCount: s.totalCount,
    completionPercentage: s.completionPct,
  }));

  const movieProgress = computeMovieProgressList(allMovies, watched, progressMap).map((m) => ({
    movieNumber: m.movie.episodeNumber,
    title: m.movie.title,
    progressPercentage: m.state.progressPct,
    completed: m.state.completed,
  }));

  const computedMinutes = watchedItems.reduce((sum, item) => sum + item.minutes, 0);
  const logTotal = Object.values(watchLog).reduce((sum, val) => sum + (Number(val) || 0), 0);
  const totalWatchMinutes = Math.max(computedMinutes, logTotal);

  const dailyWatchLog = Object.entries(watchLog)
    .map(([date, minutes]) => ({ date, minutes: Number(minutes) || 0 }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalAvailable = allItems.length;
  const completionPercentage =
    totalAvailable > 0 ? Math.round((watchedItems.length / totalAvailable) * 100) : 0;

  const personalWatchNotes = watchNotes.map((note) => {
    const matched = itemMap.get(note.episodeId);
    return {
      id: note.id,
      episodeId: note.episodeId,
      episodeTitle: matched?.title || note.episodeId,
      category: note.category,
      title: note.title,
      content: note.content,
      timestamp: note.timestampSeconds !== null ? formatTimestamp(note.timestampSeconds) : "",
      updatedAt: new Date(note.updatedAt).toISOString(),
    };
  });

  return {
    exportedAt: new Date().toISOString(),
    user: {
      name: userName || "Member",
      email: userEmail || "",
    },
    summary: {
      totalWatched: watchedItems.length,
      totalAvailable,
      completionPercentage,
      totalWatchMinutes,
      totalFavorites: favoriteItems.length,
      totalWatchNotes: personalWatchNotes.length,
    },
    seasonProgress,
    movieProgress,
    dailyWatchLog,
    watchedItems,
    favorites: favoriteItems,
    personalWatchNotes,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function payloadToCsv(payload: UserExportPayload): string {
  const rows: Array<Array<string | number>> = [
    ["Section", "ID", "Kind", "Number", "Title", "Type", "Duration", "Minutes/Value", "Date/Arc"],
    ["Summary", "user", "account", "", payload.user.name, payload.user.email, "", "", payload.exportedAt],
    ["Summary", "watched_count", "stat", "", "Total Watched", "", "", payload.summary.totalWatched, `${payload.summary.totalAvailable} total`],
    ["Summary", "completion_pct", "stat", "", "Completion Percentage", "", "", `${payload.summary.completionPercentage}%`, ""],
    ["Summary", "watch_minutes", "stat", "", "Total Watch Minutes", "", "", payload.summary.totalWatchMinutes, ""],
    ["Summary", "favorites_count", "stat", "", "Total Favorites", "", "", payload.summary.totalFavorites, ""],
  ];

  for (const s of payload.seasonProgress) {
    rows.push([
      "SeasonProgress",
      `season-${s.seasonNumber}`,
      "season",
      s.seasonNumber,
      `Season ${s.seasonNumber}`,
      "",
      `${s.completedCount}/${s.totalCount}`,
      `${s.completionPercentage}%`,
      "",
    ]);
  }

  for (const m of payload.movieProgress) {
    rows.push([
      "MovieProgress",
      `movie-${m.movieNumber}`,
      "movie",
      m.movieNumber,
      m.title,
      m.completed ? "completed" : "pending",
      "",
      `${m.progressPercentage}%`,
      "",
    ]);
  }

  for (const day of payload.dailyWatchLog) {
    rows.push(["WatchLog", day.date, "daily", "", "Daily Watch Time", "", "", day.minutes, day.date]);
  }

  for (const item of payload.watchedItems) {
    rows.push([
      "Watched",
      item.id,
      item.kind,
      item.number,
      item.title,
      item.type,
      item.duration,
      item.minutes,
      item.arc,
    ]);
  }

  for (const fav of payload.favorites) {
    rows.push([
      "Favorite",
      fav.id,
      fav.kind,
      fav.number,
      fav.title,
      fav.type,
      fav.duration,
      fav.minutes,
      fav.arc,
    ]);
  }

  for (const note of payload.personalWatchNotes) {
    rows.push([
      "WatchNote",
      note.id,
      note.category,
      note.timestamp,
      note.title || note.episodeTitle,
      note.episodeTitle,
      note.updatedAt,
      note.content,
      note.episodeId,
    ]);
  }

  return "\uFEFF" + rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportUserStatsFile(
  format: "json" | "csv",
  params: {
    shows: Show[];
    watched: string[];
    favorites: string[];
    watchLog: WatchLogMap;
    progressMap?: EpisodeProgressMap;
    watchNotes?: PersonalWatchNote[];
    userName?: string | null;
    userEmail?: string | null;
  }
) {
  const payload = buildUserExportPayload(params);
  const dateStamp = getLocalDateKey();

  if (format === "json") {
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    triggerFileDownload(blob, `mothari-stats-${dateStamp}.json`);
    return;
  }

  const csv = payloadToCsv(payload);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  triggerFileDownload(blob, `mothari-stats-${dateStamp}.csv`);
}
