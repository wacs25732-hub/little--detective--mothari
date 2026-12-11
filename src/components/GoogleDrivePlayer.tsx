import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { toast } from "sonner";
import { Episode, EpisodeRatingSummary, ImageLibraryItem } from "../types";
import {
  extractDriveFileId,
  getDriveDownloadLink,
  getDrivePreviewLink,
  getDriveViewLink,
  isDirectVideoUrl,
  isGoogleDriveUrl,
  resolveImageKey,
  buildEpisodeShareUrl,
  copyTextToClipboard,
} from "../utils";
import { useAppContext } from "../AppContext";
import { t, translateEpisodeType } from "../lib/i18n";
import {
  formatTimestamp,
  parseTimestampInput,
  TimestampBookmark,
  useLibrary,
} from "../lib/useLibrary";
import { isLocalMediaRef } from "../lib/localMediaStore";
import CustomVideoPlayer from "./CustomVideoPlayer";
import {
  X,
  ExternalLink,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Maximize2,
  Minimize2,
  Play,
  HardDrive,
  Camera,
  Copy,
  Trash2,
  ArrowUpDown,
  List,
  LayoutList,
  PanelRightClose,
  PanelRightOpen,
  Check,
  Heart,
  Monitor,
  Gauge,
  Share2,
  Home,
  Smartphone,
  Bookmark,
  BookmarkPlus,
  Clock,
  Brain,
  Star,
  Users,
} from "lucide-react";

interface GoogleDrivePlayerProps {
  item: Episode;
  collectionTitle: string;
  playlist?: Episode[];
  imageLibrary?: ImageLibraryItem[];
  ratingSummary?: EpisodeRatingSummary;
  onRate?: (episodeId: string, rating: number) => Promise<void> | void;
  onSelectItem?: (item: Episode) => void;
  onOpenQuiz?: (episode: Episode) => void;
  onClose: () => void;
  onGoHome?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

interface CapturedScreenshot {
  id: string;
  dataUrl: string;
  filename: string;
  label: string;
  capturedAt: string;
}

const RANGE_CHUNK = 100;
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const RESOLUTION_PRESETS = ["Auto", "1080p", "720p", "480p", "360p"] as const;

const readStoredSpeed = (): number => {
  try {
    const raw = Number(localStorage.getItem("conan_playback_speed"));
    return SPEED_OPTIONS.includes(raw as (typeof SPEED_OPTIONS)[number]) ? raw : 1;
  } catch {
    return 1;
  }
};

const readStoredResolution = (): string => {
  try {
    return localStorage.getItem("conan_preferred_quality") || "Auto";
  } catch {
    return "Auto";
  }
};

export default function GoogleDrivePlayer({
  item,
  collectionTitle,
  playlist = [],
  imageLibrary = [],
  ratingSummary,
  onRate,
  onSelectItem,
  onOpenQuiz,
  onClose,
  onGoHome,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}: GoogleDrivePlayerProps) {
  const { language, phoneMode, togglePhoneMode } = useAppContext();
  const { favorites, bookmarks, toggleFavorite, addBookmark, removeBookmark } = useLibrary();
  const isItemFavorite = favorites.includes(item.id);
  const episodeBookmarks = useMemo(
    () => bookmarks.filter((b) => b.episodeId === item.id),
    [bookmarks, item.id]
  );
  const sources =
    item.watchLinks && item.watchLinks.length > 0
      ? item.watchLinks
      : [{ quality: isGoogleDriveUrl(item.link) ? "Google Drive" : "HD Stream", url: item.link }];

  const [selectedSourceIndex, setSelectedSourceIndex] = useState(0);
  const [playerEngine, setPlayerEngine] = useState<"drive" | "moktada">(() => {
    try {
      const saved = localStorage.getItem("conan_player_engine");
      return saved === "moktada" ? "moktada" : "drive";
    } catch {
      return "drive";
    }
  });
  const [isLoadingFrame, setIsLoadingFrame] = useState(true);
  const [theaterMode, setTheaterMode] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(true);
  const [compactList, setCompactList] = useState(false);
  const [reverseList, setReverseList] = useState(false);
  const [selectedRange, setSelectedRange] = useState<string>("all");
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(readStoredSpeed);
  const [preferredResolution, setPreferredResolution] = useState<string>(readStoredResolution);
  const [openMenu, setOpenMenu] = useState<"quality" | "speed" | null>(null);

  // Deduction scene timestamp bookmarks
  const [seekTarget, setSeekTarget] = useState<{ seconds: number; nonce: number } | null>(null);
  const [showBookmarkForm, setShowBookmarkForm] = useState(false);
  const [bookmarkTimeInput, setBookmarkTimeInput] = useState("00:00");
  const [bookmarkLabelInput, setBookmarkLabelInput] = useState("");
  const bookmarkLabelRef = useRef<HTMLInputElement>(null);

  // Screenshot states
  const [isCapturing, setIsCapturing] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [screenshots, setScreenshots] = useState<CapturedScreenshot[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [linkCopiedState, setLinkCopiedState] = useState(false);
  const [previewShot, setPreviewShot] = useState<CapturedScreenshot | null>(null);
  const [showPostEpisodeQuizBanner, setShowPostEpisodeQuizBanner] = useState(false);
  const [hoverRating, setHoverRating] = useState<number | null>(null);

  const playerViewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const activeListItemRef = useRef<HTMLButtonElement>(null);
  const controlsMenuRef = useRef<HTMLDivElement>(null);

  const activeSource = sources[selectedSourceIndex] || sources[0];
  const activeUrl = activeSource?.url || item.link || "";
  const driveSource = useMemo(
    () => sources.find((s) => isGoogleDriveUrl(s.url)) || null,
    [sources]
  );
  const directSource = useMemo(
    () => sources.find((s) => isDirectVideoUrl(s.url) && !isGoogleDriveUrl(s.url)) || null,
    [sources]
  );
  const driveFileId = extractDriveFileId(activeUrl) || extractDriveFileId(driveSource?.url || "");
  const isDrive = Boolean(driveFileId);
  const isMp4 = isDirectVideoUrl(activeUrl);
  const driveEmbedUrl = driveSource?.url || (isGoogleDriveUrl(activeUrl) ? activeUrl : "");
  const embedSrc = driveEmbedUrl ? getDrivePreviewLink(driveEmbedUrl) : "";
  const moktadaSrc = useMemo(() => {
    if (isMp4 && !isGoogleDriveUrl(activeUrl)) return activeUrl;
    if (directSource) return directSource.url;
    if (driveFileId) return `/api/media/drive/${driveFileId}`;
    return activeUrl;
  }, [isMp4, activeUrl, directSource, driveFileId]);
  const moktadaUsesDriveProxy = Boolean(driveFileId) && (!isMp4 || isGoogleDriveUrl(activeUrl)) && !directSource;
  const usingMoktada = playerEngine === "moktada";

  const handleSelectEngine = useCallback((engine: "drive" | "moktada") => {
    setPlayerEngine(engine);
    setIsLoadingFrame(engine === "drive");
    try {
      localStorage.setItem("conan_player_engine", engine);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const isMovie = item.type === "movie" || item.showId === "conan-movies";
  const numberLabel = isMovie
    ? `${t(language, "movieLabel")} ${item.episodeNumber.toString().padStart(2, "0")}`
    : `${t(language, "ep")} ${item.episodeNumber.toString().padStart(2, "0")}`;

  useEffect(() => {
    const matchedIdx =
      preferredResolution !== "Auto"
        ? sources.findIndex((s) =>
            s.quality.toLowerCase().includes(preferredResolution.toLowerCase().replace("p", ""))
          )
        : -1;
    const nextIdx = matchedIdx >= 0 ? matchedIdx : 0;
    setSelectedSourceIndex(nextIdx);

    const initialUrl = sources[nextIdx]?.url || item.link || "";
    const hasOnlyDirect = isDirectVideoUrl(initialUrl) && !isGoogleDriveUrl(initialUrl);
    if (hasOnlyDirect) {
      setPlayerEngine("moktada");
    } else {
      try {
        const saved = localStorage.getItem("conan_player_engine");
        setPlayerEngine(saved === "moktada" ? "moktada" : "drive");
      } catch {
        setPlayerEngine("drive");
      }
    }

    setSeekTarget(null);
    setShowBookmarkForm(false);
    setBookmarkTimeInput("00:00");
    setBookmarkLabelInput("");
    setShowPostEpisodeQuizBanner(false);
    setHoverRating(null);
    setIsLoadingFrame(true);
    setOpenMenu(null);
  }, [item.id]);

  const openQuickBookmarkForm = useCallback(
    (explicitSeconds?: number) => {
      const liveTime =
        typeof explicitSeconds === "number"
          ? explicitSeconds
          : videoRef.current?.currentTime ?? 0;
      setBookmarkTimeInput(formatTimestamp(liveTime));
      setShowBookmarkForm(true);
      window.setTimeout(() => bookmarkLabelRef.current?.focus(), 40);
    },
    []
  );

  const handleSaveBookmark = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const parsedSeconds = parseTimestampInput(bookmarkTimeInput);
      if (parsedSeconds === null) {
        toast.error(t(language, "invalidTimestamp"));
        return;
      }
      const fallbackLabel =
        language === "ar"
          ? `مشهد استنتاج · ${formatTimestamp(parsedSeconds)}`
          : `Deduction scene · ${formatTimestamp(parsedSeconds)}`;
      addBookmark(item.id, parsedSeconds, bookmarkLabelInput.trim() || fallbackLabel);
      setBookmarkLabelInput("");
      setShowBookmarkForm(false);
      toast.success(t(language, "bookmarkSaved"));
    },
    [addBookmark, bookmarkLabelInput, bookmarkTimeInput, item.id, language]
  );

  const handleJumpToBookmark = useCallback(
    (bm: TimestampBookmark) => {
      if (playerEngine !== "moktada") {
        handleSelectEngine("moktada");
      }
      setSeekTarget({ seconds: bm.seconds, nonce: Date.now() });
      playerViewportRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
    [handleSelectEngine, playerEngine]
  );

  useEffect(() => {
    setIsLoadingFrame(true);
  }, [activeUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
    try {
      localStorage.setItem("conan_playback_speed", String(playbackSpeed));
    } catch {
      /* ignore storage failures */
    }
  }, [playbackSpeed, activeUrl]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (controlsMenuRef.current && !controlsMenuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    if (openMenu) {
      window.addEventListener("mousedown", handleOutside);
      return () => window.removeEventListener("mousedown", handleOutside);
    }
  }, [openMenu]);

  const handleSpeedChange = useCallback(
    (nextSpeed: number) => {
      setPlaybackSpeed(nextSpeed);
      setOpenMenu(null);
      if (videoRef.current) {
        videoRef.current.playbackRate = nextSpeed;
      }
      toast.success(
        `${t(language, "playbackSpeed")}: ${nextSpeed === 1 ? t(language, "normalSpeed") : `${nextSpeed}x`}`
      );
    },
    [language]
  );

  const handleSelectResolution = useCallback(
    (label: string, sourceIndex?: number) => {
      setPreferredResolution(label);
      try {
        localStorage.setItem("conan_preferred_quality", label);
      } catch {
        /* ignore storage failures */
      }
      if (typeof sourceIndex === "number" && sourceIndex >= 0 && sourceIndex < sources.length) {
        setSelectedSourceIndex(sourceIndex);
      } else {
        const idx = sources.findIndex((s) =>
          s.quality.toLowerCase().includes(label.toLowerCase().replace("p", ""))
        );
        if (idx >= 0) setSelectedSourceIndex(idx);
      }
      setOpenMenu(null);
      toast.success(`${t(language, "resolution")}: ${label}`);
    },
    [language, sources]
  );

  const handleCopyEpisodeLink = useCallback(async () => {
    const shareUrl = buildEpisodeShareUrl(item.id);
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setLinkCopiedState(true);
      toast.success(t(language, "linkCopied"));
      window.setTimeout(() => setLinkCopiedState(false), 1800);
    } else {
      toast.error(t(language, "linkCopyFailed"));
    }
  }, [item.id, language]);

  // Smoothly scroll the currently playing episode into view inside the side panel
  useEffect(() => {
    if (!showPlaylist) return;
    const timer = window.setTimeout(() => {
      activeListItemRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [item.id, showPlaylist, selectedRange, reverseList]);

  // Lock page scroll behind the player
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const triggerDownload = useCallback((dataUrl: string, filename: string) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const saveScreenshotResult = useCallback(
    (dataUrl: string) => {
      const slug = isMovie ? `movie-${item.episodeNumber}` : `ep-${item.episodeNumber}`;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(11, 19);
      const filename = `mothari-${slug}-${stamp}.png`;
      const shot: CapturedScreenshot = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        filename,
        label: `${numberLabel} · ${item.title}`,
        capturedAt: new Date().toLocaleTimeString(language === "ar" ? "ar-EG" : "en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      };

      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 220);

      setScreenshots((prev) => [shot, ...prev].slice(0, 8));
      triggerDownload(dataUrl, filename);
      toast.success(t(language, "screenshotSaved"));
    },
    [isMovie, item.episodeNumber, item.title, language, numberLabel, triggerDownload]
  );

  const captureScreenshot = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);

    try {
      // 1. Direct HTML5 <video> frame capture when CORS permits
      if (isMp4 && !isDrive && videoRef.current && videoRef.current.readyState >= 2) {
        try {
          const vid = videoRef.current;
          const canvas = document.createElement("canvas");
          canvas.width = vid.videoWidth || 1280;
          canvas.height = vid.videoHeight || 720;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/png");
            saveScreenshotResult(dataUrl);
            return;
          }
        } catch {
          // Cross-origin video tainted canvas; fall through to display capture
        }
      }

      // 2. Browser Tab Capture cropped precisely to the video player viewport
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        toast.error(t(language, "screenshotBlocked"));
        return;
      }

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" },
        audio: false,
        preferCurrentTab: true,
      } as unknown as DisplayMediaStreamOptions);

      try {
        const hiddenVideo = document.createElement("video");
        hiddenVideo.srcObject = stream;
        hiddenVideo.muted = true;
        hiddenVideo.playsInline = true;

        await new Promise<void>((resolve) => {
          hiddenVideo.onloadedmetadata = () => resolve();
        });
        await hiddenVideo.play();
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );

        const rect = playerViewportRef.current?.getBoundingClientRect();
        const scaleX = hiddenVideo.videoWidth / Math.max(window.innerWidth, 1);
        const scaleY = hiddenVideo.videoHeight / Math.max(window.innerHeight, 1);

        const sx = rect ? Math.max(0, Math.round(rect.left * scaleX)) : 0;
        const sy = rect ? Math.max(0, Math.round(rect.top * scaleY)) : 0;
        const sw = rect
          ? Math.min(hiddenVideo.videoWidth - sx, Math.max(1, Math.round(rect.width * scaleX)))
          : hiddenVideo.videoWidth;
        const sh = rect
          ? Math.min(hiddenVideo.videoHeight - sy, Math.max(1, Math.round(rect.height * scaleY)))
          : hiddenVideo.videoHeight;

        const canvas = document.createElement("canvas");
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(hiddenVideo, sx, sy, sw, sh, 0, 0, sw, sh);
          const dataUrl = canvas.toDataURL("image/png");
          saveScreenshotResult(dataUrl);
        }
      } finally {
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      toast.error(t(language, "screenshotBlocked"));
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, isDrive, isMp4, language, saveScreenshotResult]);

  const handleCopyShot = async (shot: CapturedScreenshot) => {
    try {
      const res = await fetch(shot.dataUrl);
      const blob = await res.blob();
      if (navigator.clipboard && "write" in navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopiedId(shot.id);
        toast.success(t(language, "screenshotCopied"));
        window.setTimeout(() => setCopiedId((prev) => (prev === shot.id ? null : prev)), 1800);
      } else {
        triggerDownload(shot.dataUrl, shot.filename);
      }
    } catch {
      triggerDownload(shot.dataUrl, shot.filename);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const rtl = language === "ar";
      if (e.key === "Escape") {
        if (openMenu) setOpenMenu(null);
        else if (previewShot) setPreviewShot(null);
        else onClose();
      } else if (e.key === "ArrowLeft") {
        rtl ? hasNext && onNext?.() : hasPrev && onPrev?.();
      } else if (e.key === "ArrowRight") {
        rtl ? hasPrev && onPrev?.() : hasNext && onNext?.();
      } else if (e.key.toLowerCase() === "t") {
        setTheaterMode((prev) => !prev);
      } else if (e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        captureScreenshot();
      } else if (e.key === "[") {
        const idx = SPEED_OPTIONS.indexOf(playbackSpeed as (typeof SPEED_OPTIONS)[number]);
        if (idx > 0) handleSpeedChange(SPEED_OPTIONS[idx - 1]);
      } else if (e.key === "]") {
        const idx = SPEED_OPTIONS.indexOf(playbackSpeed as (typeof SPEED_OPTIONS)[number]);
        if (idx >= 0 && idx < SPEED_OPTIONS.length - 1) handleSpeedChange(SPEED_OPTIONS[idx + 1]);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    onClose,
    onNext,
    onPrev,
    hasNext,
    hasPrev,
    language,
    previewShot,
    openMenu,
    captureScreenshot,
    playbackSpeed,
    handleSpeedChange,
  ]);

  const downloadLinks =
    item.downloadLinks && item.downloadLinks.length > 0
      ? item.downloadLinks
      : isDrive
      ? [{ quality: "Google Drive", url: getDriveDownloadLink(activeUrl) }]
      : activeUrl && !isLocalMediaRef(activeUrl)
      ? [{ quality: t(language, "download"), url: activeUrl }]
      : [];

  // Build range chunks for the side episode list when playlist is large
  const rangeOptions = useMemo(() => {
    if (playlist.length <= 40) return [];
    const nums = playlist.map((ep) => ep.episodeNumber);
    const minEp = Math.min(...nums);
    const maxEp = Math.max(...nums);
    const ranges: Array<{ key: string; label: string; min: number; max: number }> = [];
    const startBucket = Math.floor(Math.max(1, minEp - 1) / RANGE_CHUNK) * RANGE_CHUNK + 1;
    for (let start = startBucket; start <= maxEp; start += RANGE_CHUNK) {
      const end = Math.min(maxEp, start + RANGE_CHUNK - 1);
      const countInRange = playlist.filter(
        (ep) => ep.episodeNumber >= start && ep.episodeNumber <= end
      ).length;
      if (countInRange > 0) {
        ranges.push({
          key: `${start}-${end}`,
          label: `${language === "ar" ? "الحلقات" : "Cases"} ${start} - ${end}`,
          min: start,
          max: end,
        });
      }
    }
    return ranges;
  }, [playlist, language]);

  const displayedPlaylist = useMemo(() => {
    let list = [...playlist];
    if (selectedRange !== "all" && rangeOptions.length > 0) {
      const found = rangeOptions.find((r) => r.key === selectedRange);
      if (found) {
        list = list.filter(
          (ep) => ep.episodeNumber >= found.min && ep.episodeNumber <= found.max
        );
      }
    }
    if (reverseList) {
      list.reverse();
    }
    return list;
  }, [playlist, selectedRange, rangeOptions, reverseList]);

  const hasSidebar = playlist.length > 1 && showPlaylist && !theaterMode;

  return (
    <div
      className={`fixed inset-x-0 bottom-0 bg-[#04060A]/95 backdrop-blur-md flex flex-col overflow-y-auto ${
        theaterMode
          ? "top-0 z-[115]"
          : phoneMode
          ? "top-[96px] z-[90] max-w-[430px] mx-auto border-x border-white/10 shadow-2xl"
          : "top-[105px] md:top-16 z-[90]"
      }`}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      {/* Top Cinema Control Bar */}
      <div
        className={`w-full border-b border-white/10 bg-[#080B12]/90 flex items-center justify-between gap-3 shrink-0 ${
          phoneMode ? "px-3 py-2.5" : "px-4 sm:px-8 py-3.5 gap-4"
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-slate-400 font-mono tabular-nums">
            <span className="text-red-500 font-semibold">{numberLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{collectionTitle}</span>
            {!phoneMode && item.type && (
              <>
                <span aria-hidden="true">·</span>
                <span>{translateEpisodeType(item.type, language)}</span>
              </>
            )}
            {!phoneMode && item.duration && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.duration}</span>
              </>
            )}
          </div>
          <h2
            className={`font-bold text-white truncate mt-0.5 ${
              phoneMode ? "text-sm" : "text-base sm:text-xl"
            }`}
          >
            {item.title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            data-sfx="chime"
            onClick={togglePhoneMode}
            aria-pressed={phoneMode}
            title={t(language, "phoneMode")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phoneMode
                ? "bg-red-600/20 border-red-500/50 text-red-400"
                : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-300 hover:text-white"
            }`}
          >
            <Smartphone className="w-4 h-4" />
            {!phoneMode && <span className="hidden lg:inline">{t(language, "phoneMode")}</span>}
          </button>

          <button
            type="button"
            data-sfx="shutter"
            onClick={captureScreenshot}
            disabled={isCapturing}
            className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-100 hover:text-white bg-white/5 hover:bg-red-600/20 border border-white/10 hover:border-red-500/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            title={`${t(language, "screenshot")} (S)`}
          >
            <Camera className="w-4 h-4 text-red-400" />
            {!phoneMode && (
              <span className="hidden sm:inline">
                {isCapturing ? t(language, "capturingScreenshot") : t(language, "screenshot")}
              </span>
            )}
          </button>

          {playlist.length > 1 && !theaterMode && !phoneMode && (
            <button
              type="button"
              onClick={() => setShowPlaylist((prev) => !prev)}
              className="hidden lg:inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showPlaylist ? (
                <PanelRightClose className="w-4 h-4 text-red-400" />
              ) : (
                <PanelRightOpen className="w-4 h-4 text-red-400" />
              )}
              <span>{t(language, "episodeListToggle")}</span>
            </button>
          )}

          {!phoneMode && (
            <button
              type="button"
              onClick={() => setTheaterMode((prev) => !prev)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theaterMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{theaterMode ? t(language, "standardMode") : t(language, "theaterMode")}</span>
            </button>
          )}

          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={t(language, "goHome")}
            >
              <Home className="w-4 h-4 text-red-400" />
              {!phoneMode && <span className="hidden sm:inline">{t(language, "goHome")}</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`inline-flex items-center gap-1.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phoneMode ? "px-2.5" : "px-4"
            }`}
            aria-label={t(language, "close")}
          >
            {!phoneMode && <span>{t(language, "close")}</span>}
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Watch Workspace (Player + Adjacent Episode Navigation List) */}
      <div
        className={`w-full mx-auto flex-1 ${
          phoneMode
            ? "px-3 py-3"
            : theaterMode
            ? "max-w-[1440px] px-4 sm:px-6 lg:px-8 py-5"
            : "max-w-[1480px] px-4 sm:px-6 lg:px-8 py-5"
        }`}
      >
        <div
          className={`grid gap-4 items-start ${
            phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-12 lg:gap-5"
          }`}
        >
          {/* Primary Video Player Column */}
          <div
            className={
              phoneMode
                ? "min-w-0"
                : hasSidebar
                ? "lg:col-span-8 xl:col-span-9 min-w-0"
                : "lg:col-span-12 min-w-0"
            }
          >
            {/* Attached Player Header Bar: Engine Switcher (Google Drive vs moktada) + Actions */}
            <div
              className={`bg-[#0B0F18] border border-white/10 border-b-0 rounded-t-xl flex justify-between gap-2.5 ${
                phoneMode
                  ? "flex-col items-stretch px-3 py-2.5"
                  : "flex-wrap items-center px-4 py-3 gap-3"
              }`}
            >
              <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <span className="text-[11px] text-slate-400 block leading-tight">
                    {t(language, "watchingNow")}
                  </span>
                  <div className="text-sm font-bold text-white truncate mt-0.5 flex items-center gap-2">
                    <span className="truncate">{collectionTitle}</span>
                    <span className="text-red-500 font-mono text-xs shrink-0">
                      {numberLabel}
                    </span>
                  </div>
                </div>

                {/* Viewer Engine Selector: Google Drive vs moktada */}
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07090E] border border-white/15 shrink-0"
                  role="group"
                  aria-label={t(language, "playerEngine")}
                >
                  <button
                    type="button"
                    data-sfx="chime"
                    onClick={() => handleSelectEngine("drive")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      playerEngine === "drive"
                        ? "bg-red-600 text-white shadow"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>{t(language, "playerDrive")}</span>
                  </button>
                  <button
                    type="button"
                    data-sfx="chime"
                    onClick={() => handleSelectEngine("moktada")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      playerEngine === "moktada"
                        ? "bg-red-600 text-white shadow"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{t(language, "playerMoktada")}</span>
                  </button>
                </div>
              </div>

              <div
                ref={controlsMenuRef}
                className={`flex items-center gap-1.5 shrink-0 flex-wrap ${
                  phoneMode ? "justify-between pt-1 border-t border-white/5" : "justify-end sm:gap-2"
                }`}
              >
                {/* Display Resolution Selector */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((prev) => (prev === "quality" ? null : "quality"))}
                    className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      openMenu === "quality"
                        ? "bg-red-600/20 border-red-500/50 text-white"
                        : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white"
                    }`}
                    title={t(language, "resolution")}
                  >
                    <Monitor className="w-4 h-4 text-red-400" />
                    <span className="font-mono text-[11px] tabular-nums">
                      {sources.length > 1 ? activeSource?.quality : preferredResolution}
                    </span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>

                  {openMenu === "quality" && (
                    <div className="absolute end-0 top-11 z-40 w-52 bg-[#0D121D] border border-white/15 rounded-xl shadow-2xl p-1.5 space-y-1">
                      <div className="px-2.5 py-1.5 text-[10px] font-semibold text-slate-400 border-b border-white/10">
                        {t(language, "resolution")}
                      </div>
                      {sources.length > 1
                        ? sources.map((src, idx) => (
                            <button
                              key={`${src.quality}-${idx}`}
                              type="button"
                              onClick={() => handleSelectResolution(src.quality, idx)}
                              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                                selectedSourceIndex === idx
                                  ? "bg-red-600 text-white font-semibold"
                                  : "text-slate-300 hover:text-white hover:bg-white/5"
                              }`}
                            >
                              <span>{src.quality}</span>
                              {selectedSourceIndex === idx && <Check className="w-3.5 h-3.5" />}
                            </button>
                          ))
                        : RESOLUTION_PRESETS.map((preset) => {
                            const active = preferredResolution === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => handleSelectResolution(preset)}
                                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                                  active
                                    ? "bg-red-600 text-white font-semibold"
                                    : "text-slate-300 hover:text-white hover:bg-white/5"
                                }`}
                              >
                                <span>{preset}</span>
                                {active && <Check className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                      {isDrive && sources.length <= 1 && (
                        <p className="px-2.5 pt-1.5 pb-1 text-[10px] leading-relaxed text-slate-400 border-t border-white/10">
                          {t(language, "drivePlayerControlHint")}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Playback Speed Selector */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((prev) => (prev === "speed" ? null : "speed"))}
                    className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      openMenu === "speed" || playbackSpeed !== 1
                        ? "bg-red-600/20 border-red-500/50 text-white"
                        : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white"
                    }`}
                    title={`${t(language, "playbackSpeed")} ([ / ])`}
                  >
                    <Gauge className="w-4 h-4 text-red-400" />
                    <span className="font-mono text-[11px] tabular-nums">{playbackSpeed}x</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>

                  {openMenu === "speed" && (
                    <div className="absolute end-0 top-11 z-40 w-48 bg-[#0D121D] border border-white/15 rounded-xl shadow-2xl p-1.5 space-y-1">
                      <div className="px-2.5 py-1.5 text-[10px] font-semibold text-slate-400 border-b border-white/10">
                        {t(language, "playbackSpeed")}
                      </div>
                      {SPEED_OPTIONS.map((spd) => {
                        const active = playbackSpeed === spd;
                        return (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => handleSpeedChange(spd)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                              active
                                ? "bg-red-600 text-white font-semibold"
                                : "text-slate-300 hover:text-white hover:bg-white/5"
                            }`}
                          >
                            <span>
                              {spd}x {spd === 1 ? `(${t(language, "normalSpeed")})` : ""}
                            </span>
                            {active && <Check className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                      {isDrive && (
                        <p className="px-2.5 pt-1.5 pb-1 text-[10px] leading-relaxed text-slate-400 border-t border-white/10">
                          {t(language, "drivePlayerControlHint")}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  data-sfx="success"
                  onClick={() => {
                    const added = toggleFavorite(item.id);
                    toast(t(language, added ? "addedFav" : "removedFav"));
                  }}
                  aria-pressed={isItemFavorite}
                  aria-label={t(language, "favorites")}
                  title={t(language, "favorites")}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    isItemFavorite
                      ? "bg-red-600/20 border-red-500/50 text-red-400"
                      : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isItemFavorite ? "fill-current" : ""}`} />
                  <span className="hidden xl:inline">{t(language, "favorites")}</span>
                </button>

                <button
                  type="button"
                  data-sfx="success"
                  onClick={handleCopyEpisodeLink}
                  aria-label={t(language, "copyLink")}
                  title={t(language, "copyLink")}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    linkCopiedState
                      ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-400"
                      : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white"
                  }`}
                >
                  {linkCopiedState ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Share2 className="w-4 h-4 text-red-400" />
                  )}
                  <span className="hidden xl:inline">{t(language, "copyLink")}</span>
                </button>

                <button
                  type="button"
                  data-sfx="success"
                  onClick={() => openQuickBookmarkForm()}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    showBookmarkForm || episodeBookmarks.length > 0
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25"
                      : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white"
                  }`}
                  title={t(language, "bookmarkScene")}
                >
                  <BookmarkPlus className="w-4 h-4 text-amber-400" />
                  <span className="hidden xl:inline">{t(language, "bookmarkScene")}</span>
                  {episodeBookmarks.length > 0 && (
                    <span className="text-[10px] font-mono tabular-nums text-amber-400">
                      ({episodeBookmarks.length})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-sfx="shutter"
                  onClick={captureScreenshot}
                  disabled={isCapturing}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/5 hover:bg-red-600/20 border border-white/10 hover:border-red-500/50 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  title={`${t(language, "screenshot")} (S)`}
                >
                  <Camera className="w-4 h-4 text-red-400" />
                  <span className="hidden xl:inline">{t(language, "screenshot")}</span>
                </button>

                {onOpenQuiz && (
                  <button
                    type="button"
                    data-sfx="deduction"
                    onClick={() => onOpenQuiz(item)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-red-600/15 hover:bg-red-600 border border-red-500/40 text-xs font-semibold text-red-200 hover:text-white transition-colors cursor-pointer"
                    title={t(language, "detectiveQuiz")}
                  >
                    <Brain className="w-4 h-4" />
                    <span className="hidden xl:inline">{t(language, "detectiveQuiz")}</span>
                  </button>
                )}

                {(onPrev || onNext) && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-sfx="tab"
                      disabled={!hasPrev}
                      onClick={onPrev}
                      aria-label={t(language, "prevItem")}
                      title={t(language, "prevItem")}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {language === "ar" ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronLeft className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-sfx="tab"
                      disabled={!hasNext}
                      onClick={onNext}
                      aria-label={t(language, "nextItem")}
                      title={t(language, "nextItem")}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {language === "ar" ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 16:9 Video Frame */}
            <div
              ref={playerViewportRef}
              className="relative w-full aspect-video bg-black border border-white/10 rounded-b-xl overflow-hidden shadow-2xl"
            >
              {isLoadingFrame && !usingMoktada && Boolean(embedSrc) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07090E] z-10 pointer-events-none">
                  <div className="w-10 h-10 border-2 border-red-600 border-t-transparent rounded-full animate-spin mb-3" />
                  <p className="text-xs text-slate-400 font-mono">{t(language, "loadingStream")}</p>
                </div>
              )}

              {shutterFlash && (
                <div className="absolute inset-0 bg-white/70 z-30 pointer-events-none transition-opacity duration-200" />
              )}

              {usingMoktada ? (
                <CustomVideoPlayer
                  episodeId={item.id}
                  src={moktadaSrc}
                  title={item.title}
                  poster={resolveImageKey(item.coverImage, imageLibrary)}
                  playbackSpeed={playbackSpeed}
                  onChangeSpeed={handleSpeedChange}
                  onVideoElementReady={(el) => {
                    videoRef.current = el;
                  }}
                  onCaptureScreenshot={captureScreenshot}
                  onFallbackToDrive={
                    embedSrc ? () => handleSelectEngine("drive") : undefined
                  }
                  onEnded={() => setShowPostEpisodeQuizBanner(true)}
                  bookmarks={episodeBookmarks}
                  seekToSeconds={seekTarget}
                  onBookmarkCurrentTime={(secs) => openQuickBookmarkForm(secs)}
                  isDriveStream={moktadaUsesDriveProxy}
                  phoneMode={phoneMode}
                  language={language}
                />
              ) : embedSrc ? (
                <iframe
                  key={embedSrc}
                  src={embedSrc}
                  title={item.title}
                  onLoad={() => setIsLoadingFrame(false)}
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0 bg-black"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#07090E] p-5 text-center">
                  <HardDrive className="w-9 h-9 text-slate-500" />
                  <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
                    {t(language, "noDriveSourceMsg")}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectEngine("moktada")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{t(language, "switchToMoktada")}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Post-Episode Detective Quiz Prompt Banner */}
            {showPostEpisodeQuizBanner && onOpenQuiz && (
              <div className="mt-4 p-4 rounded-xl bg-gradient-to-r from-red-950/60 via-[#120B12] to-[#0B0F18] border border-red-500/45 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-red-600/25 border border-red-500/40 text-red-400 flex items-center justify-center shrink-0">
                    <Brain className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                    {t(language, "quizPostEpisodePrompt")}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    data-sfx="deduction"
                    onClick={() => {
                      setShowPostEpisodeQuizBanner(false);
                      onOpenQuiz(item);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Brain className="w-3.5 h-3.5" />
                    <span>{t(language, "quizStartChallenge")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPostEpisodeQuizBanner(false)}
                    aria-label={t(language, "close")}
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Dual Episode Rating Bar: All Users Aggregate + Personal Star Rating */}
            {(() => {
              const avgScore = ratingSummary?.average ?? 0;
              const voteCount = ratingSummary?.count ?? 0;
              const myRating = ratingSummary?.myRating ?? null;
              const displayedStars = hoverRating ?? myRating ?? 0;

              return (
                <div
                  className={`mt-4 bg-[#0B0F18] border border-white/10 rounded-xl px-4 py-3 flex gap-3 ${
                    phoneMode ? "flex-col items-stretch" : "flex-col sm:flex-row sm:items-center sm:justify-between"
                  }`}
                >
                  {/* Community / All Users Rating */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block leading-tight">
                        {t(language, "allUsersRating")}
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1 text-sm font-bold text-white font-mono tabular-nums">
                          <Star
                            className={`w-4 h-4 ${
                              voteCount > 0 ? "text-amber-400 fill-current" : "text-slate-600"
                            }`}
                          />
                          <span>{voteCount > 0 ? avgScore.toFixed(1) : "—"}</span>
                          <span className="text-slate-500 text-xs">/ 5</span>
                        </span>
                        <span className="text-xs font-mono text-slate-400 tabular-nums">
                          {voteCount > 0
                            ? `(${voteCount} ${t(language, "ratingVotes")})`
                            : `· ${t(language, "noRatingsYet")}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Personal Rating (1-5 Stars, click active star to clear) */}
                  {onRate && (
                    <div
                      className={`flex items-center gap-3 ${
                        phoneMode
                          ? "justify-between pt-2.5 border-t border-white/10"
                          : "sm:justify-end"
                      }`}
                    >
                      <div className="text-start sm:text-end">
                        <span className="text-[11px] text-slate-400 block leading-tight">
                          {t(language, "yourRating")}
                        </span>
                        <span className="text-xs font-mono text-amber-300 font-semibold tabular-nums">
                          {myRating ? `${myRating} / 5` : t(language, "rateEpisodePrompt")}
                        </span>
                      </div>

                      <div
                        className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07090E] border border-white/10"
                        onMouseLeave={() => setHoverRating(null)}
                      >
                        {[1, 2, 3, 4, 5].map((starVal) => {
                          const isFilled = starVal <= displayedStars;
                          const isCurrent = myRating === starVal;
                          return (
                            <button
                              key={starVal}
                              type="button"
                              data-sfx="success"
                              onMouseEnter={() => setHoverRating(starVal)}
                              onClick={() => {
                                const nextVal = isCurrent ? 0 : starVal;
                                void onRate(item.id, nextVal);
                                toast.success(
                                  nextVal === 0 ? t(language, "ratingCleared") : t(language, "ratingSaved")
                                );
                              }}
                              aria-label={`${t(language, "yourRating")}: ${starVal} / 5`}
                              aria-pressed={isCurrent}
                              className={`p-1.5 rounded-md transition-transform active:scale-90 cursor-pointer ${
                                isFilled
                                  ? "text-amber-400 hover:bg-amber-500/15"
                                  : "text-slate-600 hover:text-amber-300 hover:bg-white/5"
                              }`}
                            >
                              <Star className={`w-4 h-4 ${isFilled ? "fill-current" : ""}`} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Stream Sources, Speed Bar, Drive Actions, and Prev/Next Navigation */}
            <div className="mt-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-white/10 pb-5">
              {/* Source / Quality & Speed Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-red-500" />
                  <span>{t(language, "resolution")}:</span>
                </span>

                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0D111A] border border-white/10 rounded-lg">
                  {sources.length > 1
                    ? sources.map((src, idx) => (
                        <button
                          key={`${src.quality}-${idx}`}
                          type="button"
                          onClick={() => handleSelectResolution(src.quality, idx)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedSourceIndex === idx
                              ? "bg-red-600 text-white"
                              : "text-slate-300 hover:text-white hover:bg-white/5"
                          }`}
                        >
                          {src.quality}
                        </button>
                      ))
                    : RESOLUTION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleSelectResolution(preset)}
                          className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            preferredResolution === preset
                              ? "bg-red-600 text-white"
                              : "text-slate-300 hover:text-white hover:bg-white/5"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0D111A] border border-white/10 rounded-lg">
                  <span className="px-2 text-[11px] text-slate-400 inline-flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5 text-red-500" />
                    <span className="hidden sm:inline">{t(language, "playbackSpeed")}:</span>
                  </span>
                  {([0.75, 1, 1.25, 1.5, 2] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleSpeedChange(spd)}
                      className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                        playbackSpeed === spd
                          ? "bg-red-600 text-white font-semibold"
                          : "text-slate-300 hover:text-white hover:bg-white/5"
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                {isDrive && (
                  <a
                    href={getDriveViewLink(activeUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#0D111A] border border-white/10 hover:border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t(language, "openInDrive")}</span>
                  </a>
                )}
              </div>

              {/* Download, Share & Episode Switching */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyEpisodeLink}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    linkCopiedState
                      ? "text-emerald-400 bg-emerald-600/15 border-emerald-500/40"
                      : "text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/10 border-white/10"
                  }`}
                >
                  {linkCopiedState ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5 text-red-400" />
                  )}
                  <span>{t(language, "copyLink")}</span>
                </button>

                {downloadLinks.map((dl, idx) => (
                  <a
                    key={`${dl.quality}-${idx}`}
                    href={dl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0D111A] hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {t(language, "download")}{" "}
                      {dl.quality !== t(language, "download") ? `· ${dl.quality}` : ""}
                    </span>
                  </a>
                ))}

                {(onPrev || onNext) && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!hasPrev}
                      onClick={onPrev}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0D111A] border border-white/10 hover:border-white/25 rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {language === "ar" ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronLeft className="w-4 h-4" />
                      )}
                      <span>{t(language, "prevItem")}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!hasNext}
                      onClick={onNext}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0D111A] border border-white/10 hover:border-white/25 rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{t(language, "nextItem")}</span>
                      {language === "ar" ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Deduction Scene Timestamp Bookmarks Panel */}
            <div className="mt-5 bg-[#0B0F18] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Bookmark className="w-4 h-4 text-amber-400" />
                  <span>{t(language, "sceneBookmarks")}</span>
                  <span className="text-amber-400 font-mono tabular-nums">
                    ({episodeBookmarks.length})
                  </span>
                </div>

                <button
                  type="button"
                  data-sfx="chime"
                  onClick={() =>
                    showBookmarkForm ? setShowBookmarkForm(false) : openQuickBookmarkForm()
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{t(language, "bookmarkScene")}</span>
                </button>
              </div>

              {showBookmarkForm && (
                <form
                  onSubmit={handleSaveBookmark}
                  className="p-3 rounded-xl bg-[#07090E] border border-amber-500/30 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex items-center gap-1.5 sm:w-44 shrink-0">
                      <div className="relative flex-1">
                        <Clock className="w-3.5 h-3.5 text-amber-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          dir="ltr"
                          value={bookmarkTimeInput}
                          onChange={(e) => setBookmarkTimeInput(e.target.value)}
                          placeholder="14:25"
                          className="w-full bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg ps-8 pe-2.5 py-2 text-xs font-mono text-white outline-none"
                        />
                      </div>
                      {usingMoktada && (
                        <button
                          type="button"
                          onClick={() =>
                            setBookmarkTimeInput(
                              formatTimestamp(videoRef.current?.currentTime ?? 0)
                            )
                          }
                          title={t(language, "currentVideoTime")}
                          className="px-2 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-mono text-amber-300 whitespace-nowrap cursor-pointer"
                        >
                          {t(language, "currentVideoTime")}
                        </button>
                      )}
                    </div>

                    <input
                      ref={bookmarkLabelRef}
                      type="text"
                      value={bookmarkLabelInput}
                      onChange={(e) => setBookmarkLabelInput(e.target.value)}
                      placeholder={t(language, "bookmarkLabelPlaceholder")}
                      className="flex-1 bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
                    />

                    <button
                      type="submit"
                      data-sfx="success"
                      className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {t(language, "addBookmark")}
                    </button>
                  </div>

                  {/* Quick Deduction Scene Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(language === "ar"
                      ? ["بداية الاستنتاج", "كشف المجرم", "مشهد الإبرة المخدرة", "تلميح كونان"]
                      : ["Deduction Reveal", "Culprit Twist", "Tranquilizer Shot", "Conan Clue"]
                    ).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBookmarkLabelInput(preset)}
                        className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-amber-500/20 border border-white/10 hover:border-amber-500/40 text-[11px] text-slate-300 hover:text-amber-200 transition-colors cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </form>
              )}

              {episodeBookmarks.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  {t(language, "noBookmarksYet")}
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {episodeBookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="inline-flex items-center bg-[#07090E] border border-white/10 hover:border-amber-500/50 rounded-lg overflow-hidden transition-colors group"
                      >
                        <button
                          type="button"
                          data-sfx="chime"
                          onClick={() => handleJumpToBookmark(bm)}
                          title={`${t(language, "jumpToScene")}: ${formatTimestamp(bm.seconds)}`}
                          className="inline-flex items-center gap-2 px-3 py-2 text-xs text-slate-200 hover:text-white cursor-pointer"
                        >
                          <Play className="w-3 h-3 text-amber-400 fill-current shrink-0" />
                          <span className="font-mono font-bold text-amber-400 tabular-nums">
                            {formatTimestamp(bm.seconds)}
                          </span>
                          <span className="max-w-[180px] sm:max-w-[240px] truncate">
                            {bm.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            removeBookmark(bm.id);
                            toast(t(language, "bookmarkRemoved"));
                          }}
                          aria-label={t(language, "bookmarkRemoved")}
                          className="px-2 py-2 border-s border-white/10 text-slate-500 hover:text-red-400 hover:bg-red-600/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  {!usingMoktada && (
                    <p className="text-[11px] text-slate-500">
                      {t(language, "driveTimestampHint")}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Captured Screenshots Gallery Tray */}
            {screenshots.length > 0 && (
              <div className="mt-5 bg-[#0B0F18] border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Camera className="w-4 h-4 text-red-500" />
                    <span>{t(language, "screenshotGallery")}</span>
                    <span className="text-slate-400 font-mono">({screenshots.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreenshots([])}
                    className="text-xs text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                  >
                    {t(language, "clearImageKey")}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {screenshots.map((shot) => (
                    <div
                      key={shot.id}
                      className="group bg-[#07090E] border border-white/10 rounded-lg overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewShot(shot)}
                        className="w-full aspect-video block overflow-hidden bg-black cursor-pointer"
                      >
                        <img
                          src={shot.dataUrl}
                          alt={shot.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </button>
                      <div className="p-2 flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-mono text-slate-400 truncate">
                          {shot.capturedAt}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyShot(shot)}
                            className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
                            title={t(language, "copyImage")}
                          >
                            {copiedId === shot.id ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerDownload(shot.dataUrl, shot.filename)}
                            className="p-1.5 rounded bg-white/5 hover:bg-red-600/30 text-slate-300 hover:text-white cursor-pointer"
                            title={t(language, "download")}
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setScreenshots((prev) => prev.filter((s) => s.id !== shot.id))
                            }
                            className="p-1.5 rounded bg-white/5 hover:bg-red-600/30 text-slate-400 hover:text-red-400 cursor-pointer"
                            aria-label="Remove screenshot"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Episode Synopsis & Metadata */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
              <div className="md:col-span-2">
                {item.description && (
                  <p className="text-slate-300 leading-relaxed">{item.description}</p>
                )}
              </div>
              <div className="space-y-2 text-xs text-slate-400">
                {item.arc && (
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <span>{language === "ar" ? "الأرك / القسم" : "Arc"}</span>
                    <span className="text-slate-200 font-medium">{item.arc}</span>
                  </div>
                )}
                {item.releaseDate && (
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <span>{t(language, "releaseDate")}</span>
                    <span className="text-slate-200 font-mono tabular-nums">{item.releaseDate}</span>
                  </div>
                )}
                {item.staff && (
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <span>{t(language, "staff")}</span>
                    <span className="text-slate-200">{item.staff}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span>{language === "ar" ? "المصدر" : "Stream Engine"}</span>
                  <span className="text-red-400 font-medium inline-flex items-center gap-1">
                    <Play className="w-3 h-3 fill-current" />
                    {usingMoktada
                      ? t(language, "playerMoktada")
                      : t(language, "playerDrive")}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Adjacent Episode Navigation Panel (Sidebar next to Player or Stacked in Phone Mode) */}
          {hasSidebar && (
            <aside
              className={`bg-[#0B0F18] border border-white/10 rounded-xl overflow-hidden flex flex-col ${
                phoneMode ? "h-[360px]" : "lg:col-span-4 xl:col-span-3 h-[460px] lg:h-[640px]"
              }`}
            >
              {/* Panel Top Header */}
              <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 bg-[#0D121D]">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">
                    {isMovie ? t(language, "movies") : t(language, "episodes")}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {playlist.length} {isMovie ? t(language, "movieLabel") : t(language, "ep")}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {rangeOptions.length > 0 && (
                    <div className="relative">
                      <select
                        value={selectedRange}
                        onChange={(e) => setSelectedRange(e.target.value)}
                        aria-label="Episode range"
                        className="appearance-none bg-[#151C2B] hover:bg-[#1B2437] border border-white/10 rounded-lg text-[11px] text-slate-200 ps-2.5 pe-6 py-1.5 outline-none cursor-pointer"
                      >
                        <option value="all">{t(language, "allRanges")}</option>
                        {rangeOptions.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3 h-3 text-slate-400 absolute end-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setReverseList((prev) => !prev)}
                    className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                      reverseList
                        ? "bg-red-600/20 border-red-500/50 text-red-400"
                        : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-300"
                    }`}
                    title={t(language, "sortNewest")}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setCompactList((prev) => !prev)}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition-colors cursor-pointer"
                    title="Toggle compact view"
                  >
                    {compactList ? (
                      <LayoutList className="w-3.5 h-3.5" />
                    ) : (
                      <List className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Scrollable Episodes List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {displayedPlaylist.map((ep) => {
                  const isActive = ep.id === item.id;
                  const epNumText = isMovie
                    ? `${t(language, "movieLabel")} ${ep.episodeNumber}`
                    : `${t(language, "ep")} ${ep.episodeNumber}`;
                  const thumbUrl = resolveImageKey(ep.coverImage, imageLibrary);

                  return (
                    <button
                      key={ep.id}
                      ref={isActive ? activeListItemRef : null}
                      type="button"
                      data-sfx="tab"
                      onClick={() => onSelectItem?.(ep)}
                      className={`w-full text-start rounded-xl border transition-all flex items-center gap-3 p-2 cursor-pointer group ${
                        isActive
                          ? "bg-white/[0.08] border-red-500/60 shadow-lg"
                          : "bg-transparent hover:bg-white/[0.04] border-white/5 hover:border-white/15"
                      }`}
                    >
                      {!compactList && (
                        <div className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#07090E] border border-white/10 shrink-0">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={ep.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className={`w-full h-full object-cover transition-opacity ${
                                isActive ? "opacity-50" : "opacity-85 group-hover:opacity-100"
                              }`}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[11px] font-mono text-slate-500">
                              #{ep.episodeNumber}
                            </div>
                          )}
                          {isActive && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                              <Play className="w-4 h-4 text-white fill-current" />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-bold tabular-nums inline-flex items-center gap-1.5 ${
                              isActive ? "text-red-400" : "text-slate-200 group-hover:text-white"
                            }`}
                          >
                            <span>{epNumText}</span>
                            {favorites.includes(ep.id) && (
                              <Heart className="w-3 h-3 text-red-500 fill-current shrink-0" />
                            )}
                          </span>
                          {ep.duration && (
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {ep.duration}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{ep.title}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Fullscreen Screenshot Lightbox */}
      {previewShot && (
        <div
          className="fixed inset-0 z-[130] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          onClick={() => setPreviewShot(null)}
        >
          <div
            className="max-w-4xl w-full bg-[#0B0F18] border border-white/15 rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-white truncate">{previewShot.label}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyShot(previewShot)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t(language, "copyImage")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload(previewShot.dataUrl, previewShot.filename)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t(language, "download")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewShot(null)}
                  className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  aria-label={t(language, "close")}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img src={previewShot.dataUrl} alt={previewShot.label} className="w-full h-auto block" />
          </div>
        </div>
      )}
    </div>
  );
}
