import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useDeferredValue,
  useCallback,
  lazy,
  Suspense,
  memo,
} from "react";
import { toast } from "sonner";
import { User } from "firebase/auth";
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
  isGoogleDriveUrl,
  resolveImageKey,
  buildEpisodeShareUrl,
  copyTextToClipboard,
} from "../utils";
import { useAppContext } from "../AppContext";
import { Language, t, translateEpisodeType } from "../lib/i18n";
import { AGASA_PORTRAIT_IMAGE, HERO_FEATURE_IMAGE } from "../lib/initialData";
import { useLibrary, parseDurationMinutes } from "../lib/useLibrary";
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
  Star,
  Users,
  BarChart3,
} from "lucide-react";

const GoogleDrivePlayer = lazy(() => import("./GoogleDrivePlayer"));
const CommandPalette = lazy(() => import("./CommandPalette"));
const DetectiveQuizModal = lazy(() => import("./DetectiveQuizModal"));
const CharacterDirectory = lazy(() => import("./CharacterDirectory"));
const UserStatsCenter = lazy(() => import("./UserStatsCenter"));

export type DashboardTab =
  | "all"
  | "episodes"
  | "movies"
  | "specials"
  | "characters"
  | "stats"
  | "news";

interface ConanDashboardProps {
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  shows: Show[];
  news?: NewsItem[];
  role?: Role;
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
}: {
  episodeId: string;
  summary?: EpisodeRatingSummary;
  onRate?: (episodeId: string, rating: number) => Promise<void> | void;
  language: Language;
}) {
  const [hoverVal, setHoverVal] = useState<number | null>(null);
  const average = summary?.average ?? 0;
  const count = summary?.count ?? 0;
  const myRating = summary?.myRating ?? null;
  const activeStars = hoverVal ?? myRating ?? 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
    >
      {/* Community / All Users Rating */}
      <div
        className="inline-flex items-center gap-1.5 text-slate-300 font-mono tabular-nums"
        title={t(language, "allUsersRating")}
      >
        <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-[10px] font-sans text-slate-400">
          {t(language, "allUsersRating")}:
        </span>
        <span className="inline-flex items-center gap-0.5 font-bold text-white">
          <Star
            className={`w-3 h-3 ${count > 0 ? "text-amber-400 fill-current" : "text-slate-600"}`}
          />
          <span>{count > 0 ? average.toFixed(1) : "—"}</span>
        </span>
        {count > 0 && <span className="text-[10px] text-slate-500">({count})</span>}
      </div>

      {/* Personal Star Rating */}
      {onRate && (
        <div
          className="inline-flex items-center gap-1.5"
          onMouseLeave={() => setHoverVal(null)}
        >
          <span className="text-[10px] text-slate-400">{t(language, "yourRating")}:</span>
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
  const pageSize = phoneMode ? 24 : 36;

  const [searchQuery, setSearchQuery] = useState("");
  const [newsSearchQuery, setNewsSearchQuery] = useState("");
  const [selectedNewsItem, setSelectedNewsItem] = useState<NewsItem | null>(null);
  const [canonFilter, setCanonFilter] = useState<"all" | "manga" | "special" | "filler" | "favorites" | "unwatched">("all");
  const deferredQuery = useDeferredValue(searchQuery);
  const { favorites, watched, toggleFavorite, clearFavorites, markWatched } = useLibrary();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [quizModalState, setQuizModalState] = useState<{ open: boolean; episode: Episode | null }>({
    open: false,
    episode: null,
  });
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const searchRef = useRef<HTMLInputElement>(null);
  const didAutoOpenWatchRef = useRef(false);
  const [sortOrder, setSortOrder] = useState<"sequential" | "newest" | "top_rated">("sequential");
  const [activePlayer, setActivePlayer] = useState<{
    episode: Episode;
    collectionTitle: string;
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
  >(() => {
    try {
      const stored = localStorage.getItem("conan_recently_viewed");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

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

  const allPlayableEpisodes = useMemo(() => {
    let list = [...visibleEpisodes];

    if (activeTab === "specials") {
      list = list.filter((ep) => ep.type === "special");
    } else if (canonFilter === "favorites") {
      list = list.filter((ep) => favorites.includes(ep.id));
    } else if (canonFilter === "unwatched") {
      list = list.filter((ep) => !watched.includes(ep.id));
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
        if (a.orderIndex !== undefined && b.orderIndex !== undefined && a.orderIndex !== b.orderIndex) {
          return a.orderIndex - b.orderIndex;
        }
        return b.episodeNumber - a.episodeNumber;
      });
    }
    return sorted;
  }, [visibleEpisodes, activeTab, canonFilter, deferredQuery, sortOrder, favorites, watched, episodeRatings]);

  const filteredMovies = useMemo(() => {
    let list = [...visibleMovies];
    if (canonFilter === "favorites") {
      list = list.filter((m) => favorites.includes(m.id));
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
    return [...list].sort((a, b) => b.episodeNumber - a.episodeNumber);
  }, [visibleMovies, canonFilter, favorites, deferredQuery, sortOrder, episodeRatings]);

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

  const openStream = (ep: Episode, collectionTitle: string) => {
    setActivePlayer({ episode: ep, collectionTitle });
    const isMovieItem = ep.type === "movie" || ep.showId === "conan-movies";
    markWatched(ep.id, parseDurationMinutes(ep.duration, isMovieItem));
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
      localStorage.setItem("conan_recently_viewed", JSON.stringify(updated));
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

  // Reset pagination whenever the list changes shape
  useEffect(() => setVisibleCount(pageSize), [activeTab, canonFilter, deferredQuery, sortOrder, pageSize]);

  // Global shortcuts: Ctrl/⌘+K opens quick search, "/" focuses the search box, Escape closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFavoritesOpen(false);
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
    const handleClosePlayerEvent = () => closeStream();
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-palette", openPalette);
    window.addEventListener("open-favorites", openFavorites);
    window.addEventListener("close-player", handleClosePlayerEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-palette", openPalette);
      window.removeEventListener("open-favorites", openFavorites);
      window.removeEventListener("close-player", handleClosePlayerEvent);
    };
  }, [activePlayer, closeStream]);

  const activePlaylist = useMemo(() => {
    if (!activePlayer) return [];
    const isMovie = activePlayer.episode.showId === "conan-movies" || activePlayer.episode.type === "movie";
    return isMovie ? filteredMovies : allPlayableEpisodes;
  }, [activePlayer, filteredMovies, allPlayableEpisodes]);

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

  const latestWorkCoverSrc = useMemo(() => {
    if (latestPublishedWork && resolveImageKey(latestPublishedWork.item.coverImage, imageLibrary)) {
      return latestPublishedWork.item.coverImage;
    }
    return heroArtSrc;
  }, [latestPublishedWork, heroArtSrc, imageLibrary]);

  const showHero = activeTab === "all" && !searchQuery.trim();
  const showCharactersSection = activeTab === "characters";
  const showStatsSection = activeTab === "stats";
  const showMoviesSection = activeTab === "all" || activeTab === "movies";
  const showEpisodesSection = activeTab === "all" || activeTab === "episodes" || activeTab === "specials";
  const showNewsSection = activeTab === "news";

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
            language={language}
            phoneMode={phoneMode}
          />
        </Suspense>
      )}

      {/* Local Favorites List Modal */}
      {favoritesOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setFavoritesOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] bg-[#0B0F18] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0D121D]">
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
                    className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-red-400 bg-white/5 hover:bg-red-600/10 border border-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    {t(language, "clearFavorites")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFavoritesOpen(false)}
                  className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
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

      {/* Full News Dispatch Reader Modal */}
      {selectedNewsItem && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setSelectedNewsItem(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] bg-[#0B0F18] border border-white/15 rounded-2xl shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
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
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer shrink-0"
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

      {/* Google Drive / moktada Video Player Overlay */}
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
            onSelectItem={(ep) => openStream(ep, activePlayer.collectionTitle)}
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
          />
        </Suspense>
      )}

      {/* Split-Screen Detective Conan Hero Showcase */}
      {showHero && (
        <section className="relative border-b border-white/10 overflow-hidden bg-[radial-gradient(ellipse_at_top_right,rgba(220,38,38,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(185,28,28,0.08),transparent_55%)]">
          <div
            className={`relative z-10 max-w-6xl mx-auto ${
              phoneMode ? "px-3.5 pt-6 pb-8" : "px-4 sm:px-8 pt-10 pb-12 lg:py-16"
            }`}
          >
            <div
              className={`grid items-center ${
                phoneMode ? "grid-cols-1 gap-6" : "grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10"
              }`}
            >
              {/* Typographic Focus Column */}
              <div className={`${phoneMode ? "" : "lg:col-span-6"} flex flex-col justify-center fade-up`}>
                <p className="text-xs font-mono text-red-400 tracking-wide mb-2.5">
                  {t(language, "heroKicker")}
                </p>

                <h1
                  className={`font-bold text-white leading-tight text-balance ${
                    phoneMode ? "text-2xl" : "text-3xl sm:text-4xl lg:text-5xl"
                  }`}
                >
                  {heroTitleText}
                </h1>

                <p
                  className={`text-slate-300 leading-relaxed mt-3 max-w-2xl ${
                    phoneMode ? "text-xs" : "text-sm sm:text-base mt-4"
                  }`}
                >
                  {heroDescText}
                </p>

                <div className={`flex flex-wrap items-center gap-2.5 ${phoneMode ? "mt-5" : "gap-4 mt-8"}`}>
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
                      className={`inline-flex items-center justify-center gap-2 text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer font-semibold ${
                        phoneMode ? "w-full px-4 py-2.5 text-xs" : "gap-2.5 px-6 py-3 text-sm"
                      }`}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{t(language, "heroPrimaryCta")}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-sfx="tab"
                    onClick={() => onChangeTab("movies")}
                    className={`inline-flex items-center justify-center gap-2 font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      phoneMode ? "flex-1 px-3 py-2.5 text-xs" : "px-5 py-3 text-sm"
                    }`}
                  >
                    <Clapperboard className="w-4 h-4 text-red-400" />
                    <span>{t(language, "heroSecondaryCta")}</span>
                  </button>

                  <button
                    type="button"
                    data-sfx="deduction"
                    onClick={pickRandom}
                    className={`inline-flex items-center justify-center gap-2 font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer group/rnd ${
                      phoneMode ? "flex-1 px-3 py-2.5 text-xs" : "px-5 py-3 text-sm"
                    }`}
                  >
                    <Shuffle className="w-4 h-4 text-red-400 transition-transform duration-300 group-hover/rnd:rotate-180" />
                    <span>{t(language, "randomPick")}</span>
                  </button>

                  <button
                    type="button"
                    data-sfx="deduction"
                    onClick={() => setQuizModalState({ open: true, episode: null })}
                    className={`inline-flex items-center justify-center gap-2 font-semibold text-red-200 hover:text-white bg-red-600/15 hover:bg-red-600 border border-red-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      phoneMode ? "w-full px-3 py-2.5 text-xs" : "px-5 py-3 text-sm"
                    }`}
                  >
                    <Brain className="w-4 h-4" />
                    <span>{t(language, "detectiveQuiz")}</span>
                  </button>

                  <button
                    type="button"
                    data-sfx="chime"
                    onClick={() => window.dispatchEvent(new Event("open-agasa"))}
                    className={`inline-flex items-center justify-center gap-2 font-semibold text-amber-200 hover:text-white bg-amber-500/10 hover:bg-amber-600/25 border border-amber-400/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      phoneMode ? "w-full px-3 py-2.5 text-xs" : "px-4 py-2.5 text-sm"
                    }`}
                  >
                    <img
                      src={AGASA_PORTRAIT_IMAGE}
                      alt={t(language, "askAgasa")}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover object-top bg-white border border-amber-300/60 shrink-0"
                    />
                    <span>{t(language, "askAgasa")}</span>
                  </button>
                </div>
              </div>

              {/* 16:9 Latest Release Showcase Screen */}
              <div className={`${phoneMode ? "" : "lg:col-span-6"} fade-up`} style={{ animationDelay: "120ms" }}>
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
                  className={`group w-full aspect-video rounded-xl overflow-hidden border border-white/15 hover:border-red-500/60 bg-[#090D16] relative shadow-2xl transition-colors ${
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

                  {latestPublishedWork && (
                    <>
                      <div className="absolute top-3 start-3 z-10 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-red-500/40 text-[11px] font-semibold text-white pointer-events-none">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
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

            {/* Full-Width 4-Column Metrics Strip */}
            <div
              className={`grid grid-cols-2 border border-white/10 bg-[#0D111A]/80 backdrop-blur-md rounded-xl divide-y divide-white/10 ${
                phoneMode ? "mt-6" : "mt-10 lg:grid-cols-4 lg:divide-y-0 lg:divide-x lg:divide-x-reverse"
              }`}
            >
              <div className={phoneMode ? "p-3.5" : "p-4 sm:p-5"}>
                <span className="text-xs text-slate-400 block">{t(language, "statEpisodes")}</span>
                <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1 block">
                  {visibleEpisodes.length}
                </span>
              </div>
              <div className={phoneMode ? "p-3.5" : "p-4 sm:p-5"}>
                <span className="text-xs text-slate-400 block">{t(language, "statMovies")}</span>
                <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1 block">
                  {visibleMovies.length}
                </span>
              </div>
              <div className={phoneMode ? "p-3.5" : "p-4 sm:p-5"}>
                <span className="text-xs text-slate-400 block">{t(language, "statSpecials")}</span>
                <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1 block">
                  {specialCount}
                </span>
              </div>
              <div className={phoneMode ? "p-3.5" : "p-4 sm:p-5"}>
                <span className="text-xs text-slate-400 block">{t(language, "statPlayer")}</span>
                <span className="text-xl sm:text-2xl font-bold text-red-400 font-mono mt-1 block">
                  {t(language, "statPlayerVal")}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Container */}
      <div
        className={`max-w-6xl mx-auto ${
          phoneMode ? "px-3.5 py-6 space-y-8" : "px-4 sm:px-8 py-10 space-y-12"
        }`}
      >
        {/* Member Welcome Note (plain unboxed typography) */}
        {memberUser && (
          <div className="text-xs text-slate-400 flex items-center justify-between -mb-4">
            <span>
              {t(language, "welcomeMember")}{" "}
              <strong className="text-white font-semibold">
                {memberUser.displayName || memberUser.email}
              </strong>
            </span>
            <span className="font-mono text-slate-500">{t(language, "memberStatus")}</span>
          </div>
        )}

        {/* Workspace Search, Filter & Language Toolbar (Hidden in News, Characters & Stats tabs) */}
        {!showNewsSection && !showCharactersSection && !showStatsSection && (
        <div
          className={`flex justify-between gap-3 pb-5 border-b border-white/10 ${
            phoneMode ? "flex-col items-stretch" : "flex-col lg:flex-row lg:items-center gap-4 pb-6"
          }`}
        >
          {/* Search Input */}
          <div className={`relative w-full ${phoneMode ? "" : "lg:w-80"}`}>
            <input
              type="text"
              ref={searchRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(language, "searchPlaceholder")}
              className="w-full bg-[#0D111A] border border-white/10 focus:border-red-500/70 rounded-lg px-4 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 outline-none transition-colors"
            />
            <Search className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchRef.current?.focus();
                }}
                aria-label={t(language, "clearSearch")}
                title={t(language, "clearSearch")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Interactive Filters, Sort & Language Switcher */}
          <div className="flex flex-wrap items-center gap-3">
            {activeTab !== "movies" && activeTab !== "specials" && (
              <div className="flex items-center gap-1 p-1 bg-[#0D111A] border border-white/10 rounded-lg max-w-full overflow-x-auto hide-scrollbar">
                {(
                  [
                    { key: "all", label: t(language, "all") },
                    { key: "manga", label: t(language, "mangaCanon") },
                    { key: "special", label: t(language, "specials") },
                    { key: "filler", label: t(language, "filler") },
                    { key: "favorites", label: t(language, "favorites") },
                    { key: "unwatched", label: t(language, "unwatched") },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-sfx="tab"
                    onClick={() => setCanonFilter(item.key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      canonFilter === item.key
                        ? "bg-red-600 text-white"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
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
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#0D111A] hover:bg-white/5 border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortOrder === "top_rated"
                    ? "text-amber-300 border-amber-500/40"
                    : "text-slate-200 border-white/10"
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

            <button
              type="button"
              data-sfx="tab"
              onClick={() => onChangeTab("characters")}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-red-400" />
              <span>{t(language, "navCharacters")}</span>
            </button>

            <button
              type="button"
              data-sfx="tab"
              onClick={() => onChangeTab("stats")}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-200 hover:text-white bg-red-600/15 hover:bg-red-600 border border-red-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Brain className="w-3.5 h-3.5" />
              <span>{t(language, "detectiveQuiz")}</span>
            </button>

            <button
              type="button"
              data-sfx="chime"
              onClick={() => window.dispatchEvent(new Event("open-agasa"))}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-amber-200 hover:text-white bg-amber-500/10 hover:bg-amber-600/25 border border-amber-400/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src={AGASA_PORTRAIT_IMAGE}
                alt={t(language, "askAgasa")}
                referrerPolicy="no-referrer"
                className="w-4 h-4 rounded-full object-cover object-top bg-white shrink-0"
              />
              <span>{t(language, "askAgasa")}</span>
            </button>

            <button
              type="button"
              onClick={() => setFavoritesOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-red-600/15 border border-white/10 hover:border-red-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Ctrl + K"
            >
              <Command className="w-3.5 h-3.5 text-red-400" />
              <span>{t(language, "quickSearch")}</span>
              <kbd className="text-[10px] font-mono text-slate-500">Ctrl K</kbd>
            </button>

            <button
              type="button"
              onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>{t(language, "languageToggle")}</span>
            </button>
          </div>
        </div>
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
              onJumpToArchiveSearch={(query, isMovie) => {
                setCanonFilter("all");
                setSearchQuery(query);
                onChangeTab(isMovie ? "movies" : "episodes");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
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

              <div className={`flex items-center gap-3 w-full ${phoneMode ? "" : "md:w-auto"}`}>
                <div className={`relative flex-1 ${phoneMode ? "" : "md:w-72"}`}>
                  <input
                    type="text"
                    value={newsSearchQuery}
                    onChange={(e) => setNewsSearchQuery(e.target.value)}
                    placeholder={t(language, "newsSearchPlaceholder")}
                    className="w-full bg-[#0D111A] border border-white/10 focus:border-red-500/70 rounded-lg px-4 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 outline-none transition-colors"
                  />
                  <Search className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <button
                  type="button"
                  onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t(language, "languageToggle")}</span>
                </button>
              </div>
            </div>

            {sortedNews.length === 0 ? (
              <div className="border border-white/10 bg-[#0D111A]/80 rounded-2xl p-14 text-center space-y-3">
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
                      className={`group bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/60 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer transition-all card-lift ${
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

        {/* Continue Watching Strip */}
        {activeTab === "all" && !searchQuery.trim() && recentlyViewed.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg sm:text-xl font-bold text-white">
                {t(language, "continueWatching")}
              </h2>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-2 hide-scrollbar">
              {recentlyViewed.map((rv) => {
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

                return (
                  <div
                    key={rv.id}
                    onClick={() => openStream(matchedEp, rv.collectionTitle)}
                    className={`group flex-none text-start bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/50 rounded-xl overflow-hidden transition-colors cursor-pointer ${
                      phoneMode ? "w-56" : "w-64"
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
                    </div>
                    <div className="p-3.5">
                      <span className="text-xs font-mono text-red-400 tabular-nums block">
                        {numStr}
                      </span>
                      <p className="text-sm font-semibold text-white truncate mt-0.5 group-hover:text-red-400 transition-colors">
                        {matchedEp.title}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Saved Favorites Strip (Local Device Library) */}
        {activeTab === "all" && !searchQuery.trim() && favoriteEntries.length > 0 && (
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

            <div className="flex gap-4 overflow-x-auto pb-2 hide-scrollbar">
              {favoriteEntries.map(({ item: favItem, isMovie, collectionTitle }) => {
                const numStr = isMovie
                  ? `${t(language, "movieLabel")} ${favItem.episodeNumber.toString().padStart(2, "0")}`
                  : `${t(language, "ep")} ${favItem.episodeNumber.toString().padStart(2, "0")}`;
                const hasImage = Boolean(resolveImageKey(favItem.coverImage, imageLibrary));

                return (
                  <div
                    key={`fav-${favItem.id}`}
                    onClick={() => openStream(favItem, collectionTitle)}
                    className={`group flex-none text-start bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/50 rounded-xl overflow-hidden transition-colors cursor-pointer relative ${
                      phoneMode ? "w-56" : "w-64"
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
                        className="absolute top-2 end-2 z-20 p-1.5 rounded-lg bg-black/75 hover:bg-red-600 border border-white/15 text-red-400 hover:text-white transition-colors cursor-pointer"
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
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* News Room Preview Strip on Home Tab */}
        {activeTab === "all" && !searchQuery.trim() && sortedNews.length > 0 && (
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
              className={`grid gap-4 ${
                phoneMode ? "grid-cols-1" : "grid-cols-1 md:grid-cols-3"
              }`}
            >
              {sortedNews.slice(0, 3).map((item) => {
                const thumb = resolveImageKey(item.image, imageLibrary);
                return (
                  <article
                    key={`home-news-${item.id}`}
                    onClick={() => setSelectedNewsItem(item)}
                    className="group bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/50 rounded-xl overflow-hidden flex flex-col cursor-pointer transition-colors"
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

        {/* Section 1: Detective Conan Movies */}
        {showMoviesSection && (
          <section>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white">
                  {t(language, "featuredMoviesTitle")}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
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
                className={`grid gap-4 ${
                  phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                }`}
              >
                {filteredMovies.map((movie) => {
                  const movieNumLabel = `${t(language, "movieLabel")} ${movie.episodeNumber
                    .toString()
                    .padStart(2, "0")}`;
                  const yearText = movie.releaseDate ? movie.releaseDate.slice(0, 4) : "";
                  const hasImage = Boolean(resolveImageKey(movie.coverImage, imageLibrary));

                  return (
                    <article
                      key={movie.id}
                      onClick={() =>
                        openStream(movie, moviesShow?.title || t(language, "featuredMoviesTitle"))
                      }
                      className="group perf-card card-lift bg-[#0D111A]/95 border border-white/10 hover:border-red-500/60 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer"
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
                                  <span>{t(language, "watchNow")}</span>
                                </span>
                              </div>
                            </>
                          )}
                        </div>

                        <div className="p-4 sm:p-5">
                          <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                            <span className="text-red-400">{movieNumLabel}</span>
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

                          <h3 className="text-sm sm:text-base font-bold text-white mt-1.5 line-clamp-2 group-hover:text-red-400 transition-colors">
                            {movie.title}
                          </h3>

                          {movie.description && (
                            <p className="text-xs text-slate-400 line-clamp-2 mt-2 leading-relaxed">
                              {movie.description}
                            </p>
                          )}

                          <CardDualRating
                            episodeId={movie.id}
                            summary={episodeRatings[movie.id]}
                            onRate={onRateEpisode}
                            language={language}
                          />
                        </div>
                      </div>

                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1 flex items-center gap-2.5">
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
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{t(language, "watchNow")}</span>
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
                          className={`inline-flex items-center justify-center p-2 rounded-lg border transition-all active:scale-90 cursor-pointer shrink-0 ${
                            copiedLinkId === movie.id
                              ? "text-emerald-400 bg-emerald-600/15 border-emerald-500/40"
                              : "text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border-white/10"
                          }`}
                        >
                          {copiedLinkId === movie.id ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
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
                          className={`inline-flex items-center justify-center p-2 rounded-lg border transition-all active:scale-90 cursor-pointer shrink-0 ${
                            favorites.includes(movie.id)
                              ? "text-red-500 bg-red-600/15 border-red-500/40"
                              : "text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border-white/10"
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${favorites.includes(movie.id) ? "fill-current" : ""}`} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Section 2: Detective Conan Episodes */}
        {showEpisodesSection && (
          <section>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white">
                  {activeTab === "specials"
                    ? t(language, "navSpecials")
                    : t(language, "episodesArchiveTitle")}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {t(language, "episodesArchiveSubtitle")}
                </p>
              </div>

              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {allPlayableEpisodes.length} {t(language, "episodes")}
              </span>
            </div>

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
                {allPlayableEpisodes.slice(0, visibleCount).map((ep) => {
                  const epLabel = `${t(language, "ep")} ${ep.episodeNumber
                    .toString()
                    .padStart(2, "0")}`;
                  const streamUrl = ep.watchLinks?.[0]?.url || ep.link;
                  const downloadUrl =
                    ep.downloadLinks?.[0]?.url ||
                    (isGoogleDriveUrl(streamUrl) ? getDriveDownloadLink(streamUrl) : streamUrl);
                  const hasImage = Boolean(resolveImageKey(ep.coverImage, imageLibrary));

                  return (
                    <article
                      key={ep.id}
                      className="group perf-card card-lift bg-[#0D111A]/95 border border-white/10 hover:border-white/25 rounded-xl overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {/* 16:9 Thumbnail / Key Input Slot */}
                        <div
                          onClick={() =>
                            openStream(ep, episodesShow?.title || t(language, "episodes"))
                          }
                          className="aspect-video w-full bg-[#090D16] overflow-hidden relative cursor-pointer"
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
                              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                <span className="w-11 h-11 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                                  <Play className="w-4 h-4 fill-current" />
                                </span>
                              </div>
                            </>
                          )}
                        </div>

                        {/* Unboxed Metadata + Content */}
                        <div className="p-4 sm:p-5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums">
                            <span className="text-red-500 font-semibold">{epLabel}</span>
                            {watched.includes(ep.id) && (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-400"
                                aria-label={t(language, "markWatched")}
                              />
                            )}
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
                                  <Clock className="w-3 h-3" />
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
                            className="text-base font-bold text-white mt-2 line-clamp-1 group-hover:text-red-400 transition-colors cursor-pointer"
                          >
                            {ep.title}
                          </h3>

                          {ep.description && (
                            <p className="text-xs text-slate-400 line-clamp-2 mt-2 leading-relaxed">
                              {ep.description}
                            </p>
                          )}

                          {(ep.releaseDate || ep.staff) && (
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-3 font-mono tabular-nums">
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

                      {/* Clean Action Row */}
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-2 flex items-center gap-2.5">
                        <button
                          type="button"
                          data-sfx="deduction"
                          onClick={() =>
                            openStream(ep, episodesShow?.title || t(language, "episodes"))
                          }
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{t(language, "watchNow")}</span>
                        </button>

                        <button
                          type="button"
                          data-sfx="success"
                          onClick={() => void handleCopyShareLink(ep.id)}
                          aria-label={t(language, "copyLink")}
                          title={t(language, "copyLink")}
                          className={`inline-flex items-center justify-center p-2.5 rounded-lg border transition-all active:scale-90 cursor-pointer shrink-0 ${
                            copiedLinkId === ep.id
                              ? "text-emerald-400 bg-emerald-600/15 border-emerald-500/40"
                              : "text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border-white/10"
                          }`}
                        >
                          {copiedLinkId === ep.id ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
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
                          className={`inline-flex items-center justify-center p-2.5 rounded-lg border transition-all active:scale-90 cursor-pointer shrink-0 ${
                            favorites.includes(ep.id)
                              ? "text-red-500 bg-red-600/15 border-red-500/40"
                              : "text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border-white/10"
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${favorites.includes(ep.id) ? "fill-current" : ""}`} />
                        </button>

                        {downloadUrl && (
                          <a
                            href={downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            title={t(language, "download")}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{t(language, "download")}</span>
                          </a>
                        )}
                      </div>
                    </article>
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
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-white/5 hover:bg-red-600 border border-white/15 hover:border-red-500 rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                  <span>{t(language, "loadMore")}</span>
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
