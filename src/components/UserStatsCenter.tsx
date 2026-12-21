import { useMemo } from "react";
import { motion, useReducedMotion } from "motion/react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import { Episode, EpisodeRatingsMap, Show } from "../types";
import { Language, t } from "../lib/i18n";
import { formatTimestamp, useLibrary } from "../lib/useLibrary";
import { exportUserStatsFile } from "../lib/exportStats";
import { useMemberIdentity } from "../lib/useMemberIdentity";
import ProfileStatsChart from "./ProfileStatsChart";
import SeasonMovieProgressTracker from "./SeasonMovieProgressTracker";
import NotificationSettingsSection from "./NotificationSettingsSection";
import PersonalWatchNotesPanel from "./PersonalWatchNotesPanel";
import ViewingAnalyticsBreakdown from "./ViewingAnalyticsBreakdown";
import {
  Award,
  BarChart3,
  Bookmark,
  Brain,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Heart,
  Play,
  Star,
  User as UserIcon,
} from "lucide-react";

interface UserStatsCenterProps {
  shows: Show[];
  episodeRatings: EpisodeRatingsMap;
  memberUser: User | null;
  isMemberSigningIn: boolean;
  onSignInGoogle: () => void;
  language: Language;
  onToggleLanguage: () => void;
  phoneMode: boolean;
  onPlayEpisode: (ep: Episode, collectionTitle: string) => void;
}

function readQuizStats(): { bestPct: number; quizzesCompleted: number } {
  try {
    const raw = JSON.parse(localStorage.getItem("conan_quiz_stats") || "{}");
    return {
      bestPct: typeof raw.bestPct === "number" ? raw.bestPct : 0,
      quizzesCompleted: typeof raw.quizzesCompleted === "number" ? raw.quizzesCompleted : 0,
    };
  } catch {
    return { bestPct: 0, quizzesCompleted: 0 };
  }
}

export default function UserStatsCenter({
  shows,
  episodeRatings,
  memberUser,
  isMemberSigningIn,
  onSignInGoogle,
  language,
  onToggleLanguage,
  phoneMode,
  onPlayEpisode,
}: UserStatsCenterProps) {
  const { favorites, watched, watchLog, bookmarks, watchNotes, progressMap } = useLibrary();
  const memberIdentity = useMemberIdentity(memberUser);
  const prefersReduced = useReducedMotion();

  const quizStats = useMemo(() => readQuizStats(), []);

  const episodesShow = useMemo(
    () => shows.find((s) => s.id === "conan-episodes") || shows[0],
    [shows]
  );
  const moviesShow = useMemo(
    () => shows.find((s) => s.id === "conan-movies"),
    [shows]
  );

  const publishedEpisodes = useMemo(
    () => (episodesShow?.episodes || []).filter((e) => e.status !== "draft"),
    [episodesShow]
  );
  const publishedMovies = useMemo(
    () => (moviesShow?.episodes || []).filter((m) => m.status !== "draft"),
    [moviesShow]
  );

  const episodeLookup = useMemo(() => {
    const map = new Map<
      string,
      { item: Episode; isMovie: boolean; collectionTitle: string }
    >();
    for (const ep of publishedEpisodes) {
      map.set(ep.id, {
        item: ep,
        isMovie: ep.type === "movie",
        collectionTitle: episodesShow?.title || t(language, "episodes"),
      });
    }
    for (const m of publishedMovies) {
      map.set(m.id, {
        item: m,
        isMovie: true,
        collectionTitle: moviesShow?.title || t(language, "featuredMoviesTitle"),
      });
    }
    return map;
  }, [publishedEpisodes, publishedMovies, episodesShow, moviesShow, language]);

  // Strictly personal ratings made by THIS user only (never displays other users' counts/averages)
  const myRatedWorks = useMemo(() => {
    const works: Array<{
      item: Episode;
      isMovie: boolean;
      collectionTitle: string;
      myRating: number;
    }> = [];

    for (const [epId, summary] of Object.entries(episodeRatings)) {
      if (!summary || typeof summary.myRating !== "number" || summary.myRating < 1) {
        continue;
      }
      const match = episodeLookup.get(epId);
      if (!match) continue;
      works.push({
        ...match,
        myRating: summary.myRating,
      });
    }

    works.sort((a, b) => {
      if (b.myRating !== a.myRating) return b.myRating - a.myRating;
      return b.item.episodeNumber - a.item.episodeNumber;
    });

    return works;
  }, [episodeRatings, episodeLookup]);

  const personalBookmarks = useMemo(() => {
    return bookmarks
      .map((bm) => {
        const match = episodeLookup.get(bm.episodeId);
        if (!match) return null;
        return { bookmark: bm, ...match };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .sort((a, b) => (b.bookmark.createdAt || 0) - (a.bookmark.createdAt || 0));
  }, [bookmarks, episodeLookup]);

  const handleExport = (format: "json" | "csv") => {
    exportUserStatsFile(format, {
      shows,
      watched,
      favorites,
      watchLog,
      progressMap,
      watchNotes,
      userName: memberUser?.displayName || (language === "ar" ? "ضيف" : "Guest"),
      userEmail: memberUser?.email || null,
    });
    toast.success(
      language === "ar"
        ? `تم تصدير ملف ${format.toUpperCase()} بنجاح`
        : `Exported stats as ${format.toUpperCase()}`
    );
  };

  return (
    <section className="space-y-8">
      {/* Header Strip */}
      <div
        className={`flex justify-between gap-4 pb-6 border-b border-white/10 ${
          phoneMode ? "flex-col items-stretch" : "flex-col md:flex-row md:items-end"
        }`}
      >
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-red-400 mb-2">
            <BarChart3 className="w-4 h-4" />
            <span>{t(language, "navStats")}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            {t(language, "statsCenterTitle")}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {t(language, "statsCenterSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>{t(language, "languageToggle")}</span>
          </button>
        </div>
      </div>

      {/* Personal Account Status & Export Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0D111A]/95 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {memberIdentity.photoURL ? (
            <img
              src={memberIdentity.photoURL}
              alt={memberIdentity.displayName || "Member"}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-red-500/40 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-red-600/15 border border-red-500/35 text-red-400 flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5" />
            </div>
          )}

          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {memberUser
                ? memberIdentity.displayName || memberUser.email
                : language === "ar"
                ? "وضع الضيف"
                : "Guest Detective"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              {memberUser ? t(language, "memberStatus") : t(language, "guestProfileBanner")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!memberUser && (
            <button
              type="button"
              disabled={isMemberSigningIn}
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>{isMemberSigningIn ? t(language, "signingIn") : t(language, "upgradeToGoogle")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleExport("json")}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-red-400" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Single-User Personal Detective Statistics Card */}
      <div className="bg-[#0D111A]/95 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-red-500" />
            <span>{t(language, "personalStatsTitle")}</span>
          </h2>
          <span className="text-[11px] font-mono text-slate-500 inline-flex items-center gap-1">
            <Download className="w-3 h-3" />
            <span>{t(language, "savedLocally")}</span>
          </span>
        </div>

        <ProfileStatsChart
          shows={shows}
          watched={watched}
          favorites={favorites}
          watchLog={watchLog}
          progressMap={progressMap}
          language={language}
        />

        {/* Personal Milestones: Bookmarks, Quiz, Personal Ratings, Favorites, Watch Notes */}
        <div className={`grid gap-3 ${phoneMode ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"}`}>
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: prefersReduced ? 0 : 0.02, ease: [0.22, 1, 0.36, 1] }}
            className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Bookmark className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{t(language, "savedBookmarks")}</span>
            </div>
            <p className="text-lg font-bold font-mono text-white mt-1 tabular-nums">
              {bookmarks.length}
            </p>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: prefersReduced ? 0 : 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Brain className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="truncate">{t(language, "quizPerformance")}</span>
            </div>
            <p className="text-lg font-bold font-mono text-white mt-1 tabular-nums">
              {quizStats.bestPct}%
              <span className="text-[11px] text-slate-500 ms-1">({quizStats.quizzesCompleted})</span>
            </p>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: prefersReduced ? 0 : 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-current shrink-0" />
              <span className="truncate">{t(language, "ratedCasesCount")}</span>
            </div>
            <p className="text-lg font-bold font-mono text-white mt-1 tabular-nums">
              {myRatedWorks.length}
            </p>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: prefersReduced ? 0 : 0.11, ease: [0.22, 1, 0.36, 1] }}
            className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Heart className="w-3.5 h-3.5 text-red-500 fill-current shrink-0" />
              <span className="truncate">{t(language, "myFavorites")}</span>
            </div>
            <p className="text-lg font-bold font-mono text-white mt-1 tabular-nums">
              {favorites.length}
            </p>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: prefersReduced ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
            className={`p-3.5 bg-[#07090E] border border-white/10 rounded-xl ${
              phoneMode ? "col-span-2" : "col-span-2 sm:col-span-1"
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{t(language, "watchNotesCountLabel")}</span>
            </div>
            <p className="text-lg font-bold font-mono text-white mt-1 tabular-nums">
              {watchNotes.length}
            </p>
          </motion.div>
        </div>
      </div>

      {/* Advanced Breakdown Charts & Matrix by Episode Type and Duration */}
      <ViewingAnalyticsBreakdown
        shows={shows}
        watched={watched}
        progressMap={progressMap}
        watchLog={watchLog}
        language={language}
        phoneMode={phoneMode}
      />

      {/* Automatic Per-Season & Per-Movie Completion Breakdown */}
      <SeasonMovieProgressTracker
        episodes={publishedEpisodes}
        movies={publishedMovies}
        episodesCollectionTitle={episodesShow?.title || t(language, "episodes")}
        moviesCollectionTitle={moviesShow?.title || t(language, "featuredMoviesTitle")}
        language={language}
        phoneMode={phoneMode}
        onPlayEpisode={onPlayEpisode}
      />

      {/* Personal Watch Notes & Theories */}
      <PersonalWatchNotesPanel
        shows={shows}
        language={language}
        phoneMode={phoneMode}
        memberUser={memberUser}
        isMemberSigningIn={isMemberSigningIn}
        onSignInGoogle={onSignInGoogle}
        onPlayEpisode={onPlayEpisode}
      />

      {/* Personal Activity Lists: My Rated Cases & My Saved Scene Bookmarks */}
      <div
        className={`grid gap-6 ${
          phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"
        }`}
      >
        {/* Cases You Personally Rated */}
        <div className="bg-[#0D111A]/95 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400 fill-current" />
              <span>{t(language, "myRatedWorksTitle")}</span>
            </h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {myRatedWorks.length}
            </span>
          </div>

          {myRatedWorks.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs sm:text-sm text-slate-400 border border-dashed border-white/10 rounded-xl">
              {t(language, "noPersonalRatingsYet")}
            </div>
          ) : (
            <div className="space-y-2.5">
              {myRatedWorks.slice(0, 8).map((entry, index) => {
                const label = entry.isMovie
                  ? `${t(language, "movieLabel")} ${entry.item.episodeNumber}`
                  : `${t(language, "ep")} ${entry.item.episodeNumber}`;
                return (
                  <motion.button
                    key={`my-rated-${entry.item.id}`}
                    type="button"
                    data-sfx="deduction"
                    initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                    transition={{
                      duration: 0.18,
                      delay: prefersReduced ? 0 : Math.min(index, 7) * 0.025,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => onPlayEpisode(entry.item, entry.collectionTitle)}
                    className="w-full text-start p-3 rounded-xl bg-[#07090E] hover:bg-white/[0.04] border border-white/10 hover:border-red-500/50 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-red-400 block">{label}</span>
                      <span className="text-xs sm:text-sm font-bold text-white group-hover:text-red-400 truncate block">
                        {entry.item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-300 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span>{entry.myRating}/5</span>
                      </span>
                      <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-400" />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        {/* Saved Scene Bookmarks */}
        <div className="bg-[#0D111A]/95 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-amber-400" />
              <span>{t(language, "myBookmarksTitle")}</span>
            </h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {personalBookmarks.length}
            </span>
          </div>

          {personalBookmarks.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs sm:text-sm text-slate-400 border border-dashed border-white/10 rounded-xl">
              {t(language, "noPersonalBookmarksYet")}
            </div>
          ) : (
            <div className="space-y-2.5">
              {personalBookmarks.slice(0, 8).map((entry, index) => {
                const label = entry.isMovie
                  ? `${t(language, "movieLabel")} ${entry.item.episodeNumber}`
                  : `${t(language, "ep")} ${entry.item.episodeNumber}`;
                return (
                  <motion.button
                    key={entry.bookmark.id}
                    type="button"
                    data-sfx="deduction"
                    initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                    transition={{
                      duration: 0.18,
                      delay: prefersReduced ? 0 : Math.min(index, 7) * 0.025,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => onPlayEpisode(entry.item, entry.collectionTitle)}
                    className="w-full text-start p-3 rounded-xl bg-[#07090E] hover:bg-white/[0.04] border border-white/10 hover:border-red-500/50 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-red-400 block">
                        {label} · {formatTimestamp(entry.bookmark.seconds)}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-white group-hover:text-red-400 truncate block">
                        {entry.bookmark.label || entry.item.title}
                      </span>
                    </div>
                    <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-400 shrink-0" />
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Notifications & Email Alerts Settings */}
      <NotificationSettingsSection
        language={language}
        phoneMode={phoneMode}
        memberUser={memberUser}
      />
    </section>
  );
}
