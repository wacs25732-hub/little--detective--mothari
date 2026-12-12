import { Episode } from "../types";
import { EpisodeProgressMap, parseDurationMinutes } from "./useLibrary";

export type WatchStatus = "completed" | "in_progress" | "unwatched";

export interface ItemWatchState {
  completed: boolean;
  progressPct: number;
  currentSeconds: number;
  durationSeconds: number;
  watchedMinutes: number;
  totalMinutes: number;
  remainingMinutes: number;
  status: WatchStatus;
  updatedAt: number;
}

export interface SeasonProgressSummary {
  seasonNumber: number;
  totalCount: number;
  completedCount: number;
  inProgressCount: number;
  completionPct: number;
  watchedMinutes: number;
  totalMinutes: number;
  episodes: Episode[];
  nextEpisode: Episode | null;
  status: WatchStatus;
}

export interface MovieProgressSummary {
  movie: Episode;
  state: ItemWatchState;
}

export function getEpisodeWatchState(
  item: Episode,
  watchedSet: Set<string>,
  progressMap: EpisodeProgressMap
): ItemWatchState {
  const isMovie = item.type === "movie" || item.showId === "conan-movies";
  const defaultTotalMinutes = parseDurationMinutes(item.duration, isMovie);
  const entry = progressMap[item.id];
  const isWatched = watchedSet.has(item.id) || Boolean(entry?.completed);

  const durationSeconds =
    entry?.durationSeconds && entry.durationSeconds > 0
      ? entry.durationSeconds
      : defaultTotalMinutes * 60;
  const totalMinutes = Math.max(1, Math.round(durationSeconds / 60));

  if (isWatched) {
    return {
      completed: true,
      progressPct: 100,
      currentSeconds: durationSeconds,
      durationSeconds,
      watchedMinutes: totalMinutes,
      totalMinutes,
      remainingMinutes: 0,
      status: "completed",
      updatedAt: entry?.updatedAt || 0,
    };
  }

  const rawPct = entry?.progressPct ? Math.min(99, Math.max(0, Math.round(entry.progressPct))) : 0;
  const currentSeconds = entry?.currentSeconds ? Math.max(0, Math.round(entry.currentSeconds)) : 0;
  const watchedMinutes =
    currentSeconds > 0
      ? Math.min(totalMinutes, Math.round(currentSeconds / 60))
      : Math.round((rawPct / 100) * totalMinutes);
  const remainingMinutes = Math.max(0, totalMinutes - watchedMinutes);

  return {
    completed: false,
    progressPct: rawPct,
    currentSeconds,
    durationSeconds,
    watchedMinutes,
    totalMinutes,
    remainingMinutes,
    status: rawPct > 0 ? "in_progress" : "unwatched",
    updatedAt: entry?.updatedAt || 0,
  };
}

export function computeSeasonProgressList(
  episodes: Episode[],
  watched: string[],
  progressMap: EpisodeProgressMap
): SeasonProgressSummary[] {
  const watchedSet = new Set(watched);
  const groups = new Map<number, Episode[]>();

  for (const ep of episodes) {
    if (ep.status === "draft") continue;
    const seasonNum = Number(ep.seasonNumber) > 0 ? Number(ep.seasonNumber) : 1;
    const bucket = groups.get(seasonNum) || [];
    bucket.push(ep);
    groups.set(seasonNum, bucket);
  }

  const summaries: SeasonProgressSummary[] = [];

  for (const [seasonNumber, rawList] of groups.entries()) {
    const sorted = [...rawList].sort((a, b) => a.episodeNumber - b.episodeNumber);
    const totalCount = sorted.length;
    let completedCount = 0;
    let inProgressCount = 0;
    let weightedSum = 0;
    let watchedMinutes = 0;
    let totalMinutes = 0;
    let inProgressCandidate: Episode | null = null;
    let firstUnwatchedCandidate: Episode | null = null;

    for (const ep of sorted) {
      const state = getEpisodeWatchState(ep, watchedSet, progressMap);
      totalMinutes += state.totalMinutes;
      watchedMinutes += state.watchedMinutes;

      if (state.completed) {
        completedCount += 1;
        weightedSum += 1;
      } else {
        if (state.status === "in_progress") {
          inProgressCount += 1;
          weightedSum += Math.min(0.99, state.progressPct / 100);
          if (!inProgressCandidate) inProgressCandidate = ep;
        }
        if (!firstUnwatchedCandidate) {
          firstUnwatchedCandidate = ep;
        }
      }
    }

    const completionPct =
      totalCount > 0 ? Math.min(100, Math.round((weightedSum / totalCount) * 100)) : 0;

    const status: WatchStatus =
      totalCount > 0 && completedCount === totalCount
        ? "completed"
        : completedCount > 0 || inProgressCount > 0
        ? "in_progress"
        : "unwatched";

    summaries.push({
      seasonNumber,
      totalCount,
      completedCount,
      inProgressCount,
      completionPct,
      watchedMinutes,
      totalMinutes,
      episodes: sorted,
      nextEpisode: inProgressCandidate || firstUnwatchedCandidate || sorted[0] || null,
      status,
    });
  }

  summaries.sort((a, b) => a.seasonNumber - b.seasonNumber);
  return summaries;
}

export function computeMovieProgressList(
  movies: Episode[],
  watched: string[],
  progressMap: EpisodeProgressMap
): MovieProgressSummary[] {
  const watchedSet = new Set(watched);
  return movies
    .filter((m) => m.status !== "draft")
    .sort((a, b) => a.episodeNumber - b.episodeNumber)
    .map((movie) => ({
      movie,
      state: getEpisodeWatchState(movie, watchedSet, progressMap),
    }));
}
