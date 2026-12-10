import { useState, useMemo, useEffect, useRef, useDeferredValue } from "react";
import { toast } from "sonner";
import { User } from "firebase/auth";
import { Episode, ImageLibraryItem, PlatformConfig, Role, Show } from "../types";
import {
  getDriveDownloadLink,
  isGoogleDriveUrl,
  resolveImageKey,
  buildEpisodeShareUrl,
  copyTextToClipboard,
} from "../utils";
import { useAppContext } from "../AppContext";
import { Language, t, translateEpisodeType } from "../lib/i18n";
import { HERO_FEATURE_IMAGE } from "../lib/initialData";
import GoogleDrivePlayer from "./GoogleDrivePlayer";
import CommandPalette from "./CommandPalette";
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
} from "lucide-react";

const PAGE_SIZE = 60;

interface ConanDashboardProps {
  activeTab: "all" | "episodes" | "movies" | "specials";
  onChangeTab: (tab: "all" | "episodes" | "movies" | "specials") => void;
  shows: Show[];
  role?: Role;
  platformConfig: PlatformConfig;
  onUpdatePlatformConfig: (partial: Partial<PlatformConfig>) => void;
  onUpdateEpisode: (episodeId: string, updatedData: Partial<Episode>) => Promise<void>;
  imageLibrary?: ImageLibraryItem[];
  memberUser?: User | null;
}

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
  role,
  platformConfig,
  onUpdatePlatformConfig,
  onUpdateEpisode,
  imageLibrary = [],
  memberUser,
}: ConanDashboardProps) {
  const { language, setLanguage } = useAppContext();

  const [searchQuery, setSearchQuery] = useState("");
  const [canonFilter, setCanonFilter] = useState<"all" | "manga" | "special" | "filler" | "favorites" | "unwatched">("all");
  const deferredQuery = useDeferredValue(searchQuery);
  const { favorites, watched, toggleFavorite, clearFavorites, markWatched } = useLibrary();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const searchRef = useRef<HTMLInputElement>(null);
  const didAutoOpenWatchRef = useRef(false);
  const [sortOrder, setSortOrder] = useState<"sequential" | "newest">("sequential");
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
    if (sortOrder === "newest") {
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
  }, [visibleEpisodes, activeTab, canonFilter, deferredQuery, sortOrder, favorites, watched]);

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
    return [...list].sort((a, b) => b.episodeNumber - a.episodeNumber);
  }, [visibleMovies, canonFilter, favorites, deferredQuery]);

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

  const latestPublishedEpisode = useMemo(() => {
    const published = visibleEpisodes.filter((e) => e.status !== "draft");
    if (published.length === 0) return visibleMovies[0] || null;
    return [...published].sort((a, b) => b.episodeNumber - a.episodeNumber)[0];
  }, [visibleEpisodes, visibleMovies]);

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

  const closeStream = () => {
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
  };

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
  useEffect(() => setVisibleCount(PAGE_SIZE), [activeTab, canonFilter, deferredQuery, sortOrder]);

  // Global shortcuts: Ctrl/⌘+K opens quick search, "/" focuses the search box
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFavoritesOpen(false);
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
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-palette", openPalette);
    window.addEventListener("open-favorites", openFavorites);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-palette", openPalette);
      window.removeEventListener("open-favorites", openFavorites);
    };
  }, [activePlayer]);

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

  const showHero = activeTab === "all" && !searchQuery.trim();
  const showMoviesSection = activeTab === "all" || activeTab === "movies";
  const showEpisodesSection = activeTab === "all" || activeTab === "episodes" || activeTab === "specials";

  return (
    <div className="w-full">
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={paletteItems}
        onSelect={openStream}
        language={language}
      />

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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

      {/* Google Drive Video Player Overlay */}
      {activePlayer && (
        <GoogleDrivePlayer
          item={activePlayer.episode}
          collectionTitle={activePlayer.collectionTitle}
          playlist={activePlaylist}
          imageLibrary={imageLibrary}
          onSelectItem={(ep) => openStream(ep, activePlayer.collectionTitle)}
          onClose={closeStream}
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
      )}

      {/* Split-Screen Detective Conan Hero Showcase (pure CSS atmospheric gradient + user-provided image) */}
      {showHero && (
        <section className="relative border-b border-white/10 overflow-hidden bg-[radial-gradient(ellipse_at_top_right,rgba(220,38,38,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(185,28,28,0.08),transparent_55%)]">
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-8 pt-10 pb-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Typographic Focus Column */}
              <div className="lg:col-span-6 flex flex-col justify-center fade-up">
                <p className="text-xs font-mono text-red-400 tracking-wide mb-3">
                  {t(language, "heroKicker")}
                </p>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight text-balance">
                  {heroTitleText}
                </h1>

                <p className="text-sm sm:text-base text-slate-300 leading-relaxed mt-4 max-w-2xl">
                  {heroDescText}
                </p>

                <div className="flex flex-wrap items-center gap-4 mt-8">
                  {latestPublishedEpisode && (
                    <button
                      type="button"
                      onClick={() =>
                        openStream(
                          latestPublishedEpisode,
                          episodesShow?.title || t(language, "episodes")
                        )
                      }
                      className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{t(language, "heroPrimaryCta")}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onChangeTab("movies")}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Clapperboard className="w-4 h-4 text-red-400" />
                    <span>{t(language, "heroSecondaryCta")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={pickRandom}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer group/rnd"
                  >
                    <Shuffle className="w-4 h-4 text-red-400 transition-transform duration-300 group-hover/rnd:rotate-180" />
                    <span>{t(language, "randomPick")}</span>
                  </button>
                </div>
              </div>

              {/* 16:9 Official Detective Conan Artwork Showcase / Key Slot */}
              <div className="lg:col-span-6 fade-up" style={{ animationDelay: "120ms" }}>
                <div className="group w-full aspect-video rounded-xl overflow-hidden border border-white/15 bg-[#090D16] relative shadow-2xl">
                  <ImageKeySlot
                    src={heroArtSrc}
                    alt={t(language, "brandName")}
                    numberLabel="HERO KEY"
                    variant="hero"
                    canEditKey={canManage}
                    onSaveKey={(key) => onUpdatePlatformConfig({ heroImage: key })}
                    imageLibrary={imageLibrary}
                    language={language}
                    className="object-center"
                  />
                  {resolveImageKey(heroArtSrc, imageLibrary) && (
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
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-white/10 bg-[#0D111A]/80 backdrop-blur-md rounded-xl divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-white/10">
              <div className="p-4 sm:p-5">
                <span className="text-xs text-slate-400 block">{t(language, "statEpisodes")}</span>
                <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1 block">
                  {visibleEpisodes.length}
                </span>
              </div>
              <div className="p-4 sm:p-5">
                <span className="text-xs text-slate-400 block">{t(language, "statMovies")}</span>
                <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1 block">
                  {visibleMovies.length}
                </span>
              </div>
              <div className="p-4 sm:p-5">
                <span className="text-xs text-slate-400 block">{t(language, "statSpecials")}</span>
                <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1 block">
                  {specialCount}
                </span>
              </div>
              <div className="p-4 sm:p-5">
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
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-10 space-y-12">
        {/* Member Welcome Note (plain unboxed typography) */}
        {memberUser && (
          <div className="text-xs text-slate-400 flex items-center justify-between -mb-6">
            <span>
              {t(language, "welcomeMember")}{" "}
              <strong className="text-white font-semibold">
                {memberUser.displayName || memberUser.email}
              </strong>
            </span>
            <span className="font-mono text-slate-500">{t(language, "memberStatus")}</span>
          </div>
        )}

        {/* Workspace Search, Filter & Language Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-white/10">
          {/* Search Input */}
          <div className="relative w-full lg:w-80">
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

            {showEpisodesSection && (
              <button
                type="button"
                onClick={() =>
                  setSortOrder((prev) => (prev === "sequential" ? "newest" : "sequential"))
                }
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0D111A] hover:bg-white/5 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-red-400" />
                <span>
                  {sortOrder === "newest" ? t(language, "sortNewest") : t(language, "sortSequential")}
                </span>
              </button>
            )}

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
                    className="group flex-none w-64 text-start bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/50 rounded-xl overflow-hidden transition-colors cursor-pointer"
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
                    className="group flex-none w-64 text-start bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/50 rounded-xl overflow-hidden transition-colors cursor-pointer relative"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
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
                      className="group card-in card-lift bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-red-500/60 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer"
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
                        </div>
                      </div>

                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1 flex items-center gap-2.5">
                        <button
                          type="button"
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
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {allPlayableEpisodes.slice(0, visibleCount).map((ep, idx) => {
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
                      style={{ animationDelay: `${(idx % 12) * 35}ms` }}
                      className="group card-in card-lift bg-[#0D111A]/85 backdrop-blur-sm border border-white/10 hover:border-white/25 rounded-xl overflow-hidden flex flex-col justify-between"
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
                        </div>
                      </div>

                      {/* Clean Action Row */}
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-2 flex items-center gap-2.5">
                        <button
                          type="button"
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
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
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
