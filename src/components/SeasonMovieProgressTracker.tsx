import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { Episode } from "../types";
import { Language, t } from "../lib/i18n";
import { parseDurationMinutes, useLibrary } from "../lib/useLibrary";
import {
  computeMovieProgressList,
  computeSeasonProgressList,
} from "../lib/watchProgress";
import {
  CheckCircle2,
  Circle,
  Clapperboard,
  Filter,
  Layers,
  Play,
  RotateCcw,
} from "lucide-react";

interface SeasonMovieProgressTrackerProps {
  episodes: Episode[];
  movies: Episode[];
  episodesCollectionTitle: string;
  moviesCollectionTitle: string;
  language: Language;
  phoneMode?: boolean;
  defaultTab?: "seasons" | "movies";
  compact?: boolean;
  selectedSeason?: number | "all";
  onSelectSeasonFilter?: (season: number | "all") => void;
  onPlayEpisode: (ep: Episode, collectionTitle: string) => void;
}

function formatDurationCompact(minutes: number, language: Language): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (language === "ar") {
    if (h === 0) return `${rem} د`;
    return rem > 0 ? `${h} س ${rem} د` : `${h} س`;
  }
  if (h === 0) return `${rem}m`;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export default function SeasonMovieProgressTracker({
  episodes,
  movies,
  episodesCollectionTitle,
  moviesCollectionTitle,
  language,
  phoneMode = false,
  defaultTab = "seasons",
  compact = false,
  selectedSeason,
  onSelectSeasonFilter,
  onPlayEpisode,
}: SeasonMovieProgressTrackerProps) {
  const { watched, progressMap, toggleWatched, markSeasonWatched } = useLibrary();
  const [activeView, setActiveView] = useState<"seasons" | "movies">(defaultTab);
  const prefersReduced = useReducedMotion();

  const seasonSummaries = useMemo(
    () => computeSeasonProgressList(episodes, watched, progressMap),
    [episodes, watched, progressMap]
  );

  const movieSummaries = useMemo(
    () => computeMovieProgressList(movies, watched, progressMap),
    [movies, watched, progressMap]
  );

  const overallMetrics = useMemo(() => {
    const totalEpisodes = seasonSummaries.reduce((acc, s) => acc + s.totalCount, 0);
    const completedEpisodes = seasonSummaries.reduce((acc, s) => acc + s.completedCount, 0);
    const completedSeasons = seasonSummaries.filter((s) => s.status === "completed").length;
    const episodePct =
      seasonSummaries.length > 0 && totalEpisodes > 0
        ? Math.round(
            seasonSummaries.reduce((acc, s) => acc + s.completionPct * s.totalCount, 0) /
              totalEpisodes
          )
        : 0;

    const totalMovies = movieSummaries.length;
    const completedMovies = movieSummaries.filter((m) => m.state.completed).length;
    const moviePct =
      totalMovies > 0
        ? Math.round(
            movieSummaries.reduce((acc, m) => acc + m.state.progressPct, 0) / totalMovies
          )
        : 0;

    return {
      totalEpisodes,
      completedEpisodes,
      completedSeasons,
      totalSeasons: seasonSummaries.length,
      episodePct,
      totalMovies,
      completedMovies,
      moviePct,
    };
  }, [seasonSummaries, movieSummaries]);

  if (seasonSummaries.length === 0 && movieSummaries.length === 0) {
    return null;
  }

  return (
    <div className="bg-[#0D111A]/95 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-5">
      {/* Header Row with Segmented Seasons / Movies Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-white">
            {t(language, "trackerSectionTitle")}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
            {t(language, "trackerSectionSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-white/10 rounded-lg self-start sm:self-auto shrink-0">
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setActiveView("seasons")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === "seasons"
                ? "bg-red-600 text-white"
                : "text-slate-300 hover:text-white hover:bg-white/5"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t(language, "seasonsLabel")}</span>
            <span className="font-mono tabular-nums text-[11px] opacity-85">
              {overallMetrics.episodePct}%
            </span>
          </button>

          <button
            type="button"
            data-sfx="tab"
            onClick={() => setActiveView("movies")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === "movies"
                ? "bg-red-600 text-white"
                : "text-slate-300 hover:text-white hover:bg-white/5"
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5" />
            <span>{t(language, "moviesProgressLabel")}</span>
            <span className="font-mono tabular-nums text-[11px] opacity-85">
              {overallMetrics.moviePct}%
            </span>
          </button>
        </div>
      </div>

      {/* Aggregate Completion Strip (Unboxed hairlines, tabular numbers) */}
      <div
        className={`grid gap-3 ${
          phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"
        }`}
      >
        <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">{t(language, "episodes")}</span>
            <span className="font-mono tabular-nums font-bold text-white">
              {overallMetrics.completedEpisodes}/{overallMetrics.totalEpisodes} ·{" "}
              <span className="text-red-400">{overallMetrics.episodePct}%</span>
            </span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className={`h-full transition-colors duration-300 ${
                overallMetrics.episodePct === 100 ? "bg-emerald-500" : "bg-red-500"
              }`}
              initial={prefersReduced ? false : { width: 0 }}
              animate={{ width: `${overallMetrics.episodePct}%` }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>

        <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">{t(language, "seasonsLabel")}</span>
            <span className="font-mono tabular-nums font-bold text-white">
              {overallMetrics.completedSeasons}/{overallMetrics.totalSeasons}{" "}
              <span className="text-slate-400 font-normal">
                {t(language, "completedOfTotal")}
              </span>
            </span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-emerald-500"
              initial={prefersReduced ? false : { width: 0 }}
              animate={{
                width: `${
                  overallMetrics.totalSeasons > 0
                    ? Math.round(
                        (overallMetrics.completedSeasons / overallMetrics.totalSeasons) * 100
                      )
                    : 0
                }%`,
              }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>

        <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">{t(language, "moviesProgressLabel")}</span>
            <span className="font-mono tabular-nums font-bold text-white">
              {overallMetrics.completedMovies}/{overallMetrics.totalMovies} ·{" "}
              <span className="text-red-400">{overallMetrics.moviePct}%</span>
            </span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className={`h-full transition-colors duration-300 ${
                overallMetrics.moviePct === 100 ? "bg-emerald-500" : "bg-red-500"
              }`}
              initial={prefersReduced ? false : { width: 0 }}
              animate={{ width: `${overallMetrics.moviePct}%` }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>
      </div>

      {/* Seasons & Movies Breakdown with Subtle View Transitions */}
      <AnimatePresence mode="wait" initial={false}>
        {activeView === "seasons" ? (
          <motion.div
            key="seasons-view"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`grid gap-3 ${
              phoneMode
                ? "grid-cols-1"
                : compact
                ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2"
            }`}
          >
            {seasonSummaries.map((season, index) => {
              const isComplete = season.status === "completed";
              const isSelected = selectedSeason === season.seasonNumber;
              return (
                <motion.div
                  key={`season-${season.seasonNumber}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    boxShadow: isComplete
                      ? "0 0 0 1px rgba(16, 185, 129, 0.2), 0 8px 20px -12px rgba(16, 185, 129, 0.22)"
                      : "0 0 0 0px rgba(0, 0, 0, 0)",
                  }}
                  transition={{
                    duration: 0.22,
                    delay: prefersReduced ? 0 : Math.min(index, 10) * 0.025,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`p-4 rounded-xl bg-[#07090E] border transition-colors flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "border-red-500/60"
                      : isComplete
                      ? "border-emerald-500/40"
                      : "border-white/10"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <AnimatePresence mode="wait" initial={false}>
                          {isComplete ? (
                            <motion.span
                              key="season-done-icon"
                              initial={prefersReduced ? false : { scale: 0.65, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                              transition={{ type: "spring", stiffness: 420, damping: 24 }}
                              className="inline-flex shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            </motion.span>
                          ) : (
                            <motion.span
                              key="season-layers-icon"
                              initial={prefersReduced ? false : { scale: 0.85, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={prefersReduced ? { opacity: 0 } : { scale: 0.85, opacity: 0 }}
                              transition={{ duration: 0.14 }}
                              className="inline-flex shrink-0"
                            >
                              <Layers className="w-4 h-4 text-red-400" />
                            </motion.span>
                          )}
                        </AnimatePresence>
                        <h3 className="text-sm font-bold text-white truncate">
                          {t(language, "seasonNumberLabel")} {season.seasonNumber}
                        </h3>
                      </div>

                      <motion.span
                        key={`season-pct-${season.seasonNumber}-${isComplete ? "done" : "open"}`}
                        initial={prefersReduced || !isComplete ? false : { scale: 0.88 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 380, damping: 24 }}
                        className={`text-sm font-mono font-bold tabular-nums shrink-0 ${
                          isComplete
                            ? "text-emerald-400"
                            : season.completionPct > 0
                            ? "text-red-400"
                            : "text-slate-400"
                        }`}
                      >
                        {season.completionPct}%
                      </motion.span>
                    </div>

                    {/* Season Progress Bar */}
                    <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                      <motion.div
                        className={`h-full transition-colors duration-300 ${
                          isComplete ? "bg-emerald-500" : "bg-red-500"
                        }`}
                        initial={prefersReduced ? false : { width: 0 }}
                        animate={{ width: `${season.completionPct}%` }}
                        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                      <span>
                        {season.completedCount} / {season.totalCount}{" "}
                        {t(language, "episodes")}
                        {season.inProgressCount > 0 && (
                          <>
                            {" "}
                            ·{" "}
                            <span className="text-red-300">
                              {season.inProgressCount} {t(language, "watchStatusInProgress")}
                            </span>
                          </>
                        )}
                      </span>
                      <span>
                        {formatDurationCompact(season.watchedMinutes, language)} /{" "}
                        {formatDurationCompact(season.totalMinutes, language)}
                      </span>
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {season.nextEpisode && (
                        <button
                          type="button"
                          data-sfx="deduction"
                          onClick={() =>
                            onPlayEpisode(season.nextEpisode!, episodesCollectionTitle)
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 border border-red-500/40 text-[11px] font-semibold text-red-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>
                            {t(language, "ep")} {season.nextEpisode.episodeNumber}
                          </span>
                        </button>
                      )}

                      {onSelectSeasonFilter && (
                        <button
                          type="button"
                          data-sfx="tab"
                          onClick={() =>
                            onSelectSeasonFilter(
                              isSelected ? "all" : season.seasonNumber
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isSelected
                              ? "bg-red-600 border-red-500 text-white"
                              : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-300 hover:text-white"
                          }`}
                        >
                          <Filter className="w-3 h-3" />
                          <span>
                            {isSelected
                              ? t(language, "allSeasons")
                              : language === "ar"
                              ? "تصفية"
                              : "Filter"}
                          </span>
                        </button>
                      )}
                    </div>

                    <motion.button
                      type="button"
                      data-sfx="success"
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => {
                        const batch = season.episodes.map((ep) => ({
                          id: ep.id,
                          minutes: parseDurationMinutes(ep.duration, false),
                        }));
                        markSeasonWatched(batch, !isComplete);
                        toast(
                          t(
                            language,
                            !isComplete ? "markedWatchedToast" : "unmarkedWatchedToast"
                          )
                        );
                      }}
                      title={
                        isComplete
                          ? t(language, "resetSeasonProgress")
                          : t(language, "markSeasonComplete")
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isComplete
                          ? "bg-emerald-600/15 hover:bg-white/10 border-emerald-500/40 text-emerald-300"
                          : "bg-white/5 hover:bg-emerald-600/20 border-white/10 text-slate-300 hover:text-emerald-300"
                      }`}
                    >
                      {isComplete ? (
                        <>
                          <RotateCcw className="w-3 h-3" />
                          <span>{t(language, "resetSeasonProgress")}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t(language, "markSeasonComplete")}</span>
                        </>
                      )}
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="movies-view"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`grid gap-3 ${
              phoneMode
                ? "grid-cols-1"
                : compact
                ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2"
            }`}
          >
            {movieSummaries.map(({ movie, state }, index) => {
              const movieLabelText = `${t(language, "movieLabel")} ${movie.episodeNumber
                .toString()
                .padStart(2, "0")}`;
              return (
                <motion.div
                  key={`movie-progress-${movie.id}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    boxShadow: state.completed
                      ? "0 0 0 1px rgba(16, 185, 129, 0.2), 0 8px 20px -12px rgba(16, 185, 129, 0.22)"
                      : "0 0 0 0px rgba(0, 0, 0, 0)",
                  }}
                  transition={{
                    duration: 0.22,
                    delay: prefersReduced ? 0 : Math.min(index, 10) * 0.025,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`p-4 rounded-xl bg-[#07090E] border transition-colors flex flex-col justify-between gap-3 ${
                    state.completed ? "border-emerald-500/40" : "border-white/10"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-mono text-red-400 block tabular-nums">
                          {movieLabelText}
                          {movie.releaseDate ? ` · ${movie.releaseDate.slice(0, 4)}` : ""}
                        </span>
                        <h3 className="text-sm font-bold text-white truncate mt-0.5">
                          {movie.title}
                        </h3>
                      </div>

                      <motion.span
                        key={`movie-pct-${movie.id}-${state.completed ? "done" : "open"}`}
                        initial={prefersReduced || !state.completed ? false : { scale: 0.88 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 380, damping: 24 }}
                        className={`text-sm font-mono font-bold tabular-nums shrink-0 ${
                          state.completed
                            ? "text-emerald-400"
                            : state.progressPct > 0
                            ? "text-red-400"
                            : "text-slate-500"
                        }`}
                      >
                        {state.progressPct}%
                      </motion.span>
                    </div>

                    {/* Movie Progress Bar */}
                    <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                      <motion.div
                        className={`h-full transition-colors duration-300 ${
                          state.completed ? "bg-emerald-500" : "bg-red-500"
                        }`}
                        initial={prefersReduced ? false : { width: 0 }}
                        animate={{ width: `${state.progressPct}%` }}
                        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                      <span>
                        {state.completed
                          ? t(language, "watchStatusWatched")
                          : state.status === "in_progress"
                          ? `${t(language, "watchStatusInProgress")} · ${t(
                              language,
                              "remainingMinutesLabel"
                            )} ${formatDurationCompact(state.remainingMinutes, language)}`
                          : t(language, "watchStatusUnwatched")}
                      </span>
                      <span>{formatDurationCompact(state.totalMinutes, language)}</span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={() => onPlayEpisode(movie, moviesCollectionTitle)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 border border-red-500/40 text-[11px] font-semibold text-red-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>
                        {state.status === "in_progress"
                          ? t(language, "continueWatching")
                          : t(language, "watchNow")}
                      </span>
                    </button>

                    <motion.button
                      type="button"
                      data-sfx="success"
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => {
                        const nowWatched = toggleWatched(
                          movie.id,
                          parseDurationMinutes(movie.duration, true)
                        );
                        toast(
                          t(
                            language,
                            nowWatched ? "markedWatchedToast" : "unmarkedWatchedToast"
                          )
                        );
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        state.completed
                          ? "bg-emerald-600/15 border-emerald-500/40 text-emerald-300 hover:bg-white/10"
                          : "bg-white/5 hover:bg-emerald-600/20 border-white/10 text-slate-300 hover:text-emerald-300"
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {state.completed ? (
                          <motion.span
                            key="movie-checked"
                            initial={prefersReduced ? false : { scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                            transition={{ type: "spring", stiffness: 440, damping: 24 }}
                            className="inline-flex shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </motion.span>
                        ) : (
                          <motion.span
                            key="movie-unchecked"
                            initial={prefersReduced ? false : { scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={prefersReduced ? { opacity: 0 } : { scale: 0.85, opacity: 0 }}
                            transition={{ duration: 0.14 }}
                            className="inline-flex shrink-0"
                          >
                            <Circle className="w-3.5 h-3.5" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                      <span>
                        {state.completed
                          ? t(language, "markAsUnwatched")
                          : t(language, "markAsWatched")}
                      </span>
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
