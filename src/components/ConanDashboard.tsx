import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useDeferredValue,
  useCallback,
  Suspense,
  memo,
} from "react";
import { lazyWithRetry } from "../lib/lazyWithRetry";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { User } from "firebase/auth";
import { useMemberIdentity } from "../lib/useMemberIdentity";
import TiltCard from "./TiltCard";
import {
  Episode,
  EpisodeRatingsMap,
  EpisodeRatingSummary,
  ImageLibraryItem,
  NewsItem,
  PlatformConfig,
  Role,
  Show,
  TriviaQuestion,
  ConanCharacter,
} from "../types";
import {
  getDriveDownloadLink,
  getMegaViewLink,
  isGoogleDriveUrl,
  isMegaUrl,
  resolveImageKey,
  buildEpisodeShareUrl,
  copyTextToClipboard,
} from "../utils";
import { useAppContext } from "../AppContext";
import { Language, t, translateEpisodeType } from "../lib/i18n";
import { AGASA_PORTRAIT_IMAGE, HERO_FEATURE_IMAGE } from "../lib/initialData";
import { CONAN_CHARACTERS } from "../lib/charactersData";
import { useLibrary, parseDurationMinutes } from "../lib/useLibrary";
import { useWatchlist } from "../lib/useWatchlist";
import { computeSeasonProgressList, getEpisodeWatchState } from "../lib/watchProgress";
import { safeStorageGetJson, safeStorageSetJson } from "../lib/storage";
import NotificationSettingsSection from "./NotificationSettingsSection";
import DetectiveQuoteSpotlight from "./DetectiveQuoteSpotlight";
import ReleaseForecastSection from "./ReleaseForecastSection";
import DesktopCommentsSection from "./DesktopCommentsSection";
import CommunityDiscussionsSection from "./CommunityDiscussionsSection";
import ConanWorksHub from "./ConanWorksHub";
import Movie29EventBanner from "./Movie29EventBanner";
import { trackSiteEvent } from "../lib/activityTracker";
import {
  Play,
  Search,
  Download,
  Film,
  Clock,
  ArrowUpDown,
  Clapperboard,
  Globe,
  KeyRound,
  Check,
  X,
  Heart,
  Shuffle,
  CheckCircle2,
  ChevronDown,
  Command,
  Share2,
  Newspaper,
  Calendar,
  Brain,
  Gamepad2,
  Star,
  Users,
  BarChart3,
  Layers,
  ArrowUpRight,
  FileText,
  Bell,
  Bookmark,
  Wrench,
  Compass,
  ListVideo,
  Trash2,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

const STORY_ARC_PRESETS: Array<{
  key: string;
  labelAr: string;
  labelEn: string;
  keywords: string[];
}> = [
  {
    key: "black_org",
    labelAr: "المنظمة السوداء",
    labelEn: "Black Organization",
    keywords: ["black org", "black organization", "المنظمة", "السوداء", "gin", "vermouth", "bourbon", "rum", "kir", "akai", "haibara", "sherry", "aptx", "scarlet", "جين", "فيرموث", "بوربون", "رام"],
  },
  {
    key: "kaito_kid",
    labelAr: "كايتو كيد",
    labelEn: "Kaito Kid",
    keywords: ["kaito", "kid", "كايتو", "كيد", "اللص الطائر", "1412"],
  },
  {
    key: "heiji_osaka",
    labelAr: "هيجي وأوساكا",
    labelEn: "Heiji & Kyoto",
    keywords: ["heiji", "osaka", "kyoto", "kazuha", "هيجي", "أوساكا", "كيوتو", "كازوها"],
  },
  {
    key: "fbi_psb",
    labelAr: "FBI و الشرطة السرية",
    labelEn: "FBI & PSB",
    keywords: ["fbi", "psb", "amuro", "furuya", "jodie", "camel", "james", "الأمن العام", "أمورو"],
  },
  {
    key: "detective_boys",
    labelAr: "المتحرون الصغار",
    labelEn: "Detective Boys",
    keywords: ["detective boys", "agasa", "المتحرين الصغار", "المتحرون الصغار", "أغاسا", "غينتا", "ميتسوهيكو", "أيومي"],
  },
];

function episodeMatchesStoryArc(ep: Episode, arcKey: string): boolean {
  if (arcKey === "all") return true;
  if (arcKey.startsWith("custom:")) {
    const target = arcKey.slice("custom:".length).trim().toLowerCase();
    return (ep.arc || "").trim().toLowerCase() === target;
  }
  const preset = STORY_ARC_PRESETS.find((p) => p.key === arcKey);
  if (!preset) return true;
  const hay = `${ep.arc || ""} ${ep.title || ""} ${ep.description || ""}`.toLowerCase();
  return preset.keywords.some((kw) => hay.includes(kw));
}

const GoogleDrivePlayer = lazyWithRetry(() => import("./GoogleDrivePlayer"));
const CommandPalette = lazyWithRetry(() => import("./CommandPalette"));
const DetectiveQuizModal = lazyWithRetry(() => import("./DetectiveQuizModal"));
const CharacterDirectory = lazyWithRetry(() => import("./CharacterDirectory"));
const UserStatsCenter = lazyWithRetry(() => import("./UserStatsCenter"));
const SeasonMovieProgressTracker = lazyWithRetry(() => import("./SeasonMovieProgressTracker"));
const PersonalWatchNotesPanel = lazyWithRetry(() => import("./PersonalWatchNotesPanel"));
const MangaShelfSection = lazyWithRetry(() => import("./MangaShelfSection"));
const ConanSoundboardSection = lazyWithRetry(() => import("./ConanSoundboardSection"));
const StoryArcGuideModal = lazyWithRetry(() => import("./StoryArcGuideModal"));
const Movie29RatingEvent = lazyWithRetry(() => import("./Movie29RatingEvent"));

export type DashboardTab =
  | "all"
  | "episodes"
  | "movies"
  | "specials"
  | "characters"
  | "stats"
  | "discussions"
  | "movie29"
  | "news";

interface ConanDashboardProps {
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  shows: Show[];
  news?: NewsItem[];
  role?: Role;
  staffToken?: string | null;
  platformConfig: PlatformConfig;
  onUpdatePlatformConfig: (partial: Partial<PlatformConfig>) => void;
  onUpdateEpisode: (episodeId: string, updatedData: Partial<Episode>) => Promise<void>;
  imageLibrary?: ImageLibraryItem[];
  triviaQuestions?: TriviaQuestion[];
  characters?: ConanCharacter[];
  episodeRatings?: EpisodeRatingsMap;
  onRateEpisode?: (episodeId: string, rating: number) => Promise<void> | void;
  memberUser?: User | null;
  isMemberSigningIn?: boolean;
  onSignInGoogle?: () => void;
}

const CardDualRating = memo(function CardDualRating({
  episodeId,
  summary,
  onRate,
  language,
  compact = false,
}: {
  episodeId: string;
  summary?: EpisodeRatingSummary;
  onRate?: (episodeId: string, rating: number) => Promise<void> | void;
  language: Language;
  compact?: boolean;
}) {
  const [hoverVal, setHoverVal] = useState<number | null>(null);
  const average = summary?.average ?? 0;
  const count = summary?.count ?? 0;
  const myRating = summary?.myRating ?? null;
  const activeStars = hoverVal ?? myRating ?? 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`${
        compact ? "mt-2.5 pt-2" : "mt-3 pt-2.5"
      } border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs`}
    >
      {/* Community / All Users Rating */}
      <div
        className="inline-flex items-center gap-1.5 text-slate-300 font-mono tabular-nums"
        title={t(language, "allUsersRating")}
      >
        <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        {!compact && (
          <span className="text-xs font-sans text-slate-400">
            {t(language, "allUsersRating")}:
          </span>
        )}
        <span className="inline-flex items-center gap-0.5 font-bold text-white">
          <Star
            className={`w-3.5 h-3.5 ${count > 0 ? "text-amber-400 fill-current" : "text-slate-600"}`}
          />
          <span>{count > 0 ? average.toFixed(1) : "—"}</span>
        </span>
        {count > 0 && <span className="text-xs text-slate-500">({count})</span>}
      </div>

      {/* Personal Star Rating */}
      {onRate && (
        <div
          className="inline-flex items-center gap-1.5"
          onMouseLeave={() => setHoverVal(null)}
        >
          {!compact && <span className="text-xs text-slate-400">{t(language, "yourRating")}:</span>}
          <div className="inline-flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((starVal) => {
              const filled = starVal <= activeStars;
              const isCurrent = myRating === starVal;
              return (
                <button
                  key={starVal}
                  type="button"
                  data-sfx="success"
                  onMouseEnter={() => setHoverVal(starVal)}
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = isCurrent ? 0 : starVal;
                    void onRate(episodeId, next);
                    toast.success(
                      next === 0 ? t(language, "ratingCleared") : t(language, "ratingSaved")
                    );
                  }}
                  aria-label={`${t(language, "yourRating")}: ${starVal} / 5`}
                  aria-pressed={isCurrent}
                  className={`p-0.5 rounded transition-transform active:scale-90 cursor-pointer ${
                    filled ? "text-amber-400" : "text-slate-600 hover:text-amber-300"
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${filled ? "fill-current" : ""}`} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});

function ImageKeySlot({
  src,
  alt,
  numberLabel,
  variant = "episode",
  canEditKey = false,
  onSaveKey,
  imageLibrary,
  language,
  className = "",
}: {
  src?: string;
  alt: string;
  numberLabel: string;
  variant?: "episode" | "movie" | "hero";
  canEditKey?: boolean;
  onSaveKey: (newKey: string) => void;
  imageLibrary?: ImageLibraryItem[];
  language: Language;
  className?: string;
}) {
  const resolvedSrc = useMemo(() => resolveImageKey(src, imageLibrary), [src, imageLibrary]);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [keyInput, setKeyInput] = useState(src || "");

  useEffect(() => {
    setFailed(false);
    setKeyInput(src || "");
  }, [src, resolvedSrc]);

  const showImage = Boolean(resolvedSrc) && !failed && !editing;

  if (showImage) {
    return (
      <div className="relative w-full h-full">
        <img
          src={resolvedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${className}`}
        />
        {canEditKey && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setKeyInput(src || "");
              setEditing(true);
            }}
            className="absolute top-2.5 end-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/75 hover:bg-red-600 border border-white/15 text-[11px] font-medium text-white transition-colors cursor-pointer"
            title={t(language, "editImageKey")}
          >
            <KeyRound className="w-3 h-3" />
            <span>{t(language, "editImageKey")}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`w-full h-full flex flex-col items-center justify-center p-4 sm:p-5 select-none ${
        variant === "movie"
          ? "bg-gradient-to-br from-[#0E1422] via-[#12192B] to-[#1A1019]"
          : "bg-gradient-to-br from-[#0A0F1A] via-[#0E1525] to-[#080C15]"
      }`}
    >
      <div className="w-full max-w-[280px] space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-red-400 font-semibold tabular-nums">
            <KeyRound className="w-3.5 h-3.5" />
            <span>{numberLabel}</span>
          </span>
          {editing && resolvedSrc && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditing(false);
              }}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label={t(language, "close")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSaveKey(keyInput.trim());
            setEditing(false);
            setFailed(false);
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder={t(language, "imageKeyPlaceholder")}
            dir="ltr"
            className="flex-1 min-w-0 bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-slate-500 font-mono outline-none"
          />
          <button
            type="submit"
            onClick={(e) => e.stopPropagation()}
            className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
            title={t(language, "applyImageKey")}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{t(language, "applyImageKey")}</span>
          </button>
        </form>

        <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
          <span className="truncate" dir="ltr">
            conan-main · conan-closeup · kaito-kid
            {imageLibrary && imageLibrary.length > 0
              ? ` · ${imageLibrary.map((i) => i.key).slice(0, 3).join(" · ")}`
              : ""}
          </span>
          {resolvedSrc && editing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setKeyInput("");
                onSaveKey("");
                setEditing(false);
              }}
              className="text-red-400 hover:text-red-300 shrink-0 ms-2 cursor-pointer"
            >
              {t(language, "clearImageKey")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ConanDashboard({
  activeTab,
  onChangeTab,
  shows,
  news = [],
  role,
  staffToken = null,
  platformConfig,
  onUpdatePlatformConfig,
  onUpdateEpisode,
  imageLibrary = [],
  triviaQuestions = [],
  characters,
  episodeRatings = {},
  onRateEpisode,
  memberUser,
  isMemberSigningIn = false,
  onSignInGoogle,
}: ConanDashboardProps) {
  const { language, setLanguage, phoneMode } = useAppContext();
  const prefersReduced = useReducedMotion();
  const pageSize = phoneMode ? 24 : 36;

  const [searchQuery, setSearchQuery] = useState("");
  const [newsSearchQuery, setNewsSearchQuery] = useState("");
  const [selectedNewsItem, setSelectedNewsItem] = useState<NewsItem | null>(null);
  const [canonFilter, setCanonFilter] = useState<
    "all" | "manga" | "special" | "filler" | "favorites" | "unwatched" | "in_progress" | "watched"
  >("all");
  const [selectedArc, setSelectedArc] = useState<string>("all");
  const [selectedSeason, setSelectedSeason] = useState<number | "all">("all");
  const [selectedConanWork, setSelectedConanWork] = useState<"hub" | "detective-conan">("hub");
  const [showProgressTracker, setShowProgressTracker] = useState<boolean>(false);
  const deferredQuery = useDeferredValue(searchQuery);
  const {
    favorites,
    watched,
    watchNotes,
    progressMap,
    toggleFavorite,
    clearFavorites,
    toggleWatched,
  } = useLibrary();
  const memberIdentity = useMemberIdentity(memberUser);
  const watchedSet = useMemo(() => new Set(watched), [watched]);
  const noteCountsByEpisodeId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const note of watchNotes) {
      counts[note.episodeId] = (counts[note.episodeId] || 0) + 1;
    }
    return counts;
  }, [watchNotes]);
  const {
    watchlist,
    toggleWatchlist,
    removeFromWatchlist,
    clearWatchlist,
    isInWatchlist,
  } = useWatchlist();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [arcGuideOpen, setArcGuideOpen] = useState(false);
  const [notificationsModalOpen, setNotificationsModalOpen] = useState(false);
  const [notesModalTarget, setNotesModalTarget] = useState<{
    episode: Episode;
    collectionTitle: string;
  } | null>(null);
  const [quizModalState, setQuizModalState] = useState<{
    open: boolean;
    episode: Episode | null;
    section?: "games" | "gadgets" | "leaderboard";
  }>({
    open: false,
    episode: null,
    section: "games",
  });
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const searchRef = useRef<HTMLInputElement>(null);
  const didAutoOpenWatchRef = useRef(false);
  const [sortOrder, setSortOrder] = useState<"sequential" | "newest" | "top_rated">("sequential");
  const [preselectedCharacterId, setPreselectedCharacterId] = useState<string | null>(null);
  const [activePlayer, setActivePlayer] = useState<{
    episode: Episode;
    collectionTitle: string;
    fromWatchlist?: boolean;
  } | null>(null);

  const [recentlyViewed, setRecentlyViewed] = useState<
    Array<{
      id: string;
      showId: string;
      collectionTitle: string;
      title: string;
      episodeNumber: number;
      type?: string;
      coverImage?: string;
    }>
  >(() => safeStorageGetJson("conan_recently_viewed", []));

  const canManage = role === "admin" || role === "moderator";

  const episodesShow = useMemo(
    () => shows.find((s) => s.id === "conan-episodes") || shows[0],
    [shows]
  );

  const moviesShow = useMemo(
    () => shows.find((s) => s.id === "conan-movies"),
    [shows]
  );

  const visibleEpisodes = useMemo(() => {
    const raw = episodesShow?.episodes || [];
    return raw.filter((ep) => (canManage ? true : ep.status !== "draft"));
  }, [episodesShow, canManage]);

  const visibleMovies = useMemo(() => {
    const raw = moviesShow?.episodes || [];
    return raw.filter((ep) => (canManage ? true : ep.status !== "draft"));
  }, [moviesShow, canManage]);

  const seasonProgressList = useMemo(
    () => computeSeasonProgressList(visibleEpisodes, watched, progressMap),
    [visibleEpisodes, watched, progressMap]
  );

  const selectedSeasonSummary = useMemo(
    () =>
      selectedSeason === "all"
        ? null
        : seasonProgressList.find((s) => s.seasonNumber === selectedSeason) || null,
    [seasonProgressList, selectedSeason]
  );

  const arcPlaylists = useMemo(() => {
    const presetsWithCounts = STORY_ARC_PRESETS.map((preset) => ({
      key: preset.key,
      labelAr: preset.labelAr,
      labelEn: preset.labelEn,
      count: visibleEpisodes.filter((ep) => episodeMatchesStoryArc(ep, preset.key)).length,
    }));

    const seenCustom = new Set<string>();
    const customArcs: Array<{ key: string; labelAr: string; labelEn: string; count: number }> = [];
    for (const ep of visibleEpisodes) {
      const cleanArc = (ep.arc || "").trim();
      if (!cleanArc) continue;
      const lower = cleanArc.toLowerCase();
      if (seenCustom.has(lower)) continue;
      // Skip if identical to a curated preset name
      const duplicatesPreset = STORY_ARC_PRESETS.some(
        (p) => p.labelAr.toLowerCase() === lower || p.labelEn.toLowerCase() === lower
      );
      if (duplicatesPreset) continue;
      seenCustom.add(lower);
      const key = `custom:${cleanArc}`;
      customArcs.push({
        key,
        labelAr: cleanArc,
        labelEn: cleanArc,
        count: visibleEpisodes.filter((e) => (e.arc || "").trim().toLowerCase() === lower).length,
      });
    }

    return [...presetsWithCounts, ...customArcs];
  }, [visibleEpisodes]);

  const activeArcMeta = useMemo(() => {
    if (selectedArc === "all") return null;
    return arcPlaylists.find((a) => a.key === selectedArc) || null;
  }, [selectedArc, arcPlaylists]);

  const allPlayableEpisodes = useMemo(() => {
    let list = [...visibleEpisodes];

    if (selectedSeason !== "all") {
      list = list.filter((ep) => (Number(ep.seasonNumber) || 1) === selectedSeason);
    }

    if (selectedArc !== "all") {
      list = list.filter((ep) => episodeMatchesStoryArc(ep, selectedArc));
    }

    if (activeTab === "specials") {
      list = list.filter((ep) => ep.type === "special");
    } else if (canonFilter === "favorites") {
      list = list.filter((ep) => favorites.includes(ep.id));
    } else if (canonFilter === "unwatched") {
      list = list.filter((ep) => !getEpisodeWatchState(ep, watchedSet, progressMap).completed);
    } else if (canonFilter === "in_progress") {
      list = list.filter(
        (ep) => getEpisodeWatchState(ep, watchedSet, progressMap).status === "in_progress"
      );
    } else if (canonFilter === "watched") {
      list = list.filter((ep) => getEpisodeWatchState(ep, watchedSet, progressMap).completed);
    } else if (canonFilter !== "all") {
      if (canonFilter === "filler") {
        list = list.filter((ep) => ep.type === "filler" || ep.type === "anime_original");
      } else {
        list = list.filter((ep) => ep.type === canonFilter);
      }
    }

    if (deferredQuery.trim()) {
      const q = deferredQuery.toLowerCase().trim();
      list = list.filter(
        (ep) =>
          ep.title.toLowerCase().includes(q) ||
          (ep.description || "").toLowerCase().includes(q) ||
          (ep.arc || "").toLowerCase().includes(q) ||
          ep.episodeNumber.toString().includes(q)
      );
    }

    const sorted = [...list];
    if (sortOrder === "top_rated") {
      sorted.sort((a, b) => {
        const ra = episodeRatings[a.id];
        const rb = episodeRatings[b.id];
        const avgDiff = (rb?.average || 0) - (ra?.average || 0);
        if (avgDiff !== 0) return avgDiff;
        const countDiff = (rb?.count || 0) - (ra?.count || 0);
        if (countDiff !== 0) return countDiff;
        return b.episodeNumber - a.episodeNumber;
      });
    } else if (sortOrder === "newest") {
      sorted.sort((a, b) => b.episodeNumber - a.episodeNumber);
    } else {
      sorted.sort((a, b) => {
        const oa = a.orderIndex ?? 0;
        const ob = b.orderIndex ?? 0;
        const aIsTs = oa >= 1_000_000_000_000;
        const bIsTs = ob >= 1_000_000_000_000;
        if (aIsTs && !bIsTs) return -1;
        if (!aIsTs && bIsTs) return 1;
        if (aIsTs && bIsTs && oa !== ob) return ob - oa;
        if (oa !== ob) return oa - ob;
        return b.episodeNumber - a.episodeNumber;
      });
    }
    return sorted;
  }, [
    visibleEpisodes,
    selectedSeason,
    selectedArc,
    activeTab,
    canonFilter,
    deferredQuery,
    sortOrder,
    favorites,
    watchedSet,
    progressMap,
    episodeRatings,
  ]);

  const filteredMovies = useMemo(() => {
    let list = [...visibleMovies];
    if (canonFilter === "favorites") {
      list = list.filter((m) => favorites.includes(m.id));
    } else if (canonFilter === "unwatched") {
      list = list.filter((m) => !getEpisodeWatchState(m, watchedSet, progressMap).completed);
    } else if (canonFilter === "in_progress") {
      list = list.filter(
        (m) => getEpisodeWatchState(m, watchedSet, progressMap).status === "in_progress"
      );
    } else if (canonFilter === "watched") {
      list = list.filter((m) => getEpisodeWatchState(m, watchedSet, progressMap).completed);
    }
    if (deferredQuery.trim()) {
      const q = deferredQuery.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.description || "").toLowerCase().includes(q) ||
          (m.arc || "").toLowerCase().includes(q) ||
          m.episodeNumber.toString().includes(q)
      );
    }
    if (sortOrder === "top_rated") {
      return [...list].sort((a, b) => {
        const ra = episodeRatings[a.id];
        const rb = episodeRatings[b.id];
        const avgDiff = (rb?.average || 0) - (ra?.average || 0);
        if (avgDiff !== 0) return avgDiff;
        const countDiff = (rb?.count || 0) - (ra?.count || 0);
        if (countDiff !== 0) return countDiff;
        return b.episodeNumber - a.episodeNumber;
      });
    }
    return [...list].sort((a, b) => {
      const oa = a.orderIndex ?? 0;
      const ob = b.orderIndex ?? 0;
      const aIsTs = oa >= 1_000_000_000_000;
      const bIsTs = ob >= 1_000_000_000_000;
      if (aIsTs && !bIsTs) return -1;
      if (!aIsTs && bIsTs) return 1;
      if (aIsTs && bIsTs && oa !== ob) return ob - oa;
      return b.episodeNumber - a.episodeNumber;
    });
  }, [
    visibleMovies,
    canonFilter,
    favorites,
    watchedSet,
    progressMap,
    deferredQuery,
    sortOrder,
    episodeRatings,
  ]);

  const favoriteEntries = useMemo(() => {
    const movieMap = new Map(visibleMovies.map((m) => [m.id, m]));
    const epMap = new Map(visibleEpisodes.map((e) => [e.id, e]));
    return favorites
      .map((id) => {
        const movie = movieMap.get(id);
        if (movie) {
          return {
            item: movie,
            isMovie: true,
            collectionTitle: moviesShow?.title || t(language, "featuredMoviesTitle"),
          };
        }
        const ep = epMap.get(id);
        if (ep) {
          return {
            item: ep,
            isMovie: false,
            collectionTitle: episodesShow?.title || t(language, "episodes"),
          };
        }
        return null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [favorites, visibleMovies, visibleEpisodes, moviesShow, episodesShow, language]);

  const watchlistEntries = useMemo(() => {
    const movieMap = new Map(visibleMovies.map((m) => [m.id, m]));
    const epMap = new Map(visibleEpisodes.map((e) => [e.id, e]));
    return watchlist
      .map((id) => {
        const movie = movieMap.get(id);
        if (movie) {
          return {
            item: movie,
            isMovie: true,
            collectionTitle: moviesShow?.title || t(language, "featuredMoviesTitle"),
          };
        }
        const ep = epMap.get(id);
        if (ep) {
          return {
            item: ep,
            isMovie: false,
            collectionTitle: episodesShow?.title || t(language, "episodes"),
          };
        }
        return null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [watchlist, visibleMovies, visibleEpisodes, moviesShow, episodesShow, language]);

  const latestPublishedWork = useMemo(() => {
    const parseReleaseTs = (val?: string) => {
      if (!val) return 0;
      const parsed = Date.parse(val);
      return Number.isNaN(parsed) ? 0 : parsed;
    };
    const parseCreatedTs = (ep: Episode) => {
      if (ep.orderIndex && ep.orderIndex > 1_000_000_000_000) return ep.orderIndex;
      const match = ep.id.match(/^conan-(\d{12,})/);
      return match ? Number(match[1]) : 0;
    };

    const candidates = [
      ...visibleEpisodes
        .filter((e) => e.status !== "draft")
        .map((item) => ({
          item,
          isMovie: item.type === "movie" || item.showId === "conan-movies",
          collectionTitle: episodesShow?.title || t(language, "episodes"),
        })),
      ...visibleMovies
        .filter((m) => m.status !== "draft")
        .map((item) => ({
          item,
          isMovie: true,
          collectionTitle: moviesShow?.title || t(language, "featuredMoviesTitle"),
        })),
    ];

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const createdDiff = parseCreatedTs(b.item) - parseCreatedTs(a.item);
      if (createdDiff !== 0) return createdDiff;
      const dateDiff = parseReleaseTs(b.item.releaseDate) - parseReleaseTs(a.item.releaseDate);
      if (dateDiff !== 0) return dateDiff;
      return b.item.episodeNumber - a.item.episodeNumber;
    });

    return candidates[0];
  }, [visibleEpisodes, visibleMovies, episodesShow, moviesShow, language]);

  const sortedNews = useMemo(() => {
    const list = [...news].sort((a, b) => {
      const ta = Date.parse(a.date || "") || 0;
      const tb = Date.parse(b.date || "") || 0;
      return tb - ta;
    });
    if (!newsSearchQuery.trim()) return list;
    const q = newsSearchQuery.toLowerCase().trim();
    return list.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.date || "").toLowerCase().includes(q)
    );
  }, [news, newsSearchQuery]);

  const specialCount = useMemo(
    () => visibleEpisodes.filter((e) => e.type === "special").length,
    [visibleEpisodes]
  );

  const openStream = (ep: Episode, collectionTitle: string, fromWatchlist = false) => {
    setActivePlayer({ episode: ep, collectionTitle, fromWatchlist });
    const isMovieItem = ep.type === "movie" || ep.showId === "conan-movies";
    trackSiteEvent(isMovieItem ? "play_movie" : "play_episode", {
      targetId: ep.id,
      targetLabel: `${isMovieItem ? "فيلم" : "حلقة"} ${ep.episodeNumber}: ${ep.title}`,
      detail: fromWatchlist ? "من قائمة المشاهدة لاحقاً" : collectionTitle,
      user: memberUser || null,
    });
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("watch", ep.id);
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* ignore history restrictions */
    }
    setRecentlyViewed((prev) => {
      const filtered = prev.filter((item) => item.id !== ep.id);
      const updated = [
        {
          id: ep.id,
          showId: ep.showId || "conan-episodes",
          collectionTitle,
          title: ep.title,
          episodeNumber: ep.episodeNumber,
          type: ep.type,
          coverImage: ep.coverImage,
        },
        ...filtered,
      ].slice(0, 6);
      safeStorageSetJson("conan_recently_viewed", updated);
      return updated;
    });
  };

  const closeStream = useCallback(() => {
    setActivePlayer(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("watch")) {
        url.searchParams.delete("watch");
        window.history.replaceState(null, "", url.toString());
      }
    } catch {
      /* ignore history restrictions */
    }
  }, []);

  const handleCopyShareLink = async (epId: string) => {
    const shareUrl = buildEpisodeShareUrl(epId);
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopiedLinkId(epId);
      trackSiteEvent("share", {
        targetId: epId,
        targetLabel: "نسخ رابط مشاركة",
        user: memberUser || null,
      });
      toast.success(t(language, "linkCopied"));
      window.setTimeout(() => {
        setCopiedLinkId((prev) => (prev === epId ? null : prev));
      }, 1800);
    } else {
      toast.error(t(language, "linkCopyFailed"));
    }
  };

  // Automatically open shared ?watch=<id> episode/movie link on initial load
  useEffect(() => {
    if (didAutoOpenWatchRef.current) return;
    const watchId = new URLSearchParams(window.location.search).get("watch");
    if (!watchId) {
      didAutoOpenWatchRef.current = true;
      return;
    }
    const matchedEp = visibleEpisodes.find((e) => e.id === watchId);
    if (matchedEp) {
      didAutoOpenWatchRef.current = true;
      openStream(matchedEp, episodesShow?.title || t(language, "episodes"));
      return;
    }
    const matchedMovie = visibleMovies.find((m) => m.id === watchId);
    if (matchedMovie) {
      didAutoOpenWatchRef.current = true;
      openStream(matchedMovie, moviesShow?.title || t(language, "featuredMoviesTitle"));
    }
  }, [visibleEpisodes, visibleMovies, episodesShow, moviesShow, language]);

  const paletteItems = useMemo(
    () => [
      ...visibleMovies.map((ep) => ({ ep, collection: moviesShow?.title || t(language, "movies"), isMovie: true })),
      ...visibleEpisodes.map((ep) => ({ ep, collection: episodesShow?.title || t(language, "episodes"), isMovie: false })),
    ],
    [visibleMovies, visibleEpisodes, moviesShow, episodesShow, language]
  );

  const pickRandom = () => {
    const pool = visibleEpisodes.filter((e) => e.status !== "draft");
    const ep = pool[Math.floor(Math.random() * pool.length)];
    if (ep) openStream(ep, episodesShow?.title || t(language, "episodes"));
  };

  const pickRandomMovie = () => {
    const pool = visibleMovies.filter((m) => m.status !== "draft");
    const movie = pool[Math.floor(Math.random() * pool.length)];
    if (movie) openStream(movie, moviesShow?.title || t(language, "featuredMoviesTitle"));
  };

  // Reset pagination whenever the list changes shape
  useEffect(() => setVisibleCount(pageSize), [activeTab, canonFilter, selectedSeason, selectedArc, deferredQuery, sortOrder, pageSize]);

  // Reset Episodes tab to the Conan Works hub when navigating away from Episodes
  useEffect(() => {
    if (activeTab !== "episodes") {
      setSelectedConanWork("hub");
    }
  }, [activeTab]);

  // Track debounced search queries for site-wide analytics
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    const timer = window.setTimeout(() => {
      trackSiteEvent("search", {
        targetId: activeTab,
        targetLabel: q.slice(0, 80),
        detail: `بحث في تبويب ${activeTab}`,
        user: memberUser || null,
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [searchQuery, activeTab, memberUser]);

  // Global shortcuts: Ctrl/⌘+K opens quick search, "/" focuses the search box, Escape closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFavoritesOpen(false);
        setWatchlistOpen(false);
        setArcGuideOpen(false);
        setNotificationsModalOpen(false);
        setSelectedNewsItem(null);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !activePlayer) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    const openPalette = () => setPaletteOpen(true);
    const openFavorites = () => setFavoritesOpen(true);
    const openWatchlist = () => setWatchlistOpen(true);
    const openArcGuide = () => setArcGuideOpen(true);
    const handleClosePlayerEvent = () => closeStream();
    const handleOpenQuizEvent = () => setQuizModalState({ open: true, episode: null, section: "games" });
    const handleOpenGadgetsEvent = () => setQuizModalState({ open: true, episode: null, section: "gadgets" });
    const handleOpenNotificationsEvent = () => {
      setNotificationsModalOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-palette", openPalette);
    window.addEventListener("open-favorites", openFavorites);
    window.addEventListener("open-watchlist", openWatchlist);
    window.addEventListener("open-arc-guide", openArcGuide);
    window.addEventListener("close-player", handleClosePlayerEvent);
    window.addEventListener("open-quiz", handleOpenQuizEvent);
    window.addEventListener("open-gadgets", handleOpenGadgetsEvent);
    window.addEventListener("open-notifications", handleOpenNotificationsEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-palette", openPalette);
      window.removeEventListener("open-favorites", openFavorites);
      window.removeEventListener("open-watchlist", openWatchlist);
      window.removeEventListener("open-arc-guide", openArcGuide);
      window.removeEventListener("close-player", handleClosePlayerEvent);
      window.removeEventListener("open-quiz", handleOpenQuizEvent);
      window.removeEventListener("open-gadgets", handleOpenGadgetsEvent);
      window.removeEventListener("open-notifications", handleOpenNotificationsEvent);
    };
  }, [activePlayer, closeStream]);

  const activePlaylist = useMemo(() => {
    if (!activePlayer) return [];
    if (activePlayer.fromWatchlist && watchlistEntries.length > 0) {
      return watchlistEntries.map((entry) => entry.item);
    }
    const isMovie = activePlayer.episode.showId === "conan-movies" || activePlayer.episode.type === "movie";
    return isMovie ? filteredMovies : allPlayableEpisodes;
  }, [activePlayer, watchlistEntries, filteredMovies, allPlayableEpisodes]);

  const activePlayerIndex = useMemo(() => {
    if (!activePlayer) return -1;
    return activePlaylist.findIndex((item) => item.id === activePlayer.episode.id);
  }, [activePlayer, activePlaylist]);

  const heroTitleText =
    language === "ar"
      ? platformConfig.heroTitleAr || t(language, "heroTitle")
      : platformConfig.heroTitleEn || t(language, "heroTitle");

  const heroDescText =
    language === "ar"
      ? platformConfig.heroDescAr || t(language, "heroDescription")
      : platformConfig.heroDescEn || t(language, "heroDescription");

  const heroArtSrc =
    platformConfig.heroImage !== undefined ? platformConfig.heroImage : HERO_FEATURE_IMAGE;

  const moviesBgLeftSrc =
    resolveImageKey(platformConfig.moviesBgLeft, imageLibrary) ||
    "/assets/aistudio/image_901b8024.png";
  const moviesBgRightSrc =
    resolveImageKey(platformConfig.moviesBgRight, imageLibrary) ||
    "/assets/aistudio/image_11a6cccc.png";

  const latestWorkCoverSrc = useMemo(() => {
    if (latestPublishedWork && resolveImageKey(latestPublishedWork.item.coverImage, imageLibrary)) {
      return latestPublishedWork.item.coverImage;
    }
    return heroArtSrc;
  }, [latestPublishedWork, heroArtSrc, imageLibrary]);

  const activeCharacters = useMemo(
    () => (characters && characters.length > 0 ? characters : CONAN_CHARACTERS),
    [characters]
  );

  const showcaseCharacters = useMemo(() => {
    const withPortrait = activeCharacters.filter((c) =>
      Boolean(resolveImageKey(c.portraitImage, imageLibrary))
    );
    return withPortrait.length > 0 ? withPortrait : activeCharacters.slice(0, 8);
  }, [activeCharacters, imageLibrary]);

  const handleOpenCharacterDossier = useCallback(
    (charId: string) => {
      setPreselectedCharacterId(charId);
      onChangeTab("characters");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [onChangeTab]
  );

  const showHero =
    activeTab === "all" &&
    !searchQuery.trim() &&
    platformConfig.showHeroSection !== false;
  const showAgasaBtn = platformConfig.showAgasaButton !== false;
  const showQuizBtn = platformConfig.showQuizButton !== false;
  const isPhoneHomeClean = phoneMode && activeTab === "all" && !searchQuery.trim();
  const showCharactersSection = activeTab === "characters";
  const showStatsSection = activeTab === "stats";
  const showMoviesSection =
    activeTab === "movies" || (activeTab === "all" && (!phoneMode || Boolean(searchQuery.trim())));
  const showEpisodesSection = activeTab === "all" || activeTab === "episodes" || activeTab === "specials";
  const isConanWorksHubEnabled = platformConfig.showConanWorksHub !== false;
  const showConanWorksHub =
    isConanWorksHubEnabled &&
    activeTab === "episodes" &&
    selectedConanWork === "hub" &&
    !searchQuery.trim() &&
    selectedArc === "all" &&
    selectedSeason === "all" &&
    canonFilter === "all";
  const watchedEpisodesCount = useMemo(
    () => visibleEpisodes.filter((ep) => watchedSet.has(ep.id)).length,
    [visibleEpisodes, watchedSet]
  );
  const showNewsSection = activeTab === "news";
  const showDiscussionsSection = activeTab === "discussions";
  const showMovie29Section = activeTab === "movie29";

  return (
    <div className="w-full">
      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            items={paletteItems}
            onSelect={openStream}
            language={language}
          />
        </Suspense>
      )}

      {quizModalState.open && (
        <Suspense fallback={null}>
          <DetectiveQuizModal
            open={quizModalState.open}
            onClose={() => setQuizModalState((prev) => ({ ...prev, open: false }))}
            questions={triviaQuestions}
            episode={quizModalState.episode}
            characters={characters}
            imageLibrary={imageLibrary}
            language={language}
            phoneMode={phoneMode}
            initialSection={quizModalState.section || "games"}
          />
        </Suspense>
      )}

      {arcGuideOpen && (
        <Suspense fallback={null}>
          <StoryArcGuideModal
            open={arcGuideOpen}
            onClose={() => setArcGuideOpen(false)}
            episodes={visibleEpisodes}
            language={language}
            onActivateArc={(arcKey) => {
              setCanonFilter("all");
              setSelectedSeason("all");
              setSelectedArc(arcKey);
              setSelectedConanWork("detective-conan");
              onChangeTab("episodes");
            }}
            onFilterCanonOnly={() => {
              setSelectedArc("all");
              setSelectedSeason("all");
              setCanonFilter("manga");
              setSelectedConanWork("detective-conan");
              onChangeTab("episodes");
            }}
          />
        </Suspense>
      )}

      {/* Watch Later Queue Modal ("قائمة المشاهدة لاحقاً") */}
      {watchlistOpen && (
        <div
          className={`fixed inset-0 z-[95] flex bg-black/80 backdrop-blur-md modal-fade ${
            phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-4"
          }`}
          onClick={() => setWatchlistOpen(false)}
        >
          <div
            className={`w-full glass-surface border border-white/15 shadow-2xl flex flex-col overflow-hidden ${
              phoneMode
                ? "md:max-w-[440px] max-h-[88vh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
                : "sm:max-w-2xl max-h-[86vh] sm:max-h-[82vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="pt-2.5 pb-1 bg-[#0D121D]/90 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
              </div>
            )}
            <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#0D121D]/90 backdrop-blur-xl">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <ListVideo className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="text-base font-bold text-white truncate">
                    {language === "ar" ? "قائمة المشاهدة لاحقاً" : "Watch Later Queue"}
                  </h2>
                  <span className="text-xs font-mono text-amber-400 tabular-nums">
                    ({watchlistEntries.length})
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {language === "ar"
                    ? "احفظ الحلقات والأفلام لمتابعتها بالترتيب في أي وقت"
                    : "Save episodes and movies in order to watch seamlessly"}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {watchlistEntries.length > 0 && (
                  <>
                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={() => {
                        const first = watchlistEntries[0];
                        if (first) {
                          setWatchlistOpen(false);
                          openStream(
                            first.item,
                            language === "ar" ? "قائمة المشاهدة لاحقاً" : "Watch Later Queue",
                            true
                          );
                        }
                      }}
                      className="glass-btn-active px-3 py-1.5 text-xs font-semibold text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{language === "ar" ? "تشغيل القائمة" : "Play Queue"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearWatchlist();
                        toast(language === "ar" ? "تم تفريغ قائمة المشاهدة لاحقاً" : "Watchlist cleared");
                      }}
                      className="glass-btn px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-red-300 rounded-xl cursor-pointer"
                    >
                      {language === "ar" ? "مسح القائمة" : "Clear"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setWatchlistOpen(false)}
                  className="glass-btn p-2 text-slate-300 hover:text-white rounded-xl cursor-pointer"
                  aria-label={t(language, "close")}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {watchlistEntries.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <Bookmark className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                    {language === "ar"
                      ? "قائمة المشاهدة لاحقاً فارغة حالياً. اضغط على أيقونة الإشارة المرجعية في أي حلقة أو فيلم لإضافته هنا."
                      : "Your Watch Later queue is empty. Tap the bookmark icon on any episode or movie to queue it here."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {watchlistEntries.map(({ item: qItem, isMovie, collectionTitle }, idx) => {
                    const numLabel = isMovie
                      ? `${t(language, "movieLabel")} ${qItem.episodeNumber.toString().padStart(2, "0")}`
                      : `${t(language, "ep")} ${qItem.episodeNumber.toString().padStart(2, "0")}`;
                    const thumbSrc = resolveImageKey(qItem.coverImage, imageLibrary);

                    return (
                      <div
                        key={`wl-${qItem.id}`}
                        className="group bg-[#07090E] border border-white/10 hover:border-amber-400/45 rounded-xl overflow-hidden flex items-center gap-3 p-2.5 transition-colors"
                      >
                        <span className="w-6 text-center text-xs font-mono font-bold text-slate-500 tabular-nums shrink-0">
                          {idx + 1}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setWatchlistOpen(false);
                            openStream(qItem, collectionTitle);
                          }}
                          className="relative w-24 aspect-video rounded-lg overflow-hidden bg-black border border-white/10 shrink-0 cursor-pointer"
                        >
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={qItem.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[11px] font-mono text-slate-500">
                              #{qItem.episodeNumber}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Play className="w-4 h-4 text-white fill-current" />
                          </div>
                        </button>

                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-mono text-amber-400 tabular-nums block">
                            {numLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setWatchlistOpen(false);
                              openStream(qItem, collectionTitle);
                            }}
                            className="text-xs font-bold text-white hover:text-amber-300 truncate block w-full text-start mt-0.5 cursor-pointer"
                          >
                            {qItem.title}
                          </button>
                          {qItem.duration && (
                            <span className="text-[10px] font-mono text-slate-500 block mt-0.5">
                              {qItem.duration}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            removeFromWatchlist(qItem.id);
                            toast(
                              language === "ar"
                                ? "أُزيلت من قائمة المشاهدة لاحقاً"
                                : "Removed from Watch Later"
                            );
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-600/15 transition-colors shrink-0 cursor-pointer"
                          aria-label={language === "ar" ? "إزالة من القائمة" : "Remove from queue"}
                          title={language === "ar" ? "إزالة من القائمة" : "Remove from queue"}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Local Favorites List Modal */}
      {favoritesOpen && (
        <div
          className={`fixed inset-0 z-[95] flex bg-black/80 backdrop-blur-md modal-fade ${
            phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-4"
          }`}
          onClick={() => setFavoritesOpen(false)}
        >
          <div
            className={`w-full glass-surface border border-white/15 shadow-2xl flex flex-col overflow-hidden ${
              phoneMode
                ? "md:max-w-[440px] max-h-[88vh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
                : "sm:max-w-2xl max-h-[86vh] sm:max-h-[82vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="pt-2.5 pb-1 bg-[#0D121D]/90 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
              </div>
            )}
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0D121D]/90 backdrop-blur-xl">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-red-500 fill-current shrink-0" />
                  <h2 className="text-base font-bold text-white truncate">
                    {t(language, "myFavorites")}
                  </h2>
                  <span className="text-xs font-mono text-red-400 tabular-nums">
                    ({favoriteEntries.length})
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{t(language, "savedLocally")}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {favoriteEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearFavorites();
                      toast(t(language, "clearedFavs"));
                    }}
                    className="glass-btn px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-red-300 rounded-xl cursor-pointer"
                  >
                    {t(language, "clearFavorites")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFavoritesOpen(false)}
                  className="glass-btn p-2 text-slate-300 hover:text-white rounded-xl cursor-pointer"
                  aria-label={t(language, "close")}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {favoriteEntries.length === 0 ? (
                <div className="py-12 px-4 text-center">
                  <Heart className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                  <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                    {t(language, "emptyFavorites")}
                  </p>
                </div>
              ) : (
                <div
                  className={`grid gap-3.5 ${
                    phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                  }`}
                >
                  {favoriteEntries.map(({ item: favItem, isMovie, collectionTitle }) => {
                    const numLabel = isMovie
                      ? `${t(language, "movieLabel")} ${favItem.episodeNumber.toString().padStart(2, "0")}`
                      : `${t(language, "ep")} ${favItem.episodeNumber.toString().padStart(2, "0")}`;
                    const thumbSrc = resolveImageKey(favItem.coverImage, imageLibrary);

                    return (
                      <div
                        key={favItem.id}
                        className="group bg-[#07090E] border border-white/10 hover:border-red-500/50 rounded-xl overflow-hidden flex items-center gap-3 p-2.5 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setFavoritesOpen(false);
                            openStream(favItem, collectionTitle);
                          }}
                          className="relative w-24 aspect-video rounded-lg overflow-hidden bg-black border border-white/10 shrink-0 cursor-pointer"
                        >
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={favItem.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[11px] font-mono text-slate-500">
                              #{favItem.episodeNumber}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Play className="w-4 h-4 text-white fill-current" />
                          </div>
                        </button>

                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-mono text-red-400 tabular-nums block">
                            {numLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFavoritesOpen(false);
                              openStream(favItem, collectionTitle);
                            }}
                            className="text-xs font-bold text-white hover:text-red-400 truncate block w-full text-start mt-0.5 cursor-pointer"
                          >
                            {favItem.title}
                          </button>
                          {favItem.duration && (
                            <span className="text-[10px] font-mono text-slate-500 block mt-0.5">
                              {favItem.duration}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            toggleFavorite(favItem.id);
                            toast(t(language, "removedFav"));
                          }}
                          className="p-2 rounded-lg text-red-500 hover:bg-red-600/15 transition-colors shrink-0 cursor-pointer"
                          aria-label={t(language, "removedFav")}
                          title={t(language, "removedFav")}
                        >
                          <Heart className="w-4 h-4 fill-current" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Episode / Movie Personal Watch Notes & Theories Modal */}
      {notesModalTarget && (
        <div
          className={`fixed inset-0 z-[96] flex bg-black/80 backdrop-blur-md modal-fade ${
            phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-4"
          }`}
          onClick={() => setNotesModalTarget(null)}
        >
          <div
            className={`w-full glass-surface border border-white/15 shadow-2xl flex flex-col overflow-hidden ${
              phoneMode
                ? "md:max-w-[440px] max-h-[90vh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
                : "sm:max-w-2xl max-h-[88vh] sm:max-h-[84vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="pt-2.5 pb-1 bg-[#0D121D]/90 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
              </div>
            )}

            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0D121D]/90 backdrop-blur-xl shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="text-base font-bold text-white truncate">
                    {t(language, "personalNotesModalTitle")}
                  </h2>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5 font-mono tabular-nums">
                  {notesModalTarget.episode.type === "movie" ||
                  notesModalTarget.episode.showId === "conan-movies"
                    ? `${t(language, "movieLabel")} ${notesModalTarget.episode.episodeNumber
                        .toString()
                        .padStart(2, "0")}`
                    : `${t(language, "ep")} ${notesModalTarget.episode.episodeNumber
                        .toString()
                        .padStart(2, "0")}`}{" "}
                  · {notesModalTarget.episode.title}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setNotesModalTarget(null)}
                className="glass-btn p-2 text-slate-300 hover:text-white rounded-xl cursor-pointer shrink-0"
                aria-label={t(language, "close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <Suspense
                fallback={
                  <div className="py-10 text-center text-xs text-slate-400">
                    {language === "ar" ? "جاري التحميل..." : "Loading..."}
                  </div>
                }
              >
                <PersonalWatchNotesPanel
                  language={language}
                  phoneMode={phoneMode}
                  memberUser={memberUser}
                  isMemberSigningIn={isMemberSigningIn}
                  onSignInGoogle={onSignInGoogle}
                  lockedEpisode={notesModalTarget}
                  compact
                  showHeader={false}
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Notifications & Email Alerts Bottom-Sheet / Modal */}
      {notificationsModalOpen && (
        <div
          className={`fixed inset-0 z-[105] flex bg-black/80 backdrop-blur-md modal-fade ${
            phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-4"
          }`}
          onClick={() => setNotificationsModalOpen(false)}
        >
          <div
            className={`w-full glass-surface border border-white/15 shadow-2xl flex flex-col overflow-hidden ${
              phoneMode
                ? "md:max-w-[440px] max-h-[90dvh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
                : "sm:max-w-3xl max-h-[88dvh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="pt-2.5 pb-1 bg-[#0D121D]/90 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
              </div>
            )}

            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0D121D]/90 backdrop-blur-xl shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-red-400 flex items-center gap-1.5 mb-0.5">
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>{t(language, "alertsSectionKicker")}</span>
                </p>
                <h2 className="text-base sm:text-lg font-bold text-white truncate">
                  {t(language, "alertsSectionTitle")}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setNotificationsModalOpen(false)}
                className="glass-btn min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 text-slate-300 hover:text-white rounded-xl cursor-pointer shrink-0"
                aria-label={t(language, "close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <NotificationSettingsSection
                language={language}
                phoneMode={phoneMode}
                memberUser={memberUser}
                embedded
              />
            </div>
          </div>
        </div>
      )}

      {/* Full News Dispatch Reader Modal */}
      {selectedNewsItem && (
        <div
          className={`fixed inset-0 z-[105] flex bg-black/80 backdrop-blur-md modal-fade ${
            phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-4"
          }`}
          onClick={() => setSelectedNewsItem(null)}
        >
          <div
            className={`w-full glass-surface border border-white/15 shadow-2xl overflow-y-auto ${
              phoneMode
                ? "md:max-w-[440px] max-h-[90vh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
                : "sm:max-w-2xl max-h-[88vh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="pt-2.5 pb-1 bg-[#0D121D]/90 flex justify-center sticky top-0 z-20">
                <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
              </div>
            )}
            {resolveImageKey(selectedNewsItem.image, imageLibrary) && (
              <div className="aspect-video w-full bg-black overflow-hidden relative">
                <img
                  src={resolveImageKey(selectedNewsItem.image, imageLibrary)}
                  alt={selectedNewsItem.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F18] via-transparent to-transparent" />
              </div>
            )}
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono text-red-400">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{selectedNewsItem.date || "—"}</span>
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                    {selectedNewsItem.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNewsItem(null)}
                  className="glass-btn p-2 rounded-xl text-slate-300 hover:text-white cursor-pointer shrink-0"
                  aria-label={t(language, "close")}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-line">
                {selectedNewsItem.content}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Google Drive & MEGA Video Player Overlay */}
      {activePlayer && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center">
              <div className="w-9 h-9 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <GoogleDrivePlayer
            item={activePlayer.episode}
            collectionTitle={activePlayer.collectionTitle}
            playlist={activePlaylist}
            imageLibrary={imageLibrary}
            ratingSummary={episodeRatings[activePlayer.episode.id]}
            onRate={onRateEpisode}
            onSelectItem={(ep) =>
              openStream(ep, activePlayer.collectionTitle, Boolean(activePlayer.fromWatchlist))
            }
            onOpenQuiz={(ep) => setQuizModalState({ open: true, episode: ep })}
            onClose={closeStream}
            onGoHome={() => {
              closeStream();
              onChangeTab("all");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            hasPrev={activePlayerIndex > 0}
            hasNext={activePlayerIndex !== -1 && activePlayerIndex < activePlaylist.length - 1}
            onPrev={() => {
              if (activePlayerIndex > 0) {
                openStream(activePlaylist[activePlayerIndex - 1], activePlayer.collectionTitle);
              }
            }}
            onNext={() => {
              if (activePlayerIndex !== -1 && activePlayerIndex < activePlaylist.length - 1) {
                openStream(activePlaylist[activePlayerIndex + 1], activePlayer.collectionTitle);
              }
            }}
            memberUser={memberUser || null}
            isMemberSigningIn={isMemberSigningIn}
            onSignInGoogle={onSignInGoogle}
            canModerate={canManage}
          />
        </Suspense>
      )}

      {/* Mobile-First Visual Showcase + Desktop Split-Screen Hero */}
      {showHero && (
        <section className="section-enter relative border-b border-white/10 overflow-hidden bg-[radial-gradient(ellipse_at_top_right,rgba(220,38,38,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(185,28,28,0.08),transparent_55%)]">
          <div
            className={`relative z-10 max-w-6xl mx-auto ${
              phoneMode ? "px-3.5 pt-3 pb-4" : "px-4 sm:px-8 pt-6 pb-10 lg:py-16"
            }`}
          >
            <div
              className={`grid items-center ${
                phoneMode ? "grid-cols-1 gap-3" : "grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10"
              }`}
            >
              {/* Typographic Focus Column (compact on Phone Mode; full editorial hero on Desktop) */}
              <div className={`${phoneMode ? "" : "lg:col-span-6"} flex flex-col justify-center fade-up`}>
                {!phoneMode && (
                  <p className="text-xs sm:text-sm font-bold text-red-400 tracking-wide mb-2.5">
                    {t(language, "heroKicker")}
                  </p>
                )}

                <h1
                  className={`font-bold text-white leading-tight text-balance ${
                    phoneMode ? "text-lg sm:text-xl" : "text-2xl sm:text-4xl lg:text-5xl"
                  }`}
                >
                  {heroTitleText}
                </h1>

                {!phoneMode && (
                  <p className="text-slate-300 leading-relaxed max-w-2xl text-sm sm:text-base mt-3 sm:mt-4">
                    {heroDescText}
                  </p>
                )}

                {phoneMode ? (
                  <div className="grid grid-cols-4 gap-2 pt-3">
                    {showAgasaBtn && (
                      <button
                        type="button"
                        data-sfx="chime"
                        onClick={() => window.dispatchEvent(new Event("open-agasa"))}
                        className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                      >
                        <span className="w-13 h-13 rounded-2xl p-0.5 bg-gradient-to-br from-amber-400 to-orange-600 shadow-[0_6px_18px_-4px_rgba(245,158,11,0.5)]">
                          <img
                            src={AGASA_PORTRAIT_IMAGE}
                            alt={t(language, "askAgasa")}
                            referrerPolicy="no-referrer"
                            className="w-full h-full rounded-[14px] object-cover object-top bg-[#090D16]"
                          />
                        </span>
                        <span className="text-[11px] font-bold text-amber-200 leading-tight truncate max-w-full">
                          {language === "ar" ? "أغاسا" : "Agasa"}
                        </span>
                      </button>
                    )}

                    {showQuizBtn && (
                      <button
                        type="button"
                        data-sfx="deduction"
                        onClick={() => setQuizModalState({ open: true, episode: null, section: "games" })}
                        className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                      >
                        <span className="relative w-13 h-13 rounded-2xl bg-gradient-to-br from-red-600/35 to-rose-950/60 border border-red-400/50 text-red-200 flex items-center justify-center shadow-[0_6px_18px_-4px_rgba(220,38,38,0.45)]">
                          <Gamepad2 className="w-6 h-6" />
                          <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-mono font-extrabold flex items-center justify-center border border-[#07090E]">
                            13
                          </span>
                        </span>
                        <span className="text-[11px] font-bold text-red-200 leading-tight truncate max-w-full">
                          {language === "ar" ? "الفعاليات" : "Arcade"}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={() => setQuizModalState({ open: true, episode: null, section: "gadgets" })}
                      className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                    >
                      <span className="w-13 h-13 rounded-2xl bg-gradient-to-br from-sky-600/35 to-blue-950/60 border border-sky-400/50 text-sky-200 flex items-center justify-center shadow-[0_6px_18px_-4px_rgba(14,165,233,0.4)]">
                        <Wrench className="w-6 h-6" />
                      </span>
                      <span className="text-[11px] font-bold text-sky-200 leading-tight truncate max-w-full">
                        {language === "ar" ? "أدوات التحري" : "Gadgets"}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={pickRandomMovie}
                      disabled={visibleMovies.length === 0}
                      className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform disabled:opacity-45 cursor-pointer"
                    >
                      <span className="w-13 h-13 rounded-2xl bg-white/[0.06] border border-white/15 text-sky-300 flex items-center justify-center">
                        <Clapperboard className="w-6 h-6" />
                      </span>
                      <span className="text-[11px] font-semibold text-slate-200 leading-tight truncate max-w-full">
                        {language === "ar" ? "فيلم" : "Movie"}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={pickRandom}
                      className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                    >
                      <span className="w-13 h-13 rounded-2xl bg-white/[0.06] border border-white/15 text-emerald-300 flex items-center justify-center">
                        <Shuffle className="w-6 h-6" />
                      </span>
                      <span className="text-[11px] font-semibold text-slate-200 leading-tight truncate max-w-full">
                        {language === "ar" ? "عشوائي" : "Random"}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => setWatchlistOpen(true)}
                      className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                    >
                      <span className="relative w-13 h-13 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                        <Bookmark className="w-6 h-6" />
                        {watchlistEntries.length > 0 && (
                          <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-black text-[10px] font-mono font-extrabold flex items-center justify-center border border-[#07090E]">
                            {watchlistEntries.length}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-200 leading-tight truncate max-w-full">
                        {language === "ar" ? "قائمتي" : "Queue"}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => setArcGuideOpen(true)}
                      className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                    >
                      <span className="w-13 h-13 rounded-2xl bg-purple-500/15 border border-purple-400/40 text-purple-300 flex items-center justify-center">
                        <Compass className="w-6 h-6" />
                      </span>
                      <span className="text-[11px] font-semibold text-purple-200 leading-tight truncate max-w-full">
                        {language === "ar" ? "الأركات" : "Arc Guide"}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => onChangeTab("movie29")}
                      className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform cursor-pointer"
                    >
                      <span className="w-13 h-13 rounded-2xl bg-sky-500/20 border border-sky-400/55 text-amber-300 flex items-center justify-center">
                        <Star className="w-6 h-6 fill-current" />
                      </span>
                      <span className="text-[11px] font-bold text-sky-200 leading-tight truncate max-w-full">
                        {language === "ar" ? "فيلم 29" : "Movie 29"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5 sm:gap-3.5 mt-6 lg:mt-8">
                    {latestPublishedWork && (
                      <button
                        type="button"
                        data-sfx="deduction"
                        onClick={() =>
                          openStream(
                            latestPublishedWork.item,
                            latestPublishedWork.collectionTitle
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm bg-transparent hover:bg-red-600/20 text-red-100 hover:text-white border border-red-500/75 hover:border-red-400 shadow-[0_0_16px_-6px_rgba(239,68,68,0.55)] rounded-xl whitespace-nowrap shrink-0 cursor-pointer font-semibold transition-colors active:scale-95 col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-0"
                      >
                        <Play className="w-4 h-4 fill-current text-red-400" />
                        <span>{t(language, "heroPrimaryCta")}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => onChangeTab("movies")}
                      className="inline-flex items-center justify-center gap-2 font-semibold bg-transparent hover:bg-blue-500/15 text-blue-200 hover:text-white border border-blue-400/50 hover:border-blue-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm"
                    >
                      <Clapperboard className="w-4 h-4 text-blue-400" />
                      <span className="truncate">{t(language, "heroSecondaryCta")}</span>
                    </button>

                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={pickRandom}
                      className="inline-flex items-center justify-center gap-2 font-semibold bg-transparent hover:bg-emerald-500/15 text-emerald-200 hover:text-white border border-emerald-400/50 hover:border-emerald-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 group/rnd min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm"
                    >
                      <Shuffle className="w-4 h-4 text-emerald-400 transition-transform duration-300 group-hover/rnd:rotate-180" />
                      <span className="truncate">{t(language, "randomPick")}</span>
                    </button>

                    {showQuizBtn && (
                      <button
                        type="button"
                        data-sfx="deduction"
                        onClick={() => setQuizModalState({ open: true, episode: null, section: "games" })}
                        className="inline-flex items-center justify-center gap-2 font-semibold bg-transparent hover:bg-red-500/15 text-red-200 hover:text-white border border-red-500/45 hover:border-red-400 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm"
                      >
                        <Brain className="w-4 h-4 text-red-400" />
                        <span className="truncate">{t(language, "detectiveQuiz")}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-sfx="deduction"
                      onClick={() => setQuizModalState({ open: true, episode: null, section: "gadgets" })}
                      className="inline-flex items-center justify-center gap-2 font-semibold bg-transparent hover:bg-sky-500/15 text-sky-200 hover:text-white border border-sky-400/50 hover:border-sky-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm"
                    >
                      <Wrench className="w-4 h-4 text-sky-400" />
                      <span className="truncate">
                        {language === "ar" ? "أدوات التحري" : "Detective Gadgets"}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => setArcGuideOpen(true)}
                      className="inline-flex items-center justify-center gap-2 font-semibold bg-transparent hover:bg-purple-500/15 text-purple-200 hover:text-white border border-purple-400/50 hover:border-purple-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm"
                    >
                      <Compass className="w-4 h-4 text-purple-400" />
                      <span className="truncate">
                        {language === "ar" ? "دليل القصة والأركات" : "Story Arc Guide"}
                      </span>
                    </button>

                    {showAgasaBtn && (
                      <button
                        type="button"
                        data-sfx="chime"
                        onClick={() => window.dispatchEvent(new Event("open-agasa"))}
                        className="inline-flex items-center justify-center gap-2 font-semibold bg-transparent hover:bg-amber-500/15 text-amber-200 hover:text-white border border-amber-400/50 hover:border-amber-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 min-h-[44px] sm:min-h-0 px-4 py-2.5 text-xs sm:text-sm"
                      >
                        <img
                          src={AGASA_PORTRAIT_IMAGE}
                          alt={t(language, "askAgasa")}
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 rounded-full object-cover object-top bg-[#090D16] border border-amber-300/60 shrink-0"
                        />
                        <span className="truncate">{t(language, "askAgasa")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => onChangeTab("movie29")}
                      className="inline-flex items-center justify-center gap-2 font-semibold bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 hover:text-white border border-sky-400/60 hover:border-sky-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm"
                    >
                      <Star className="w-4 h-4 text-amber-400 fill-current" />
                      <span className="truncate">
                        {language === "ar" ? "تقييم فيلم 29" : "Rate Movie 29"}
                      </span>
                    </button>
                  </div>
                )}

                {/* Quick Detective Cast Portrait Row in Hero (Desktop only; Phone shows Characters shelf right below) */}
                {!phoneMode && showcaseCharacters.length > 0 && (
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <div className="flex items-center -space-x-2 rtl:space-x-reverse">
                      {showcaseCharacters.slice(0, 8).map((char) => {
                        const src = resolveImageKey(char.portraitImage, imageLibrary);
                        if (!src) return null;
                        const cName = language === "ar" ? char.nameAr : char.nameEn;
                        return (
                          <button
                            key={`hero-cast-${char.id}`}
                            type="button"
                            data-sfx="tab"
                            onClick={() => handleOpenCharacterDossier(char.id)}
                            title={cName}
                            aria-label={cName}
                            className="w-9 h-9 rounded-full overflow-hidden bg-[#04060d] border border-white/25 hover:border-red-400 ring-2 ring-[#07090E] transition-transform duration-200 hover:scale-115 hover:z-10 cursor-pointer shrink-0"
                          >
                            <img
                              src={src}
                              alt={cName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => onChangeTab("characters")}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-transparent hover:bg-pink-500/15 text-pink-200 hover:text-white border border-pink-400/45 hover:border-pink-300 transition-colors active:scale-95 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-pink-400" />
                      <span>{t(language, "navCharacters")}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-pink-400" />
                    </button>
                  </div>
                )}
              </div>

              {/* 16:9 Latest Release Showcase Screen (Placed FIRST above the fold on Mobile) */}
              <div className={`${phoneMode ? "order-first" : "order-first lg:order-none lg:col-span-6"} fade-up`} style={{ animationDelay: "80ms" }}>
                <div
                  role={latestPublishedWork ? "button" : undefined}
                  data-sfx={latestPublishedWork ? "deduction" : undefined}
                  onClick={() => {
                    if (latestPublishedWork) {
                      openStream(
                        latestPublishedWork.item,
                        latestPublishedWork.collectionTitle
                      );
                    }
                  }}
                  className={`group w-full aspect-video rounded-xl overflow-hidden border latest-neon-frame bg-[#090D16] relative shadow-2xl transition-all duration-300 ${
                    latestPublishedWork ? "cursor-pointer" : ""
                  }`}
                >
                  <ImageKeySlot
                    src={latestWorkCoverSrc}
                    alt={latestPublishedWork?.item.title || t(language, "brandName")}
                    numberLabel={
                      latestPublishedWork
                        ? latestPublishedWork.isMovie
                          ? `${t(language, "movieLabel")} ${latestPublishedWork.item.episodeNumber}`
                          : `${t(language, "ep")} ${latestPublishedWork.item.episodeNumber}`
                        : "HERO KEY"
                    }
                    variant="hero"
                    canEditKey={canManage}
                    onSaveKey={(key) => {
                      if (latestPublishedWork) {
                        void onUpdateEpisode(latestPublishedWork.item.id, { coverImage: key });
                      } else {
                        onUpdatePlatformConfig({ heroImage: key });
                      }
                    }}
                    imageLibrary={imageLibrary}
                    language={language}
                    className="object-center"
                  />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[5] rounded-xl ring-1 ring-inset ring-red-400/75 shadow-[inset_0_0_22px_rgba(239,68,68,0.45)]"
                  />

                  {latestPublishedWork && (
                    <>
                      <div className="absolute top-3 start-3 z-10 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-red-400/60 shadow-[0_0_12px_rgba(239,68,68,0.35)] text-[11px] font-semibold text-white pointer-events-none">
                        <span className="w-2 h-2 rounded-full bg-red-500 latest-dot-blink" />
                        <span>{t(language, "latestRelease")}</span>
                      </div>

                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                        <span className="w-14 h-14 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-2xl border border-white/20">
                          <Play className="w-6 h-6 fill-current" />
                        </span>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/95 via-black/65 to-transparent pointer-events-none" />
                      <div className="absolute bottom-3.5 inset-x-4 flex items-end justify-between gap-3 pointer-events-none z-10">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-red-400 tabular-nums">
                            <span className="font-bold">
                              {latestPublishedWork.isMovie
                                ? `${t(language, "movieLabel")} ${latestPublishedWork.item.episodeNumber
                                    .toString()
                                    .padStart(2, "0")}`
                                : `${t(language, "ep")} ${latestPublishedWork.item.episodeNumber
                                    .toString()
                                    .padStart(2, "0")}`}
                            </span>
                            {latestPublishedWork.item.type && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-300">
                                  {translateEpisodeType(latestPublishedWork.item.type, language)}
                                </span>
                              </>
                            )}
                            {latestPublishedWork.item.releaseDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-400">
                                  {latestPublishedWork.item.releaseDate}
                                </span>
                              </>
                            )}
                          </div>
                          <h2 className="text-sm sm:text-base font-bold text-white truncate mt-0.5 group-hover:text-red-300 transition-colors">
                            {latestPublishedWork.item.title}
                          </h2>
                        </div>

                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold shrink-0 shadow-lg">
                          <Play className="w-3 h-3 fill-current" />
                          <span>{t(language, "watchNow")}</span>
                        </span>
                      </div>
                    </>
                  )}

                  {!latestPublishedWork && resolveImageKey(heroArtSrc, imageLibrary) && (
                    <>
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
                      <div className="absolute bottom-3.5 inset-x-4 flex items-center justify-between text-xs text-slate-200 pointer-events-none">
                        <span className="font-semibold">
                          {language === "ar"
                            ? "المحقق كونان · 1996 – مستمر"
                            : "Detective Conan · 1996 – Ongoing"}
                        </span>
                        <span className="font-mono text-red-400 tabular-nums">IMDb 8.5</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Glass Metrics Strip (Single compact row in Phone Mode) */}
            {platformConfig.showMetricsStrip !== false && (
            <div
              className={`grid glass-surface border border-white/15 rounded-2xl ${
                phoneMode
                  ? "grid-cols-4 mt-4 divide-x divide-x-reverse divide-white/10"
                  : "grid-cols-2 mt-10 divide-y divide-white/10 lg:grid-cols-4 lg:divide-y-0 lg:divide-x lg:divide-x-reverse"
              }`}
            >
              <div className={phoneMode ? "px-2 py-2.5 text-center" : "p-4 sm:p-5"}>
                <span className={`${phoneMode ? "text-[11px]" : "text-xs"} text-slate-400 block truncate`}>
                  {t(language, "statEpisodes")}
                </span>
                <span
                  className={`${
                    phoneMode ? "text-base" : "text-xl sm:text-2xl"
                  } font-bold text-white font-mono tabular-nums mt-0.5 block`}
                >
                  {visibleEpisodes.length}
                </span>
              </div>
              <div className={phoneMode ? "px-2 py-2.5 text-center" : "p-4 sm:p-5"}>
                <span className={`${phoneMode ? "text-[11px]" : "text-xs"} text-slate-400 block truncate`}>
                  {t(language, "statMovies")}
                </span>
                <span
                  className={`${
                    phoneMode ? "text-base" : "text-xl sm:text-2xl"
                  } font-bold text-white font-mono tabular-nums mt-0.5 block`}
                >
                  {visibleMovies.length}
                </span>
              </div>
              <div className={phoneMode ? "px-2 py-2.5 text-center" : "p-4 sm:p-5"}>
                <span className={`${phoneMode ? "text-[11px]" : "text-xs"} text-slate-400 block truncate`}>
                  {t(language, "statSpecials")}
                </span>
                <span
                  className={`${
                    phoneMode ? "text-base" : "text-xl sm:text-2xl"
                  } font-bold text-white font-mono tabular-nums mt-0.5 block`}
                >
                  {specialCount}
                </span>
              </div>
              <div
                role="button"
                tabIndex={0}
                data-sfx="deduction"
                onClick={() => setQuizModalState({ open: true, episode: null })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setQuizModalState({ open: true, episode: null });
                  }
                }}
                className={`${
                  phoneMode ? "px-2 py-2.5 text-center" : "p-4 sm:p-5"
                } cursor-pointer hover:bg-white/[0.04] transition-colors rounded-ee-2xl`}
              >
                <span className={`${phoneMode ? "text-[11px]" : "text-xs"} text-slate-400 block truncate`}>
                  {t(language, "statEvents")}
                </span>
                <span
                  className={`${
                    phoneMode ? "text-sm" : "text-xl sm:text-2xl"
                  } font-bold text-red-400 font-display mt-0.5 block truncate`}
                >
                  {t(language, "statEventsVal")}
                </span>
              </div>
            </div>
            )}
          </div>
        </section>
      )}

      {/* Full-bleed Movies Tab Backdrop using the two uploaded Conan movie posters */}
      {activeTab === "movies" && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
        >
          <div className="absolute inset-0 grid grid-cols-1 md:grid-cols-2">
            <img
              src={moviesBgLeftSrc}
              alt=""
              className="w-full h-full object-cover object-top opacity-35"
              loading="eager"
            />
            <img
              src={moviesBgRightSrc}
              alt=""
              className="hidden md:block w-full h-full object-cover object-center opacity-35"
              loading="eager"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-b from-[#070A12]/80 via-[#070A12]/72 to-[#070A12]/92" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_20%,rgba(7,10,18,0.82)_100%)]" />
        </div>
      )}

      {/* Main Content Container */}
      <div
        key={activeTab}
        className={`relative z-10 section-enter max-w-6xl mx-auto ${
          phoneMode ? "px-3.5 py-6 space-y-8" : "px-4 sm:px-8 py-10 space-y-12"
        }`}
      >
        {/* Member Welcome Note */}
        {memberUser && (
          <div
            className={`text-xs text-slate-400 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pb-3 border-b border-white/[0.07] ${
              phoneMode ? "-mb-2" : "-mb-6"
            }`}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
              <span className="shrink-0 leading-normal">{t(language, "welcomeMember")}</span>
              <strong
                dir="auto"
                title={memberIdentity.displayName || memberUser.email || ""}
                className={`text-white font-semibold tracking-wide truncate leading-normal ${
                  phoneMode ? "max-w-[210px]" : "max-w-[280px] md:max-w-md lg:max-w-lg"
                }`}
              >
                {memberIdentity.displayName || memberUser.email}
              </strong>
            </span>
            <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0 leading-normal">
              {t(language, "memberStatus")}
            </span>
          </div>
        )}

        {/* Workspace Search, Filter & Language Toolbar (Hidden in News, Characters, Stats, Discussions & Movie 29 tabs) */}
        {!showNewsSection && !showCharactersSection && !showStatsSection && !showDiscussionsSection && !showMovie29Section && (
        <div
          className={`flex justify-between gap-3 pb-5 border-b border-white/10 ${
            phoneMode ? "flex-col items-stretch" : "flex-col lg:flex-row lg:items-center gap-4 pb-6"
          }`}
        >
          {/* Search Input (with smooth focus glow & scale animation) */}
          <div className={`relative w-full group/search ${phoneMode ? "" : "lg:w-80"}`}>
            <input
              type="text"
              ref={searchRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(language, "searchPlaceholder")}
              className={`w-full glass-surface border border-white/15 focus:border-red-500/90 focus:shadow-[0_0_24px_-4px_rgba(220,38,38,0.48)] px-4 pr-10 text-white placeholder:text-slate-400 outline-none transition-all duration-200 origin-center ${
                phoneMode
                  ? "rounded-full py-2.5 min-h-[44px] text-sm bg-[#0C111E]/90"
                  : "rounded-xl py-2.5 text-sm focus:scale-[1.015]"
              }`}
            />
            <Search className="w-4 h-4 text-slate-400 group-focus-within/search:text-red-400 transition-colors absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchRef.current?.focus();
                }}
                aria-label={t(language, "clearSearch")}
                title={t(language, "clearSearch")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Interactive Filters, Season Selector, Sort & Tools (Compact in Phone Mode Home) */}
          <div className={phoneMode ? "flex flex-col gap-2.5" : "flex flex-wrap items-center gap-2.5"}>
            {activeTab !== "specials" && !isPhoneHomeClean && (
              <div
                className={
                  phoneMode
                    ? "flex items-center gap-1.5 overflow-x-auto hide-scrollbar scroll-strip -mx-3.5 px-3.5 scroll-px-3.5 pb-0.5"
                    : "glass-surface flex items-center gap-1 p-1 border border-white/15 rounded-xl max-w-full overflow-x-auto hide-scrollbar"
                }
              >
                {(
                  (activeTab === "movies"
                    ? [
                        { key: "all", label: t(language, "all") },
                        { key: "favorites", label: t(language, "favorites") },
                        { key: "in_progress", label: t(language, "inProgressFilter") },
                        { key: "watched", label: t(language, "watchedFilter") },
                        { key: "unwatched", label: t(language, "unwatched") },
                      ]
                    : [
                        { key: "all", label: t(language, "all") },
                        { key: "manga", label: t(language, "mangaCanon") },
                        { key: "special", label: t(language, "specials") },
                        { key: "filler", label: t(language, "filler") },
                        { key: "favorites", label: t(language, "favorites") },
                        { key: "in_progress", label: t(language, "inProgressFilter") },
                        { key: "watched", label: t(language, "watchedFilter") },
                        { key: "unwatched", label: t(language, "unwatched") },
                      ]) as ReadonlyArray<{
                    key:
                      | "all"
                      | "manga"
                      | "special"
                      | "filler"
                      | "favorites"
                      | "unwatched"
                      | "in_progress"
                      | "watched";
                    label: string;
                  }>
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-sfx="tab"
                    onClick={() => setCanonFilter(item.key)}
                    className={`px-3.5 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                      phoneMode ? "min-h-[40px] py-2" : "py-1.5 rounded-lg"
                    } ${
                      canonFilter === item.key
                        ? "glass-btn-active text-white"
                        : "glass-btn text-slate-200 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            <div className={phoneMode ? "grid grid-cols-2 gap-2" : "contents"}>
              {activeTab !== "movies" && seasonProgressList.length > 0 && (
                <div className="relative inline-flex items-center">
                  <select
                    value={selectedSeason === "all" ? "all" : String(selectedSeason)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedSeason(val === "all" ? "all" : Number(val));
                    }}
                    aria-label={t(language, "allSeasons")}
                    className={`w-full appearance-none glass-surface hover:border-red-500/50 border border-white/15 focus:border-red-500/70 rounded-xl ps-3 pe-8 text-xs font-medium text-slate-100 outline-none cursor-pointer transition-colors font-mono tabular-nums ${
                      phoneMode ? "min-h-[44px] py-2.5" : "py-2"
                    }`}
                  >
                    <option value="all" className="bg-[#0D111A] text-white">
                      {t(language, "allSeasons")}
                    </option>
                    {seasonProgressList.map((s) => (
                      <option
                        key={`opt-season-${s.seasonNumber}`}
                        value={String(s.seasonNumber)}
                        className="bg-[#0D111A] text-white"
                      >
                        {t(language, "seasonNumberLabel")} {s.seasonNumber} ({s.completionPct}%)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                </div>
              )}

              {(showEpisodesSection || showMoviesSection) && (
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((prev) =>
                      prev === "sequential"
                        ? "newest"
                        : prev === "newest"
                        ? "top_rated"
                        : "sequential"
                    )
                  }
                  className={`glass-btn inline-flex items-center justify-center gap-2 px-3.5 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                    phoneMode ? "min-h-[44px] py-2.5" : "py-2"
                  } ${
                    sortOrder === "top_rated"
                      ? "text-amber-300 border-amber-500/45"
                      : "text-slate-100"
                  }`}
                >
                  {sortOrder === "top_rated" ? (
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-current" />
                  ) : (
                    <ArrowUpDown className="w-3.5 h-3.5 text-red-400" />
                  )}
                  <span>
                    {sortOrder === "newest"
                      ? t(language, "sortNewest")
                      : sortOrder === "top_rated"
                      ? t(language, "sortTopRated")
                      : t(language, "sortSequential")}
                  </span>
                </button>
              )}

              {(showEpisodesSection || showMoviesSection) && !isPhoneHomeClean && (
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setShowProgressTracker((prev) => !prev)}
                  aria-pressed={showProgressTracker}
                  className={`inline-flex items-center justify-center gap-2 px-3 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                    phoneMode ? "col-span-2 min-h-[44px] py-2.5" : "py-2"
                  } ${
                    showProgressTracker
                      ? "glass-btn-active text-white"
                      : "glass-btn text-slate-100 hover:text-white"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-red-400" />
                  <span>
                    {showProgressTracker
                      ? t(language, "hideTracker")
                      : t(language, "viewFullTracker")}
                  </span>
                </button>
              )}
            </div>

            {!phoneMode && (
              <>
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => onChangeTab("characters")}
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 hover:text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-red-400" />
                  <span>{t(language, "navCharacters")}</span>
                </button>

                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => onChangeTab("stats")}
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 hover:text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t(language, "navStats")}</span>
                </button>

                <button
                  type="button"
                  data-sfx="deduction"
                  onClick={() =>
                    setQuizModalState({
                      open: true,
                      episode: activePlayer?.episode ?? null,
                    })
                  }
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-200 hover:text-white border-red-500/40 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Brain className="w-3.5 h-3.5 text-red-400" />
                  <span>{t(language, "detectiveQuiz")}</span>
                </button>

                <button
                  type="button"
                  data-sfx="chime"
                  onClick={() => window.dispatchEvent(new Event("open-agasa"))}
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-amber-200 hover:text-white border-amber-400/35 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <img
                    src={AGASA_PORTRAIT_IMAGE}
                    alt={t(language, "askAgasa")}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 rounded-full object-cover object-top bg-[#090D16] shrink-0"
                  />
                  <span>{t(language, "askAgasa")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFavoritesOpen(true)}
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 hover:text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Heart className={`w-3.5 h-3.5 text-red-500 ${favoriteEntries.length > 0 ? "fill-current" : ""}`} />
                  <span>{t(language, "myFavorites")}</span>
                  {favoriteEntries.length > 0 && (
                    <span className="text-[11px] font-mono text-red-400 tabular-nums">
                      ({favoriteEntries.length})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setWatchlistOpen(true)}
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 hover:text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bookmark className={`w-3.5 h-3.5 text-amber-400 ${watchlistEntries.length > 0 ? "fill-current" : ""}`} />
                  <span>{language === "ar" ? "المشاهدة لاحقاً" : "Watch Later"}</span>
                  {watchlistEntries.length > 0 && (
                    <span className="text-[11px] font-mono text-amber-400 tabular-nums">
                      ({watchlistEntries.length})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setArcGuideOpen(true)}
                  className="glass-btn inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-purple-200 hover:text-white border-purple-400/30 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-purple-400" />
                  <span>{language === "ar" ? "دليل الأركات" : "Arc Guide"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="glass-btn hidden sm:inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                  title="Ctrl + K"
                >
                  <Command className="w-3.5 h-3.5 text-red-400" />
                  <span>{t(language, "quickSearch")}</span>
                  <kbd className="text-[10px] font-mono text-slate-400">Ctrl K</kbd>
                </button>

                <button
                  type="button"
                  onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
                  className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-100 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-red-400" />
                  <span>{t(language, "languageToggle")}</span>
                </button>
              </>
            )}
          </div>
        </div>
        )}

        {/* Collapsible Season & Movie Progress Tracker */}
        {!isPhoneHomeClean && !showNewsSection && !showCharactersSection && !showStatsSection && !showDiscussionsSection && !showMovie29Section && showProgressTracker && (
          <Suspense fallback={null}>
            <SeasonMovieProgressTracker
              episodes={visibleEpisodes}
              movies={visibleMovies}
              episodesCollectionTitle={episodesShow?.title || t(language, "episodes")}
              moviesCollectionTitle={moviesShow?.title || t(language, "featuredMoviesTitle")}
              language={language}
              phoneMode={phoneMode}
              compact
              defaultTab={activeTab === "movies" ? "movies" : "seasons"}
              selectedSeason={selectedSeason}
              onSelectSeasonFilter={(season) => {
                setSelectedSeason(season);
                if (season !== "all") {
                  setSelectedConanWork("detective-conan");
                }
                if (season !== "all" && activeTab === "movies") {
                  onChangeTab("episodes");
                }
              }}
              onPlayEpisode={openStream}
            />
          </Suspense>
        )}

        {/* Dedicated User Statistics Center */}
        {showStatsSection && (
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <UserStatsCenter
              shows={shows}
              episodeRatings={episodeRatings}
              memberUser={memberUser ?? null}
              isMemberSigningIn={isMemberSigningIn}
              onSignInGoogle={onSignInGoogle || (() => {})}
              language={language}
              onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
              phoneMode={phoneMode}
              onPlayEpisode={openStream}
            />
          </Suspense>
        )}

        {/* Dedicated Searchable Character Directory */}
        {showCharactersSection && (
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <CharacterDirectory
              characters={characters}
              imageLibrary={imageLibrary}
              language={language}
              onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
              phoneMode={phoneMode}
              episodes={visibleEpisodes}
              movies={visibleMovies}
              episodesCollectionTitle={episodesShow?.title || t(language, "episodes")}
              moviesCollectionTitle={moviesShow?.title || t(language, "featuredMoviesTitle")}
              onPlayEpisode={openStream}
              initialCharacterId={preselectedCharacterId}
              onClearInitialCharacter={() => setPreselectedCharacterId(null)}
              onJumpToArchiveSearch={(query, isMovie) => {
                setCanonFilter("all");
                setSearchQuery(query);
                onChangeTab(isMovie ? "movies" : "episodes");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </Suspense>
        )}

        {/* Real Community Discussions Forum ("المناقشات") */}
        {showDiscussionsSection && (
          <CommunityDiscussionsSection
            language={language}
            memberUser={memberUser || null}
            isMemberSigningIn={isMemberSigningIn}
            isStaffAuthorized={canManage}
            onSignInGoogle={onSignInGoogle || (() => {})}
          />
        )}

        {/* Movie 29 Rating & Opinion Discussion Event */}
        {showMovie29Section && (
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <Movie29RatingEvent
              language={language}
              phoneMode={phoneMode}
              memberUser={memberUser || null}
              isMemberSigningIn={isMemberSigningIn}
              isStaffAuthorized={canManage}
              staffToken={staffToken}
              onSignInGoogle={onSignInGoogle}
              onBack={() => onChangeTab("all")}
            />
          </Suspense>
        )}

        {/* Dedicated News Room View ("غرفة الأخبار") */}
        {showNewsSection && (
          <section className="space-y-8">
            <div
              className={`flex justify-between gap-4 pb-6 border-b border-white/10 ${
                phoneMode ? "flex-col items-stretch" : "flex-col md:flex-row md:items-end"
              }`}
            >
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono text-red-400 mb-2">
                  <Newspaper className="w-4 h-4" />
                  <span>{t(language, "navNews")}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">
                  {t(language, "newsRoomTitle")}
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  {t(language, "newsRoomSubtitle")}
                </p>
              </div>

              <div className={`flex items-center gap-2.5 w-full ${phoneMode ? "" : "md:w-auto"}`}>
                <div className={`relative flex-1 group/news-search ${phoneMode ? "" : "md:w-72"}`}>
                  <input
                    type="text"
                    value={newsSearchQuery}
                    onChange={(e) => setNewsSearchQuery(e.target.value)}
                    placeholder={t(language, "newsSearchPlaceholder")}
                    className={`w-full glass-surface border border-white/15 focus:border-red-500/90 focus:scale-[1.015] focus:shadow-[0_0_24px_-4px_rgba(220,38,38,0.48)] rounded-xl px-4 pr-10 text-white placeholder:text-slate-400 outline-none transition-all duration-200 origin-center ${
                      phoneMode ? "min-h-[46px] py-3 text-base" : "py-2.5 text-sm"
                    }`}
                  />
                  <Search className="w-4 h-4 text-slate-400 group-focus-within/news-search:text-red-400 transition-colors absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <button
                  type="button"
                  onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
                  className="glass-btn min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-100 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-red-400" />
                  <span>{t(language, "languageToggle")}</span>
                </button>
              </div>
            </div>

            {sortedNews.length === 0 ? (
              <div className="glass-surface border border-white/12 rounded-2xl p-14 text-center space-y-3">
                <Newspaper className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-sm text-slate-400">{t(language, "noNewsYet")}</p>
              </div>
            ) : (
              <div
                className={`grid gap-5 ${
                  phoneMode ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                }`}
              >
                {sortedNews.map((item, idx) => {
                  const thumbSrc = resolveImageKey(item.image, imageLibrary);
                  const isFeatured =
                    !phoneMode && idx === 0 && !newsSearchQuery.trim() && sortedNews.length > 1;
                  return (
                    <article
                      key={item.id}
                      onClick={() => setSelectedNewsItem(item)}
                      className={`group glass-surface card-in card-lift border border-white/12 hover:border-red-500/60 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer ${
                        isFeatured ? "md:col-span-2 lg:col-span-3 lg:flex-row" : ""
                      }`}
                    >
                      <div
                        className={`bg-[#090D16] overflow-hidden relative shrink-0 ${
                          isFeatured ? "lg:w-1/2 aspect-video lg:aspect-auto lg:min-h-[260px]" : "aspect-video w-full"
                        }`}
                      >
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0E1422] via-[#131929] to-[#1D0F14] p-6">
                            <Newspaper className="w-9 h-9 text-red-500/70 mb-2" />
                            <span className="text-[11px] font-mono text-slate-500">
                              {t(language, "navNews")}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-5 sm:p-6 flex flex-col justify-between flex-1">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-mono text-red-400 mb-2">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{item.date || "—"}</span>
                          </div>
                          <h2 className="text-base sm:text-lg font-bold text-white group-hover:text-red-400 transition-colors line-clamp-2">
                            {item.title}
                          </h2>
                          <p className="text-xs sm:text-sm text-slate-400 mt-2.5 leading-relaxed line-clamp-3">
                            {item.content}
                          </p>
                        </div>

                        <div className="pt-4 mt-4 border-t border-white/5 flex items-center justify-between text-xs font-semibold text-red-400">
                          <span>{t(language, "readMore")}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Homepage Detective Conan Characters Showcase (Desktop Home only; Phone has dedicated Characters tab) */}
        {activeTab === "all" && !phoneMode && !searchQuery.trim() && platformConfig.showCharactersShowcase !== false && showcaseCharacters.length > 0 && (
          <section className="fade-up">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
              <div>
                <p className="text-xs font-mono text-red-400 mb-1">
                  {language === "ar"
                    ? "ملفات الشخصيات · عالم المحقق كونان"
                    : "DETECTIVE CONAN DOSSIERS"}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  {language === "ar"
                    ? "شخصيات المحقق كونان"
                    : "Featured Characters"}
                </h2>
              </div>

              <button
                type="button"
                data-sfx="tab"
                onClick={() => onChangeTab("characters")}
                className="glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-slate-100 hover:text-white self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-red-400" />
                <span>
                  {language === "ar"
                    ? "عرض دليل الشخصيات الكامل"
                    : "Open Full Character Directory"}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-red-400" />
              </button>
            </div>

            <div className={`flex gap-3.5 overflow-x-auto pb-3 hide-scrollbar ${phoneMode ? "-mx-3.5 px-3.5 scroll-px-3.5 snap-x snap-mandatory scroll-smooth" : "gap-4"}`}>
              {showcaseCharacters.map((char, idx) => {
                const portrait = resolveImageKey(char.portraitImage, imageLibrary);
                const cName = language === "ar" ? char.nameAr : char.nameEn;
                const cAlias = language === "ar" ? char.aliasAr : char.aliasEn;
                const cFaction =
                  language === "ar" ? char.affiliationLabelAr : char.affiliationLabelEn;

                return (
                  <article
                    key={`home-char-${char.id}`}
                    style={{ animationDelay: `${(idx % 10) * 35}ms` }}
                    onClick={() => handleOpenCharacterDossier(char.id)}
                    className={`group flex-none glass-surface card-in card-lift border border-white/15 hover:border-red-500/60 rounded-2xl overflow-hidden cursor-pointer flex flex-col justify-between ${
                      phoneMode ? "w-40 snap-start" : "w-52 sm:w-56"
                    }`}
                  >
                    <div>
                      <div
                        className="aspect-[4/3] w-full overflow-hidden relative bg-[#04060d] border-b border-white/10"
                        style={{
                          backgroundImage: `radial-gradient(circle at 50% 38%, ${char.accentColor}38 0%, rgba(4,6,13,0.96) 72%)`,
                        }}
                      >
                        {portrait ? (
                          <img
                            src={portrait}
                            alt={cName}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover object-[50%_18%] transition-transform duration-500 group-hover:scale-105"
                            style={{
                              WebkitMaskImage:
                                "radial-gradient(ellipse 92% 92% at 50% 46%, rgba(0,0,0,1) 62%, rgba(0,0,0,0.85) 84%, transparent 100%)",
                              maskImage:
                                "radial-gradient(ellipse 92% 92% at 50% 46%, rgba(0,0,0,1) 62%, rgba(0,0,0,0.85) 84%, transparent 100%)",
                            }}
                          />
                        ) : null}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#090D16] via-[#090D16]/20 to-transparent pointer-events-none" />
                      </div>

                      <div className="p-3.5">
                        <span className="text-[11px] font-mono text-red-400 font-semibold block truncate">
                          {cFaction}
                        </span>
                        <h3 className="text-sm font-bold text-white mt-1 line-clamp-1 group-hover:text-red-400 transition-colors">
                          {cName}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{cAlias}</p>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3 pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-red-400 font-semibold">
                      <span>{t(language, "characterOpenDossier")}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Daily Detective Quote Spotlight & Featured Movie 29 Event (Home tab when not searching) */}
        {activeTab === "all" && !searchQuery.trim() && (
          <>
            <Movie29EventBanner
              language={language}
              onOpen={() => onChangeTab("movie29")}
            />
            <DetectiveQuoteSpotlight
              language={language}
              onSelectCharacter={handleOpenCharacterDossier}
            />
          </>
        )}

        {/* Continue Watching Strip (Desktop Home only; Phone Home focuses on Features + Episodes) */}
        {activeTab === "all" && !phoneMode && !searchQuery.trim() && recentlyViewed.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg sm:text-xl font-bold text-white">
                {t(language, "continueWatching")}
              </h2>
            </div>

            <div className={`flex gap-3.5 overflow-x-auto pb-2 hide-scrollbar ${phoneMode ? "-mx-3.5 px-3.5 scroll-px-3.5 snap-x snap-mandatory scroll-smooth" : "gap-4"}`}>
              {recentlyViewed.map((rv, index) => {
                const sourceShow = rv.showId === "conan-movies" ? moviesShow : episodesShow;
                const matchedEp = sourceShow?.episodes.find((e) => e.id === rv.id);
                if (!matchedEp || (!canManage && matchedEp.status === "draft")) {
                  return null;
                }
                const isMovie = rv.showId === "conan-movies" || matchedEp.type === "movie";
                const numStr = isMovie
                  ? `${t(language, "movieLabel")} ${matchedEp.episodeNumber}`
                  : `${t(language, "ep")} ${matchedEp.episodeNumber}`;
                const hasImage = Boolean(resolveImageKey(matchedEp.coverImage, imageLibrary));
                const epWatch = getEpisodeWatchState(matchedEp, watchedSet, progressMap);

                return (
                  <TiltCard
                    key={rv.id}
                    as="div"
                    index={index}
                    maxTilt={5}
                    onClick={() => openStream(matchedEp, rv.collectionTitle)}
                    className={`group flex-none text-start glass-surface border transition-colors rounded-2xl overflow-hidden cursor-pointer ${
                      epWatch.completed
                        ? "border-emerald-500/35 hover:border-emerald-400/60"
                        : "border-white/12 hover:border-red-500/55"
                    } ${
                      phoneMode ? "w-56 snap-start" : "w-64"
                    }`}
                  >
                    <div className="aspect-video w-full bg-black overflow-hidden relative">
                      <ImageKeySlot
                        src={matchedEp.coverImage}
                        alt={matchedEp.title}
                        numberLabel={numStr}
                        variant={isMovie ? "movie" : "episode"}
                        canEditKey={canManage}
                        onSaveKey={(key) => onUpdateEpisode(matchedEp.id, { coverImage: key })}
                        imageLibrary={imageLibrary}
                        language={language}
                      />
                      {hasImage && (
                        <>
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            <span className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 fill-current" />
                            </span>
                          </div>
                        </>
                      )}
                      {epWatch.progressPct > 0 && (
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70 pointer-events-none">
                          <motion.div
                            className={`h-full transition-colors duration-300 ${
                              epWatch.completed ? "bg-emerald-500" : "bg-red-500"
                            }`}
                            initial={prefersReduced ? false : { width: 0 }}
                            animate={{ width: `${epWatch.progressPct}%` }}
                            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="p-3.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                        <span className="text-red-400">{numStr}</span>
                        <AnimatePresence mode="wait" initial={false}>
                          {epWatch.completed ? (
                            <motion.span
                              key="rv-done"
                              initial={prefersReduced ? false : { scale: 0.6, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                              transition={{ type: "spring", stiffness: 420, damping: 24 }}
                              className="inline-flex shrink-0"
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-400"
                                aria-label={t(language, "watchStatusWatched")}
                              />
                            </motion.span>
                          ) : epWatch.progressPct > 0 ? (
                            <span className="text-[11px] text-red-400 font-semibold">
                              {epWatch.progressPct}%
                            </span>
                          ) : null}
                        </AnimatePresence>
                      </div>
                      <p className="text-sm font-semibold text-white truncate mt-0.5 group-hover:text-red-400 transition-colors">
                        {matchedEp.title}
                      </p>
                    </div>
                  </TiltCard>
                );
              })}
            </div>
          </section>
        )}

        {/* Saved Favorites Strip (Desktop Home only; Phone opens Favorites via More/Filters) */}
        {activeTab === "all" && !phoneMode && !searchQuery.trim() && favoriteEntries.length > 0 && (
          <section>
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5">
                <Heart className="w-5 h-5 text-red-500 fill-current" />
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  {t(language, "myFavorites")}
                </h2>
                <span className="text-xs font-mono text-red-400 tabular-nums">
                  ({favoriteEntries.length})
                </span>
              </div>

              <button
                type="button"
                onClick={() => setFavoritesOpen(true)}
                className="text-xs font-medium text-red-400 hover:text-red-300 transition-colors cursor-pointer"
              >
                {language === "ar" ? "إدارة المفضلة ←" : "Manage favorites →"}
              </button>
            </div>

            <div className={`flex gap-3.5 overflow-x-auto pb-2 hide-scrollbar ${phoneMode ? "-mx-3.5 px-3.5 scroll-px-3.5 snap-x snap-mandatory scroll-smooth" : "gap-4"}`}>
              {favoriteEntries.map(({ item: favItem, isMovie, collectionTitle }, index) => {
                const numStr = isMovie
                  ? `${t(language, "movieLabel")} ${favItem.episodeNumber.toString().padStart(2, "0")}`
                  : `${t(language, "ep")} ${favItem.episodeNumber.toString().padStart(2, "0")}`;
                const hasImage = Boolean(resolveImageKey(favItem.coverImage, imageLibrary));

                return (
                  <TiltCard
                    key={`fav-${favItem.id}`}
                    as="div"
                    index={index}
                    maxTilt={5}
                    onClick={() => openStream(favItem, collectionTitle)}
                    className={`group flex-none text-start glass-surface border border-white/12 hover:border-red-500/55 rounded-2xl overflow-hidden cursor-pointer relative ${
                      phoneMode ? "w-56 snap-start" : "w-64"
                    }`}
                  >
                    <div className="aspect-video w-full bg-black overflow-hidden relative">
                      <ImageKeySlot
                        src={favItem.coverImage}
                        alt={favItem.title}
                        numberLabel={numStr}
                        variant={isMovie ? "movie" : "episode"}
                        canEditKey={false}
                        onSaveKey={() => {}}
                        imageLibrary={imageLibrary}
                        language={language}
                      />
                      {hasImage && (
                        <>
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            <span className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 fill-current" />
                            </span>
                          </div>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(favItem.id);
                          toast(t(language, "removedFav"));
                        }}
                        className="absolute top-2 end-2 z-20 p-2 rounded-lg bg-black/75 hover:bg-red-600 border border-white/15 text-red-400 hover:text-white transition-colors cursor-pointer"
                        aria-label={t(language, "removedFav")}
                        title={t(language, "removedFav")}
                      >
                        <Heart className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                    <div className="p-3.5">
                      <span className="text-xs font-mono text-red-400 tabular-nums block">
                        {numStr}
                      </span>
                      <p className="text-sm font-semibold text-white truncate mt-0.5 group-hover:text-red-400 transition-colors">
                        {favItem.title}
                      </p>
                    </div>
                  </TiltCard>
                );
              })}
            </div>
          </section>
        )}

        {/* News Room Preview Strip (Desktop Home only; Phone has News tab in More) */}
        {activeTab === "all" && !phoneMode && !searchQuery.trim() && platformConfig.showNewsStrip !== false && sortedNews.length > 0 && (
          <section>
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5">
                <Newspaper className="w-5 h-5 text-red-500" />
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  {t(language, "navNews")}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeTab("news")}
                className="text-xs font-medium text-red-400 hover:text-red-300 transition-colors cursor-pointer"
              >
                {language === "ar" ? "عرض غرفة الأخبار ←" : "Open News Room →"}
              </button>
            </div>

            <div
              className={
                phoneMode
                  ? "flex gap-3.5 overflow-x-auto pb-2 hide-scrollbar -mx-3.5 px-3.5 scroll-px-3.5 snap-x snap-mandatory scroll-smooth"
                  : "grid gap-4 grid-cols-1 md:grid-cols-3"
              }
            >
              {sortedNews.slice(0, 3).map((item) => {
                const thumb = resolveImageKey(item.image, imageLibrary);
                return (
                  <article
                    key={`home-news-${item.id}`}
                    onClick={() => setSelectedNewsItem(item)}
                    className={`group glass-surface card-lift border border-white/12 hover:border-red-500/55 rounded-2xl overflow-hidden flex flex-col cursor-pointer ${
                      phoneMode ? "w-[276px] flex-none snap-start" : ""
                    }`}
                  >
                    {thumb && (
                      <div className="aspect-video w-full bg-black overflow-hidden">
                        <img
                          src={thumb}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    )}
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-[11px] font-mono text-red-400 block">
                          {item.date || "—"}
                        </span>
                        <h3 className="text-sm font-bold text-white group-hover:text-red-400 transition-colors line-clamp-2 mt-1">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-400 line-clamp-2 mt-1.5 leading-relaxed">
                          {item.content}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Featured Movie 29 Event Banner inside Movies Tab */}
        {activeTab === "movies" && !searchQuery.trim() && (
          <Movie29EventBanner
            language={language}
            onOpen={() => onChangeTab("movie29")}
          />
        )}

        {/* Section 1: Detective Conan Movies */}
        {showMoviesSection && (
          <section
            className={
              activeTab === "movies"
                ? ""
                : "relative overflow-hidden rounded-3xl border border-white/10 p-4 sm:p-6"
            }
          >
            {activeTab !== "movies" && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none overflow-hidden select-none z-0"
              >
                <div className="absolute inset-0 grid grid-cols-1 sm:grid-cols-2">
                  <img
                    src={moviesBgLeftSrc}
                    alt=""
                    className="w-full h-full object-cover object-top opacity-28"
                    loading="lazy"
                  />
                  <img
                    src={moviesBgRightSrc}
                    alt=""
                    className="hidden sm:block w-full h-full object-cover object-center opacity-28"
                    loading="lazy"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-b from-[#070A12]/80 via-[#070A12]/72 to-[#070A12]/90" />
              </div>
            )}

            <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white">
                  {t(language, "featuredMoviesTitle")}
                </h2>
                <p className="text-sm text-slate-300 mt-1">
                  {t(language, "featuredMoviesSubtitle")}
                </p>
              </div>
              {activeTab === "all" && (
                <button
                  type="button"
                  onClick={() => onChangeTab("movies")}
                  className="text-xs font-medium text-red-400 hover:text-red-300 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {language === "ar" ? "عرض كل الأفلام ←" : "View all movies →"}
                </button>
              )}
            </div>

            {filteredMovies.length === 0 ? (
              <div className="border border-white/10 bg-[#0D111A] rounded-xl p-10 text-center text-sm text-slate-400">
                {t(language, "noResults")}
              </div>
            ) : (
              <div
                className={
                  phoneMode && activeTab === "all" && !searchQuery.trim()
                    ? "flex gap-3.5 overflow-x-auto pb-2 hide-scrollbar -mx-3.5 px-3.5 scroll-px-3.5 snap-x snap-mandatory scroll-smooth"
                    : `grid gap-4 ${
                        phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                      }`
                }
              >
                {filteredMovies.map((movie, index) => {
                  const movieNumLabel = `${t(language, "movieLabel")} ${movie.episodeNumber
                    .toString()
                    .padStart(2, "0")}`;
                  const yearText = movie.releaseDate ? movie.releaseDate.slice(0, 4) : "";
                  const hasImage = Boolean(resolveImageKey(movie.coverImage, imageLibrary));
                  const movieState = getEpisodeWatchState(movie, watchedSet, progressMap);
                  const isMobileHomeShelf =
                    phoneMode && activeTab === "all" && !searchQuery.trim();

                  return (
                    <TiltCard
                      key={movie.id}
                      index={index}
                      maxTilt={6}
                      onClick={() =>
                        openStream(movie, moviesShow?.title || t(language, "featuredMoviesTitle"))
                      }
                      className={`group perf-card glass-surface border border-white/12 hover:border-red-500/60 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer ${
                        isMobileHomeShelf ? "w-[76vw] max-w-[292px] flex-none snap-start" : ""
                      }`}
                    >
                      <div>
                        <div className="aspect-video w-full bg-[#090D16] overflow-hidden relative">
                          <ImageKeySlot
                            src={movie.coverImage}
                            alt={movie.title}
                            numberLabel={movieNumLabel}
                            variant="movie"
                            canEditKey={canManage}
                            onSaveKey={(key) => onUpdateEpisode(movie.id, { coverImage: key })}
                            imageLibrary={imageLibrary}
                            language={language}
                          />
                          {hasImage && (
                            <>
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent pointer-events-none" />
                              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                <span className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg shadow-lg">
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>
                                    {movieState.status === "in_progress"
                                      ? t(language, "continueWatching")
                                      : t(language, "watchNow")}
                                  </span>
                                </span>
                              </div>
                            </>
                          )}
                          {movieState.progressPct > 0 && (
                            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/75 pointer-events-none">
                              <motion.div
                                className={`h-full transition-colors duration-300 ${
                                  movieState.completed ? "bg-emerald-500" : "bg-red-500"
                                }`}
                                initial={false}
                                animate={{ width: `${movieState.progressPct}%` }}
                                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="p-4 sm:p-5">
                          <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                            <span className="text-red-400">{movieNumLabel}</span>
                            <AnimatePresence mode="wait" initial={false}>
                              {movieState.completed ? (
                                <motion.span
                                  key="movie-meta-done"
                                  initial={prefersReduced ? false : { scale: 0.6, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                                  transition={{ type: "spring", stiffness: 420, damping: 24 }}
                                  className="inline-flex shrink-0"
                                >
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 text-emerald-400"
                                    aria-label={t(language, "watchStatusWatched")}
                                  />
                                </motion.span>
                              ) : movieState.progressPct > 0 ? (
                                <span key="movie-meta-pct" className="inline-flex items-center gap-1.5">
                                  <span aria-hidden="true">·</span>
                                  <span className="text-red-400 font-semibold">
                                    {movieState.progressPct}%
                                  </span>
                                </span>
                              ) : null}
                            </AnimatePresence>
                            {yearText && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{yearText}</span>
                              </>
                            )}
                            {movie.duration && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{movie.duration}</span>
                              </>
                            )}
                            {canManage && movie.status === "draft" && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-red-500">مسودة</span>
                              </>
                            )}
                          </div>

                          <h3 className="text-base sm:text-lg font-bold text-white mt-1.5 line-clamp-2 group-hover:text-red-400 transition-colors">
                            {movie.title}
                          </h3>

                          {movie.description && (
                            <p className="text-sm text-slate-400 line-clamp-2 mt-2 leading-relaxed">
                              {movie.description}
                            </p>
                          )}

                          <CardDualRating
                            episodeId={movie.id}
                            summary={episodeRatings[movie.id]}
                            onRate={onRateEpisode}
                            language={language}
                            compact={phoneMode}
                          />
                        </div>
                      </div>

                      <div className={`px-4 pb-4 sm:px-5 sm:pb-5 pt-1 ${phoneMode ? "space-y-2" : "flex items-center gap-2"}`}>
                        <button
                          type="button"
                          data-sfx="deduction"
                          onClick={(e) => {
                            e.stopPropagation();
                            openStream(
                              movie,
                              moviesShow?.title || t(language, "featuredMoviesTitle")
                            );
                          }}
                          className={`glass-btn-active inline-flex items-center justify-center gap-2 px-4 text-xs font-semibold text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                            phoneMode ? "w-full min-h-[44px] py-2.5" : "flex-1 py-2"
                          }`}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>
                            {movieState.status === "in_progress"
                              ? t(language, "continueWatching")
                              : t(language, "watchNow")}
                          </span>
                        </button>

                        <div className={phoneMode ? "grid grid-cols-5 gap-1.5" : "contents"}>
                          <motion.button
                            type="button"
                            data-sfx="success"
                            whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                            onClick={(e) => {
                              e.stopPropagation();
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
                            aria-pressed={movieState.completed}
                            aria-label={t(
                              language,
                              movieState.completed ? "markAsUnwatched" : "markAsWatched"
                            )}
                            title={t(
                              language,
                              movieState.completed ? "markAsUnwatched" : "markAsWatched"
                            )}
                            className={`glass-btn inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer shrink-0 ${
                              phoneMode ? "min-h-[42px] w-full p-2" : "p-2"
                            } ${
                              movieState.completed
                                ? "text-emerald-400 border-emerald-500/45 bg-emerald-600/15"
                                : "text-slate-300 hover:text-emerald-300"
                            }`}
                          >
                            <motion.span
                              key={movieState.completed ? "movie-btn-done" : "movie-btn-idle"}
                              initial={
                                prefersReduced || !movieState.completed
                                  ? false
                                  : { scale: 0.68, opacity: 0.6 }
                              }
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ type: "spring", stiffness: 440, damping: 22 }}
                              className="inline-flex"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </motion.span>
                          </motion.button>

                          <button
                            type="button"
                            data-sfx="click"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNotesModalTarget({
                                episode: movie,
                                collectionTitle:
                                  moviesShow?.title || t(language, "featuredMoviesTitle"),
                              });
                            }}
                            aria-label={t(language, "episodeWatchNotesBtn")}
                            title={t(language, "episodeWatchNotesBtn")}
                            className={`glass-btn inline-flex items-center justify-center gap-1 rounded-xl cursor-pointer shrink-0 ${
                              phoneMode ? "min-h-[42px] w-full px-2 py-2" : "px-2 py-2"
                            } ${
                              (noteCountsByEpisodeId[movie.id] || 0) > 0
                                ? "text-amber-300 border-amber-500/45 bg-amber-500/15"
                                : "text-slate-300 hover:text-amber-300"
                            }`}
                          >
                            <FileText className="w-4 h-4" />
                            {(noteCountsByEpisodeId[movie.id] || 0) > 0 && (
                              <span className="text-[11px] font-mono font-bold tabular-nums">
                                {noteCountsByEpisodeId[movie.id]}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            data-sfx="success"
                            onClick={(e) => {
                              e.stopPropagation();
                              const added = toggleWatchlist(movie.id);
                              toast(
                                language === "ar"
                                  ? added
                                    ? "أُضيفت لقائمة المشاهدة لاحقاً"
                                    : "أُزيلت من قائمة المشاهدة لاحقاً"
                                  : added
                                  ? "Added to Watch Later"
                                  : "Removed from Watch Later"
                              );
                            }}
                            aria-pressed={isInWatchlist(movie.id)}
                            aria-label={language === "ar" ? "قائمة المشاهدة لاحقاً" : "Watch Later"}
                            title={language === "ar" ? "قائمة المشاهدة لاحقاً" : "Watch Later"}
                            className={`glass-btn inline-flex items-center justify-center rounded-xl cursor-pointer shrink-0 ${
                              phoneMode ? "min-h-[42px] w-full p-2" : "p-2"
                            } ${
                              isInWatchlist(movie.id)
                                ? "text-amber-400 border-amber-500/50 bg-amber-500/20"
                                : "text-slate-300 hover:text-amber-300"
                            }`}
                          >
                            <Bookmark className={`w-4 h-4 ${isInWatchlist(movie.id) ? "fill-current" : ""}`} />
                          </button>

                          <button
                            type="button"
                            data-sfx="success"
                            onClick={(e) => {
                              e.stopPropagation();
                              const added = toggleFavorite(movie.id);
                              toast(t(language, added ? "addedFav" : "removedFav"));
                            }}
                            aria-pressed={favorites.includes(movie.id)}
                            aria-label={t(language, "favorites")}
                            title={t(language, "favorites")}
                            className={`glass-btn inline-flex items-center justify-center rounded-xl cursor-pointer shrink-0 ${
                              phoneMode ? "min-h-[42px] w-full p-2" : "p-2"
                            } ${
                              favorites.includes(movie.id)
                                ? "text-red-400 border-red-500/50 bg-red-600/20"
                                : "text-slate-300 hover:text-white"
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${favorites.includes(movie.id) ? "fill-current" : ""}`} />
                          </button>

                          <button
                            type="button"
                            data-sfx="success"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyShareLink(movie.id);
                            }}
                            aria-label={t(language, "copyLink")}
                            title={t(language, "copyLink")}
                            className={`glass-btn inline-flex items-center justify-center rounded-xl cursor-pointer shrink-0 ${
                              phoneMode ? "min-h-[42px] w-full p-2" : "p-2"
                            } ${
                              copiedLinkId === movie.id
                                ? "text-emerald-400 border-emerald-500/45 bg-emerald-600/15"
                                : "text-slate-300 hover:text-white"
                            }`}
                          >
                            {copiedLinkId === movie.id ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Share2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </TiltCard>
                  );
                })}
              </div>
            )}
            </div>
          </section>
        )}

        {/* Dedicated Manga Reader Mode & Interactive Soundboard (inside Specials tab) */}
        {activeTab === "specials" && (
          <>
            <Suspense
              fallback={
                <div className="py-10 flex items-center justify-center">
                  <div className="w-7 h-7 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              <MangaShelfSection
                characters={characters}
                imageLibrary={imageLibrary}
                language={language}
                phoneMode={phoneMode}
              />
            </Suspense>
            <Suspense
              fallback={
                <div className="py-8 flex items-center justify-center">
                  <div className="w-7 h-7 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              <ConanSoundboardSection language={language} phoneMode={phoneMode} />
            </Suspense>
          </>
        )}

        {/* Conan Works Hub ("الأعمال الكونانية") inside Episodes Tab */}
        {showConanWorksHub && (
          <ConanWorksHub
            language={language}
            phoneMode={phoneMode}
            episodeCount={visibleEpisodes.length}
            watchedCount={watchedEpisodesCount}
            seasonCount={seasonProgressList.length}
            title={
              language === "ar"
                ? platformConfig.conanWorkTitleAr
                : platformConfig.conanWorkTitleEn
            }
            description={
              language === "ar"
                ? platformConfig.conanWorkDescAr
                : platformConfig.conanWorkDescEn
            }
            poster={resolveImageKey(platformConfig.conanWorkPoster, imageLibrary)}
            yearsLabel={
              language === "ar"
                ? platformConfig.conanWorkYearsAr
                : platformConfig.conanWorkYearsEn
            }
            onOpenAnimeEpisodes={() => {
              setSelectedConanWork("detective-conan");
              trackSiteEvent("tab_view", {
                targetId: "conan-episodes",
                targetLabel: platformConfig.conanWorkTitleAr || "أنمي كونان",
                detail: "الدخول من الأعمال الكونانية",
                user: memberUser || null,
              });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {/* Release Forecast on Episodes (inside Detective Conan) & Specials/Manga Tabs */}
        {((activeTab === "episodes" && !showConanWorksHub) || activeTab === "specials") && !searchQuery.trim() && (
          <ReleaseForecastSection
            episodes={visibleEpisodes}
            movies={visibleMovies}
            language={language}
            phoneMode={phoneMode}
            onJumpToManga={
              activeTab === "episodes"
                ? () => {
                    onChangeTab("specials");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                : undefined
            }
            onJumpToEpisodes={
              activeTab === "specials"
                ? () => {
                    setSelectedConanWork("detective-conan");
                    onChangeTab("episodes");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                : undefined
            }
          />
        )}

        {/* Section 2: Detective Conan Episodes */}
        {showEpisodesSection && !showConanWorksHub && (
          <section>
            {activeTab === "episodes" && isConanWorksHubEnabled && (
              <div className="mb-4">
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => {
                    setSelectedArc("all");
                    setSelectedSeason("all");
                    setCanonFilter("all");
                    setSelectedConanWork("hub");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="glass-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
                >
                  {language === "ar" ? (
                    <ArrowRight className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <ArrowLeft className="w-3.5 h-3.5 text-red-400" />
                  )}
                  <span>
                    {language === "ar"
                      ? "العودة إلى الأعمال الكونانية"
                      : "Back to Conan Works"}
                  </span>
                </button>
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
              <div>
                <h2 className={`${isPhoneHomeClean ? "text-xl" : "text-2xl"} font-bold text-white`}>
                  {activeTab === "specials"
                    ? t(language, "navSpecials")
                    : t(language, "episodesArchiveTitle")}
                </h2>
                {!isPhoneHomeClean && (
                  <p className="text-sm text-slate-400 mt-1">
                    {t(language, "episodesArchiveSubtitle")}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400 tabular-nums">
                {activeArcMeta && allPlayableEpisodes.length > 0 && (
                  <button
                    type="button"
                    data-sfx="deduction"
                    onClick={() =>
                      openStream(
                        allPlayableEpisodes[0],
                        `${episodesShow?.title || t(language, "episodes")} · ${
                          language === "ar" ? activeArcMeta.labelAr : activeArcMeta.labelEn
                        }`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-sans font-bold text-xs shadow transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{language === "ar" ? "تشغيل الأرك" : "Play Arc"}</span>
                  </button>
                )}
                {selectedSeasonSummary && (
                  <button
                    type="button"
                    onClick={() => setSelectedSeason("all")}
                    className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                  >
                    <span>
                      {t(language, "seasonNumberLabel")} {selectedSeasonSummary.seasonNumber} ·{" "}
                      {selectedSeasonSummary.completedCount}/{selectedSeasonSummary.totalCount} ·{" "}
                      {selectedSeasonSummary.completionPct}%
                    </span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <span>
                  {allPlayableEpisodes.length} {t(language, "episodes")}
                </span>
              </div>
            </div>

            {/* Curated Story Arc Playlists Bar */}
            {activeTab !== "specials" && arcPlaylists.length > 0 && (
              <div className="mb-4 flex items-center gap-2 overflow-x-auto hide-scrollbar scroll-strip pb-1">
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setArcGuideOpen(true)}
                  className="px-3 py-1.5 rounded-xl border border-purple-400/40 bg-purple-950/35 hover:bg-purple-900/45 text-purple-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Compass className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                  <span>{language === "ar" ? "دليل القصة · Canon" : "Arc & Canon Guide"}</span>
                </button>
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setSelectedArc("all")}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedArc === "all"
                      ? "bg-red-600 border-red-400/60 text-white"
                      : "bg-[#0D111A] border-white/10 text-slate-300 hover:text-white hover:border-white/25"
                  }`}
                >
                  {language === "ar" ? "كل الأركات" : "All Arcs"}
                </button>
                {arcPlaylists.map((arc) => {
                  const active = selectedArc === arc.key;
                  return (
                    <button
                      key={arc.key}
                      type="button"
                      data-sfx="tab"
                      onClick={() => setSelectedArc(active ? "all" : arc.key)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? "bg-amber-600 border-amber-400/60 text-white shadow"
                          : arc.count > 0
                          ? "bg-[#0D111A] border-white/12 text-slate-200 hover:text-white hover:border-amber-400/40"
                          : "bg-[#090C13] border-white/8 text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      <span>{language === "ar" ? arc.labelAr : arc.labelEn}</span>
                      <span className="text-[10px] font-mono opacity-80 tabular-nums">
                        ({arc.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedSeasonSummary && (
              <div className="mb-6 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  className={`h-full transition-colors duration-300 ${
                    selectedSeasonSummary.status === "completed" ? "bg-emerald-500" : "bg-red-500"
                  }`}
                  initial={false}
                  animate={{ width: `${selectedSeasonSummary.completionPct}%` }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            )}

            {!selectedSeasonSummary && <div className="mb-2" />}

            {allPlayableEpisodes.length === 0 ? (
              <div className="border border-white/10 bg-[#0D111A] rounded-xl p-12 text-center">
                <Film className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                <p className="text-sm text-slate-400">{t(language, "noResults")}</p>
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  phoneMode ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
                }`}
              >
                {allPlayableEpisodes.slice(0, visibleCount).map((ep, index) => {
                  const epLabel = `${t(language, "ep")} ${ep.episodeNumber
                    .toString()
                    .padStart(2, "0")}`;
                  const streamUrl = ep.watchLinks?.[0]?.url || ep.link;
                  const downloadUrl =
                    ep.downloadLinks?.[0]?.url ||
                    (isGoogleDriveUrl(streamUrl)
                      ? getDriveDownloadLink(streamUrl)
                      : isMegaUrl(streamUrl)
                      ? getMegaViewLink(streamUrl)
                      : "");
                  const hasImage = Boolean(resolveImageKey(ep.coverImage, imageLibrary));
                  const epState = getEpisodeWatchState(ep, watchedSet, progressMap);

                  return (
                    <TiltCard
                      key={ep.id}
                      index={index}
                      maxTilt={5.5}
                      className="group perf-card glass-surface border border-white/12 hover:border-red-500/55 rounded-2xl overflow-hidden flex flex-col justify-between"
                    >
                      {phoneMode ? (
                        /* Mobile-First Compact Horizontal Media Row Card */
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-start gap-3">
                            <div
                              onClick={() =>
                                openStream(ep, episodesShow?.title || t(language, "episodes"))
                              }
                              className="w-[136px] sm:w-36 aspect-video rounded-xl bg-[#090D16] overflow-hidden relative shrink-0 cursor-pointer border border-white/15 ring-1 ring-white/5 shadow-lg"
                            >
                              <ImageKeySlot
                                src={ep.coverImage}
                                alt={ep.title}
                                numberLabel={epLabel}
                                variant="episode"
                                canEditKey={canManage}
                                onSaveKey={(key) => onUpdateEpisode(ep.id, { coverImage: key })}
                                imageLibrary={imageLibrary}
                                language={language}
                              />
                              {hasImage && (
                                <>
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                                  <span className="absolute bottom-1.5 end-1.5 w-7 h-7 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-[0_0_12px_rgba(220,38,38,0.65)] ring-1 ring-white/25 pointer-events-none">
                                    <Play className="w-3 h-3 fill-current" />
                                  </span>
                                </>
                              )}
                              {epState.progressPct > 0 && (
                                <div className="absolute inset-x-0 bottom-0 h-1 bg-black/75 pointer-events-none">
                                  <motion.div
                                    className={`h-full transition-colors duration-300 ${
                                      epState.completed ? "bg-emerald-500" : "bg-red-500"
                                    }`}
                                    initial={false}
                                    animate={{ width: `${epState.progressPct}%` }}
                                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                                  />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                                <span className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/30 text-red-400 font-bold leading-tight">
                                  {epLabel}
                                </span>
                                <AnimatePresence mode="wait" initial={false}>
                                  {epState.completed ? (
                                    <motion.span
                                      key="ep-meta-done-mob"
                                      initial={prefersReduced ? false : { scale: 0.6, opacity: 0 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                                      transition={{ type: "spring", stiffness: 420, damping: 24 }}
                                      className="inline-flex shrink-0"
                                    >
                                      <CheckCircle2
                                        className="w-3.5 h-3.5 text-emerald-400"
                                        aria-label={t(language, "watchStatusWatched")}
                                      />
                                    </motion.span>
                                  ) : epState.progressPct > 0 ? (
                                    <span key="ep-meta-pct-mob" className="text-red-400 font-semibold">
                                      · {epState.progressPct}%
                                    </span>
                                  ) : null}
                                </AnimatePresence>
                                {ep.duration && (
                                  <span className="inline-flex items-center gap-1 text-slate-400">
                                    <Clock className="w-3 h-3 text-slate-500" />
                                    <span>{ep.duration}</span>
                                  </span>
                                )}
                              </div>

                              <h3
                                onClick={() =>
                                  openStream(ep, episodesShow?.title || t(language, "episodes"))
                                }
                                className="text-sm sm:text-base font-bold text-white mt-1.5 line-clamp-2 leading-snug group-hover:text-red-300 transition-colors cursor-pointer"
                              >
                                {ep.title}
                              </h3>

                              {ep.description && (
                                <p className="text-xs text-slate-400 line-clamp-1 mt-1">
                                  {ep.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-1.5 border-t border-white/[0.06]">
                            <CardDualRating
                              episodeId={ep.id}
                              summary={episodeRatings[ep.id]}
                              onRate={onRateEpisode}
                              language={language}
                              compact
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          {/* 16:9 Thumbnail / Key Input Slot */}
                          <div
                            onClick={() =>
                              openStream(ep, episodesShow?.title || t(language, "episodes"))
                            }
                            className="aspect-video w-full bg-[#090D16] overflow-hidden relative cursor-pointer border-b border-white/10"
                          >
                            <ImageKeySlot
                              src={ep.coverImage}
                              alt={ep.title}
                              numberLabel={epLabel}
                              variant="episode"
                              canEditKey={canManage}
                              onSaveKey={(key) => onUpdateEpisode(ep.id, { coverImage: key })}
                              imageLibrary={imageLibrary}
                              language={language}
                            />
                            {hasImage && (
                              <>
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                  <span className="w-12 h-12 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-[0_0_24px_rgba(220,38,38,0.7)] ring-1 ring-white/25">
                                    <Play className="w-4 h-4 fill-current" />
                                  </span>
                                </div>
                              </>
                            )}
                            {epState.progressPct > 0 && (
                              <div className="absolute inset-x-0 bottom-0 h-1 bg-black/75 pointer-events-none">
                                <motion.div
                                  className={`h-full transition-colors duration-300 ${
                                    epState.completed ? "bg-emerald-500" : "bg-red-500"
                                  }`}
                                  initial={false}
                                  animate={{ width: `${epState.progressPct}%` }}
                                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                                />
                              </div>
                            )}
                          </div>

                          {/* Unboxed Metadata + Content */}
                          <div className="p-4 sm:p-5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                              <span className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/30 text-red-400 font-bold">
                                {epLabel}
                              </span>
                              <AnimatePresence mode="wait" initial={false}>
                                {epState.completed ? (
                                  <motion.span
                                    key="ep-meta-done"
                                    initial={prefersReduced ? false : { scale: 0.6, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                                    className="inline-flex shrink-0"
                                  >
                                    <CheckCircle2
                                      className="w-3.5 h-3.5 text-emerald-400"
                                      aria-label={t(language, "watchStatusWatched")}
                                    />
                                  </motion.span>
                                ) : epState.progressPct > 0 ? (
                                  <span key="ep-meta-pct" className="inline-flex items-center gap-1.5">
                                    <span aria-hidden="true">·</span>
                                    <span className="text-red-400 font-semibold">
                                      {epState.progressPct}%
                                    </span>
                                  </span>
                                ) : null}
                              </AnimatePresence>
                              {ep.type && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{translateEpisodeType(ep.type, language)}</span>
                                </>
                              )}
                              {ep.duration && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-500" />
                                    {ep.duration}
                                  </span>
                                </>
                              )}
                              {canManage && ep.status === "draft" && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-red-400">مسودة</span>
                                </>
                              )}
                            </div>

                            <h3
                              onClick={() =>
                                openStream(ep, episodesShow?.title || t(language, "episodes"))
                              }
                              className="text-base sm:text-lg font-bold text-white mt-2 line-clamp-1 group-hover:text-red-400 transition-colors cursor-pointer"
                            >
                              {ep.title}
                            </h3>

                            {ep.description && (
                              <p className="text-sm text-slate-400 line-clamp-2 mt-2 leading-relaxed">
                                {ep.description}
                              </p>
                            )}

                            {(ep.releaseDate || ep.staff) && (
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-3 font-mono tabular-nums">
                                {ep.releaseDate && <span>{ep.releaseDate}</span>}
                                {ep.releaseDate && ep.staff && <span aria-hidden="true">·</span>}
                                {ep.staff && <span className="truncate">{ep.staff}</span>}
                              </div>
                            )}

                            <CardDualRating
                              episodeId={ep.id}
                              summary={episodeRatings[ep.id]}
                              onRate={onRateEpisode}
                              language={language}
                            />
                          </div>
                        </div>
                      )}

                      {/* Clean Glass Action Area (Balanced 2-row layout: Primary row + 4-column utility row) */}
                      <div
                        className={`border-t border-white/[0.06] space-y-2 ${
                          phoneMode ? "px-3.5 py-3" : "px-4 sm:px-5 py-3.5"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-sfx="deduction"
                            onClick={() =>
                              openStream(ep, episodesShow?.title || t(language, "episodes"))
                            }
                            className={`glass-btn-active flex-1 min-w-0 inline-flex items-center justify-center gap-2 px-3.5 text-xs font-semibold text-white rounded-xl whitespace-nowrap cursor-pointer ${
                              phoneMode ? "min-h-[44px] py-2.5" : "h-10"
                            }`}
                          >
                            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                            <span className="truncate">
                              {epState.status === "in_progress"
                                ? t(language, "continueWatching")
                                : t(language, "watchNow")}
                            </span>
                          </button>

                          {downloadUrl && (
                            <a
                              href={downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`glass-btn inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-white rounded-xl whitespace-nowrap shrink-0 ${
                                phoneMode ? "min-h-[44px] px-3.5" : "h-10 px-3.5"
                              }`}
                              aria-label={t(language, "download")}
                              title={t(language, "download")}
                            >
                              <Download className="w-4 h-4 text-red-400 shrink-0" />
                              <span>{t(language, "download")}</span>
                            </a>
                          )}
                        </div>

                        <div className="grid grid-cols-5 gap-1.5">
                          <motion.button
                            type="button"
                            data-sfx="success"
                            whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                            onClick={() => {
                              const nowWatched = toggleWatched(
                                ep.id,
                                parseDurationMinutes(ep.duration, false)
                              );
                              toast(
                                t(
                                  language,
                                  nowWatched ? "markedWatchedToast" : "unmarkedWatchedToast"
                                )
                              );
                            }}
                            aria-pressed={epState.completed}
                            aria-label={t(
                              language,
                              epState.completed ? "markAsUnwatched" : "markAsWatched"
                            )}
                            title={t(
                              language,
                              epState.completed ? "markAsUnwatched" : "markAsWatched"
                            )}
                            className={`glass-btn w-full inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                              phoneMode ? "min-h-[42px]" : "h-9"
                            } ${
                              epState.completed
                                ? "text-emerald-400 border-emerald-500/45 bg-emerald-600/15"
                                : "text-slate-300 hover:text-emerald-300"
                            }`}
                          >
                            <motion.span
                              key={epState.completed ? "ep-btn-done" : "ep-btn-idle"}
                              initial={
                                prefersReduced || !epState.completed
                                  ? false
                                  : { scale: 0.68, opacity: 0.6 }
                              }
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ type: "spring", stiffness: 440, damping: 22 }}
                              className="inline-flex"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </motion.span>
                          </motion.button>

                          <button
                            type="button"
                            data-sfx="click"
                            onClick={() =>
                              setNotesModalTarget({
                                episode: ep,
                                collectionTitle: episodesShow?.title || t(language, "episodes"),
                              })
                            }
                            aria-label={t(language, "episodeWatchNotesBtn")}
                            title={t(language, "episodeWatchNotesBtn")}
                            className={`glass-btn w-full inline-flex items-center justify-center gap-1 rounded-xl cursor-pointer ${
                              phoneMode ? "min-h-[42px]" : "h-9"
                            } ${
                              (noteCountsByEpisodeId[ep.id] || 0) > 0
                                ? "text-amber-300 border-amber-500/45 bg-amber-500/15"
                                : "text-slate-300 hover:text-amber-300"
                            }`}
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            {(noteCountsByEpisodeId[ep.id] || 0) > 0 && (
                              <span className="text-[11px] font-mono font-bold tabular-nums">
                                {noteCountsByEpisodeId[ep.id]}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            data-sfx="success"
                            onClick={() => {
                              const added = toggleWatchlist(ep.id);
                              toast(
                                language === "ar"
                                  ? added
                                    ? "أُضيفت لقائمة المشاهدة لاحقاً"
                                    : "أُزيلت من قائمة المشاهدة لاحقاً"
                                  : added
                                  ? "Added to Watch Later"
                                  : "Removed from Watch Later"
                              );
                            }}
                            aria-pressed={isInWatchlist(ep.id)}
                            aria-label={language === "ar" ? "قائمة المشاهدة لاحقاً" : "Watch Later"}
                            title={language === "ar" ? "قائمة المشاهدة لاحقاً" : "Watch Later"}
                            className={`glass-btn w-full inline-flex items-center justify-center rounded-xl cursor-pointer ${
                              phoneMode ? "min-h-[42px]" : "h-9"
                            } ${
                              isInWatchlist(ep.id)
                                ? "text-amber-400 border-amber-500/50 bg-amber-500/20"
                                : "text-slate-300 hover:text-amber-300"
                            }`}
                          >
                            <Bookmark className={`w-4 h-4 ${isInWatchlist(ep.id) ? "fill-current" : ""}`} />
                          </button>

                          <button
                            type="button"
                            data-sfx="success"
                            onClick={() => {
                              const added = toggleFavorite(ep.id);
                              toast(t(language, added ? "addedFav" : "removedFav"));
                            }}
                            aria-pressed={favorites.includes(ep.id)}
                            aria-label={t(language, "favorites")}
                            title={t(language, "favorites")}
                            className={`glass-btn w-full inline-flex items-center justify-center rounded-xl cursor-pointer ${
                              phoneMode ? "min-h-[42px]" : "h-9"
                            } ${
                              favorites.includes(ep.id)
                                ? "text-red-400 border-red-500/50 bg-red-600/20"
                                : "text-slate-300 hover:text-white"
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${favorites.includes(ep.id) ? "fill-current" : ""}`} />
                          </button>

                          <button
                            type="button"
                            data-sfx="success"
                            onClick={() => void handleCopyShareLink(ep.id)}
                            aria-label={t(language, "copyLink")}
                            title={t(language, "copyLink")}
                            className={`glass-btn w-full inline-flex items-center justify-center rounded-xl cursor-pointer ${
                              phoneMode ? "min-h-[42px]" : "h-9"
                            } ${
                              copiedLinkId === ep.id
                                ? "text-emerald-400 border-emerald-500/45 bg-emerald-600/15"
                                : "text-slate-300 hover:text-white"
                            }`}
                          >
                            {copiedLinkId === ep.id ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Share2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </TiltCard>
                  );
                })}
              </div>
            )}

                {allPlayableEpisodes.length > visibleCount && (
                  <div className="mt-8 flex flex-col items-center gap-3">
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {visibleCount} / {allPlayableEpisodes.length}
                    </p>
                    <div className="w-48 h-1 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-600 transition-all duration-500"
                        style={{ width: `${Math.min(100, (visibleCount / allPlayableEpisodes.length) * 100)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + pageSize)}
                      className={`glass-btn inline-flex items-center gap-2 px-6 text-xs font-semibold text-white rounded-xl cursor-pointer ${
                        phoneMode ? "min-h-[44px] py-3" : "py-2.5"
                      }`}
                    >
                      <ChevronDown className="w-4 h-4 text-red-400" />
                      <span>{t(language, "loadMore")}</span>
                    </button>
                  </div>
                )}
          </section>
        )}

        {/* Community Comments (strictly desktop mode only) */}
        {!phoneMode &&
          !searchQuery.trim() &&
          (activeTab === "all" ||
            activeTab === "episodes" ||
            activeTab === "movies" ||
            activeTab === "specials") && (
            <DesktopCommentsSection
              language={language}
              phoneMode={phoneMode}
              memberUser={memberUser || null}
              isMemberSigningIn={isMemberSigningIn}
              onSignInGoogle={onSignInGoogle || (() => {})}
              canModerate={canManage}
              episodes={visibleEpisodes}
              movies={visibleMovies}
            />
          )}
      </div>
    </div>
  );
}
