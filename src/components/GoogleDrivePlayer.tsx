import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { User } from "firebase/auth";
import { Episode, EpisodeRatingSummary, ImageLibraryItem } from "../types";
import {
  detectStandardQualityTier,
  extractDriveFileId,
  getDriveDirectStreamLink,
  getDriveDownloadLink,
  getDrivePreviewLink,
  getDriveViewLink,
  getMegaEmbedLink,
  getMegaViewLink,
  getQualitySortRank,
  isDirectVideoUrl,
  isGoogleDriveFolderUrl,
  isGoogleDriveUrl,
  isMegaUrl,
  normalizeDriveUrl,
  resolveImageKey,
  buildEpisodeShareUrl,
  copyTextToClipboard,
} from "../utils";
import { useAppContext } from "../AppContext";
import { t, translateEpisodeType } from "../lib/i18n";
import {
  formatTimestamp,
  parseDurationMinutes,
  parseTimestampInput,
  TimestampBookmark,
  useLibrary,
} from "../lib/useLibrary";
import { getEpisodeWatchState } from "../lib/watchProgress";
import { getVerifiedCloudUid, updateUserPreferencesInCloud } from "../lib/firestoreVault";
import PersonalWatchNotesPanel from "./PersonalWatchNotesPanel";
import PlayerCommentsPanel from "./PlayerCommentsPanel";
import MoqtadaPlayerPanel from "./MoqtadaPlayerPanel";
import { listServerMoqtadaItems, MoqtadaVideoItem } from "../lib/moqtadaStorage";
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
  CheckCircle2,
  Cloud,
  RefreshCw,
  Info,
  SlidersHorizontal,
  FileText,
  RotateCcw,
  RotateCw,
  Film,
  SkipForward,
  FastForward,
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
  memberUser?: User | null;
  isMemberSigningIn?: boolean;
  onSignInGoogle?: () => Promise<boolean | void> | void;
  canModerate?: boolean;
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

const AUTO_NEXT_STORAGE_KEY = "conan_auto_next";
const readStoredAutoNext = (): boolean => {
  try {
    return localStorage.getItem(AUTO_NEXT_STORAGE_KEY) !== "false";
  } catch {
    return true;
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
  memberUser = null,
  isMemberSigningIn = false,
  onSignInGoogle,
  canModerate = false,
}: GoogleDrivePlayerProps) {
  const { language, phoneMode, togglePhoneMode } = useAppContext();
  const prefersReduced = useReducedMotion();
  const {
    favorites,
    watched,
    bookmarks,
    progressMap,
    toggleFavorite,
    toggleWatched,
    updatePlaybackProgress,
    addBookmark,
    removeBookmark,
  } = useLibrary();
  const isItemFavorite = favorites.includes(item.id);
  const watchedSet = useMemo(() => new Set(watched), [watched]);
  const itemWatchState = useMemo(
    () => getEpisodeWatchState(item, watchedSet, progressMap),
    [item, watchedSet, progressMap]
  );
  const episodeBookmarks = useMemo(
    () => bookmarks.filter((b) => b.episodeId === item.id),
    [bookmarks, item.id]
  );

  const isMovie = item.type === "movie" || item.showId === "conan-movies";

  const [manualDriveOverride, setManualDriveOverride] = useState<string>("");
  const [quickLinkDraft, setQuickLinkDraft] = useState<string>("");
  const [showQuickPaste, setShowQuickPaste] = useState(false);
  const [showDriveHelp, setShowDriveHelp] = useState(false);
  const [drivePlayMode, setDrivePlayMode] = useState<"preview" | "minimal" | "direct">("preview");
  const [portraitTallFrame, setPortraitTallFrame] = useState(true);
  const [directVideoError, setDirectVideoError] = useState(false);

  useEffect(() => {
    setManualDriveOverride("");
    setQuickLinkDraft("");
    setShowQuickPaste(false);
    setShowDriveHelp(false);
    setDirectVideoError(false);
    setDrivePlayMode("preview");
  }, [item.id]);

  const { driveSources, megaSources, directSources, hasFolderLink } = useMemo(() => {
    const rawList =
      item.watchLinks && item.watchLinks.length > 0
        ? item.watchLinks.map((s) => ({ ...s }))
        : item.link
        ? [
            {
              quality: isGoogleDriveUrl(item.link)
                ? "Google Drive"
                : isMegaUrl(item.link)
                ? "MEGA"
                : "Stream",
              url: item.link,
            },
          ]
        : [];

    if (item.link && !rawList.some((s) => s.url === item.link)) {
      rawList.unshift({
        quality: isGoogleDriveUrl(item.link)
          ? "Google Drive"
          : isMegaUrl(item.link)
          ? "MEGA"
          : "Stream",
        url: item.link,
      });
    }

    const dedup = new Set<string>();
    const drives: Array<{ quality: string; url: string }> = [];
    const megas: Array<{ quality: string; url: string }> = [];
    const directs: Array<{ quality: string; url: string }> = [];
    let foundFolder = false;

    const cleanOverride = manualDriveOverride.trim();
    if (cleanOverride && isGoogleDriveUrl(cleanOverride)) {
      const normalized = normalizeDriveUrl(cleanOverride);
      dedup.add(normalized);
      drives.push({ quality: "Google Drive (Custom)", url: normalized });
    } else if (cleanOverride && isDirectVideoUrl(cleanOverride)) {
      dedup.add(cleanOverride);
      directs.push({ quality: "Direct Video", url: cleanOverride });
    }

    for (const s of rawList) {
      const url = (s?.url || "").trim();
      if (!url) continue;
      if (isGoogleDriveFolderUrl(url)) {
        foundFolder = true;
        continue;
      }
      if (isGoogleDriveUrl(url)) {
        const normalized = normalizeDriveUrl(url);
        if (dedup.has(normalized)) continue;
        dedup.add(normalized);
        drives.push({ quality: s.quality || "Google Drive", url: normalized });
      } else if (isMegaUrl(url)) {
        if (dedup.has(url)) continue;
        dedup.add(url);
        megas.push({ quality: s.quality || "MEGA", url });
      } else if (isDirectVideoUrl(url)) {
        if (dedup.has(url)) continue;
        dedup.add(url);
        directs.push({ quality: s.quality || "Direct MP4", url });
      }
    }

    drives.sort((a, b) => getQualitySortRank(a.quality) - getQualitySortRank(b.quality));
    directs.sort((a, b) => getQualitySortRank(a.quality) - getQualitySortRank(b.quality));
    megas.sort((a, b) => getQualitySortRank(a.quality) - getQualitySortRank(b.quality));

    return {
      driveSources: drives,
      megaSources: megas,
      directSources: directs,
      hasFolderLink: foundFolder,
    };
  }, [item.watchLinks, item.link, manualDriveOverride]);

  const allQualitySources = useMemo(() => {
    const combined: Array<{
      quality: string;
      url: string;
      engine: "drive" | "mega";
      engineLabel: "Drive" | "MP4" | "MEGA";
    }> = [
      ...driveSources.map((s) => ({
        ...s,
        engine: "drive" as const,
        engineLabel: "Drive" as const,
      })),
      ...directSources.map((s) => ({
        ...s,
        engine: "drive" as const,
        engineLabel: "MP4" as const,
      })),
      ...megaSources.map((s) => ({
        ...s,
        engine: "mega" as const,
        engineLabel: "MEGA" as const,
      })),
    ];
    combined.sort((a, b) => getQualitySortRank(a.quality) - getQualitySortRank(b.quality));
    return combined;
  }, [driveSources, directSources, megaSources]);

  const hasMixedQualityEngines = useMemo(
    () => new Set(allQualitySources.map((s) => s.engineLabel)).size > 1,
    [allQualitySources]
  );

  const hasDrive = driveSources.length > 0 || directSources.length > 0;
  const hasMega = megaSources.length > 0;
  const hasAnySource = hasDrive || hasMega;

  const [moqtadaServerItems, setMoqtadaServerItems] = useState<MoqtadaVideoItem[]>([]);
  useEffect(() => {
    let active = true;
    const sync = () => {
      void listServerMoqtadaItems().then((rows) => {
        if (active) setMoqtadaServerItems(rows);
      });
    };
    sync();
    window.addEventListener("moqtada-library-updated", sync);
    return () => {
      active = false;
      window.removeEventListener("moqtada-library-updated", sync);
    };
  }, [item.id]);

  const hasMoqtadaMatch = useMemo(
    () => moqtadaServerItems.some((m) => m.episodeId && m.episodeId === item.id),
    [moqtadaServerItems, item.id]
  );

  const [playerEngine, setPlayerEngine] = useState<"drive" | "mega" | "moqtada">(() => {
    try {
      const saved = localStorage.getItem("conan_player_engine");
      if (saved === "moqtada") return "moqtada";
      if (saved === "mega" && hasMega) return "mega";
      if (saved === "drive" && hasDrive) return "drive";
    } catch {
      /* ignore storage errors */
    }
    return hasDrive ? "drive" : hasMega ? "mega" : "moqtada";
  });

  // Automatically switch followers to moqtada whenever an episode has a moderator-uploaded
  // Moqtada video and no Drive/MEGA source (even if browser previously preferred Drive).
  useEffect(() => {
    if (hasMoqtadaMatch && !hasAnySource && playerEngine !== "moqtada") {
      setPlayerEngine("moqtada");
      setIsLoadingFrame(false);
    }
  }, [hasMoqtadaMatch, hasAnySource, playerEngine]);

  const engineSources = useMemo(
    () => (playerEngine === "mega" ? megaSources : [...driveSources, ...directSources]),
    [playerEngine, megaSources, driveSources, directSources]
  );
  const sources = useMemo(
    () => (engineSources.length > 0 ? engineSources : [...driveSources, ...directSources, ...megaSources]),
    [engineSources, driveSources, directSources, megaSources]
  );

  const [selectedSourceIndex, setSelectedSourceIndex] = useState(0);
  const activeSource = sources[selectedSourceIndex] || sources[0];
  const activeUrl = activeSource?.url || "";

  const isActiveMega = playerEngine === "mega" && isMegaUrl(activeUrl);
  const isDirectSource = isDirectVideoUrl(activeUrl);
  const isDrive = Boolean(extractDriveFileId(activeUrl)) && !isActiveMega;
  const useNativeVideo = isDirectSource || (isDrive && drivePlayMode === "direct");
  const nativeVideoSrc = isDirectSource
    ? activeUrl
    : isDrive
    ? getDriveDirectStreamLink(activeUrl)
    : "";
  const embedSrc = isActiveMega
    ? getMegaEmbedLink(activeUrl)
    : isDrive && drivePlayMode !== "direct"
    ? getDrivePreviewLink(activeUrl, { minimal: drivePlayMode === "minimal" })
    : isDirectSource
    ? activeUrl
    : "";

  const [isLoadingFrame, setIsLoadingFrame] = useState(true);
  const [frameNonce, setFrameNonce] = useState(0);
  const [theaterMode, setTheaterMode] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isExpandedFallback, setIsExpandedFallback] = useState(false);
  const isFullscreenActive = isNativeFullscreen || isExpandedFallback;
  const [showPlaylist, setShowPlaylist] = useState(true);
  const [compactList, setCompactList] = useState(false);
  const [reverseList, setReverseList] = useState(false);
  const [selectedRange, setSelectedRange] = useState<string>("all");
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(readStoredSpeed);
  const [preferredResolution, setPreferredResolution] = useState<string>(readStoredResolution);
  const [openMenu, setOpenMenu] = useState<"quality" | "speed" | null>(null);

  // Deduction scene timestamp bookmarks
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
  const [phoneTab, setPhoneTab] = useState<"playlist" | "info" | "notes" | "settings">(
    playlist.length > 1 ? "playlist" : "info"
  );

  const playerViewportRef = useRef<HTMLDivElement>(null);
  const activeListItemRef = useRef<HTMLButtonElement>(null);
  const controlsMenuRef = useRef<HTMLDivElement>(null);

  const handleSelectEngine = useCallback((engine: "drive" | "mega" | "moqtada") => {
    setPlayerEngine(engine);
    setSelectedSourceIndex(0);
    setIsLoadingFrame(engine !== "moqtada");
    try {
      localStorage.setItem("conan_player_engine", engine);
    } catch {
      /* ignore storage errors */
    }
    if (engine === "drive" || engine === "mega") {
      const uid = getVerifiedCloudUid();
      if (uid) {
        void updateUserPreferencesInCloud(uid, { preferredPlayer: engine }).catch(() => {
          /* non-blocking preference sync */
        });
      }
    }
  }, []);

  const expectedDurationSeconds = useMemo(
    () => parseDurationMinutes(item.duration, isMovie) * 60,
    [item.duration, isMovie]
  );
  const completedNoticeShownRef = useRef<string | null>(null);
  const initialSeconds = itemWatchState.currentSeconds || 0;
  const [trackedSeconds, setTrackedSeconds] = useState<number>(initialSeconds);
  const trackedSecondsRef = useRef<number>(initialSeconds);
  const [appliedSeekSeconds, setAppliedSeekSeconds] = useState<number | null>(null);
  const [seekFeedback, setSeekFeedback] = useState<{ delta: number; targetSeconds: number } | null>(
    null
  );
  const [autoNextEnabled, setAutoNextEnabled] = useState<boolean>(readStoredAutoNext);
  const [upNextCountdown, setUpNextCountdown] = useState<number | null>(null);
  const [resumePromptSeconds, setResumePromptSeconds] = useState<number | null>(() =>
    initialSeconds >= 10 && !itemWatchState.completed ? Math.round(initialSeconds) : null
  );
  const [moqtadaSeekRequest, setMoqtadaSeekRequest] = useState<{
    seconds: number;
    nonce: number;
  } | null>(null);
  const nativeVideoRef = useRef<HTMLVideoElement | null>(null);
  const seekDebounceRef = useRef<number | null>(null);
  const seekFeedbackTimerRef = useRef<number | null>(null);
  const moqtadaLastSyncRef = useRef(0);

  const nextPlaylistItem = useMemo(() => {
    if (!hasNext || playlist.length === 0) return null;
    const idx = playlist.findIndex((p) => p.id === item.id);
    if (idx >= 0 && idx + 1 < playlist.length) return playlist[idx + 1];
    return null;
  }, [hasNext, playlist, item.id]);

  const toggleAutoNext = useCallback(() => {
    setAutoNextEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_NEXT_STORAGE_KEY, String(next));
      } catch {
        /* ignore storage errors */
      }
      toast.success(
        next
          ? language === "ar"
            ? "تم تفعيل التشغيل التلقائي للحلقة التالية"
            : "Auto-Play Next Episode enabled"
          : language === "ar"
          ? "تم إيقاف التشغيل التلقائي للحلقة التالية"
          : "Auto-Play Next Episode paused"
      );
      return next;
    });
  }, [language]);

  const handleVideoEnded = useCallback(() => {
    if (autoNextEnabled && hasNext && onNext) {
      setUpNextCountdown(5);
    }
  }, [autoNextEnabled, hasNext, onNext]);

  useEffect(() => {
    if (upNextCountdown === null) return;
    if (upNextCountdown <= 0) {
      setUpNextCountdown(null);
      onNext?.();
      return;
    }
    const timer = window.setTimeout(() => {
      setUpNextCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [upNextCountdown, onNext]);

  const handleMoqtadaProgress = useCallback(
    (currentSecs: number, durationSecs: number) => {
      if (!Number.isFinite(durationSecs) || durationSecs <= 0) return;
      trackedSecondsRef.current = currentSecs;
      setTrackedSeconds(currentSecs);
      const now = Date.now();
      const nearEnd = currentSecs / durationSecs >= 0.9;
      if (nearEnd || now - moqtadaLastSyncRef.current >= 10000) {
        moqtadaLastSyncRef.current = now;
        const result = updatePlaybackProgress(item.id, currentSecs, durationSecs, "manual");
        if (result.justCompleted && completedNoticeShownRef.current !== item.id) {
          completedNoticeShownRef.current = item.id;
          toast.success(t(language, "autoCompletedToast"));
          setShowPostEpisodeQuizBanner(true);
        }
      }
    },
    [item.id, language, updatePlaybackProgress]
  );

  const handleApplyQuickDriveLink = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const raw = quickLinkDraft.trim();
      if (!raw) return;
      if (isGoogleDriveFolderUrl(raw)) {
        toast.error(
          language === "ar"
            ? "هذا رابط مجلد Google Drive وليس فيديو! افتح الحلقة داخل Drive وانسخ رابط الملف."
            : "This is a Google Drive folder link, not a video file link."
        );
        return;
      }
      if (!isGoogleDriveUrl(raw) && !isDirectVideoUrl(raw)) {
        toast.error(
          language === "ar"
            ? "أدخل رابط Google Drive صحيح (أو File ID) أو رابط فيديو مباشر (.mp4)."
            : "Enter a valid Google Drive link, File ID, or direct .mp4 URL."
        );
        return;
      }
      setManualDriveOverride(raw);
      setPlayerEngine("drive");
      setSelectedSourceIndex(0);
      setDirectVideoError(false);
      setDrivePlayMode(isDirectVideoUrl(raw) ? "direct" : "preview");
      setIsLoadingFrame(true);
      setFrameNonce((n) => n + 1);
      setShowQuickPaste(false);
      setShowDriveHelp(false);
      toast.success(
        language === "ar"
          ? "تم تحميل الرابط في المشغل — إذا لم يبدأ جرب وضع «خفيف» أو «مباشر»."
          : "Link loaded! If it stalls, try Minimal or Direct mode."
      );
    },
    [language, quickLinkDraft]
  );

  // Google Drive /preview iframe ignores ?t= seeking and appending it can break playback
  const resolvedEmbedSrc = useMemo(() => {
    if (!embedSrc) return "";
    return embedSrc;
  }, [embedSrc]);

  useEffect(() => {
    completedNoticeShownRef.current = itemWatchState.completed ? item.id : null;
  }, [item.id, itemWatchState.completed]);

  useEffect(() => {
    const startSecs = itemWatchState.currentSeconds || 0;
    trackedSecondsRef.current = startSecs;
    setTrackedSeconds(startSecs);
    setAppliedSeekSeconds(null);
    setSeekFeedback(null);
    setUpNextCountdown(null);
    setMoqtadaSeekRequest(null);
    setResumePromptSeconds(
      startSecs >= 10 && !itemWatchState.completed ? Math.round(startSecs) : null
    );
    if (seekDebounceRef.current) {
      window.clearTimeout(seekDebounceRef.current);
      seekDebounceRef.current = null;
    }
    if (seekFeedbackTimerRef.current) {
      window.clearTimeout(seekFeedbackTimerRef.current);
      seekFeedbackTimerRef.current = null;
    }
  }, [item.id, playerEngine]);

  useEffect(() => {
    if (resumePromptSeconds === null) return;
    const tId = window.setTimeout(() => setResumePromptSeconds(null), 15000);
    return () => window.clearTimeout(tId);
  }, [resumePromptSeconds]);

  useEffect(() => {
    return () => {
      if (seekDebounceRef.current) window.clearTimeout(seekDebounceRef.current);
      if (seekFeedbackTimerRef.current) window.clearTimeout(seekFeedbackTimerRef.current);
    };
  }, []);

  // Foreground watch tracker for Google Drive & MEGA embeds (1s smooth clock + 15s persistence sync)
  useEffect(() => {
    if (!embedSrc || playerEngine === "moqtada") return;
    let tickCount = 0;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== "visible" || isLoadingFrame) return;
      const nextSeconds = Math.min(
        expectedDurationSeconds > 0 ? expectedDurationSeconds : Number.MAX_SAFE_INTEGER,
        trackedSecondsRef.current + 1
      );
      trackedSecondsRef.current = nextSeconds;
      setTrackedSeconds(nextSeconds);
      tickCount += 1;

      if (!itemWatchState.completed && tickCount % 15 === 0) {
        const result = updatePlaybackProgress(
          item.id,
          nextSeconds,
          expectedDurationSeconds,
          playerEngine
        );
        if (result.justCompleted && completedNoticeShownRef.current !== item.id) {
          completedNoticeShownRef.current = item.id;
          toast.success(t(language, "autoCompletedToast"));
          setShowPostEpisodeQuizBanner(true);
        }
      }
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [
    playerEngine,
    embedSrc,
    isLoadingFrame,
    item.id,
    itemWatchState.completed,
    expectedDurationSeconds,
    updatePlaybackProgress,
    language,
  ]);

  const seekToSeconds = useCallback(
    (rawTarget: number, deltaForDisplay = 0) => {
      const maxSecs = expectedDurationSeconds > 0 ? expectedDurationSeconds : Number.MAX_SAFE_INTEGER;
      const clamped = Math.max(0, Math.min(maxSecs, Math.round(rawTarget)));
      trackedSecondsRef.current = clamped;
      setTrackedSeconds(clamped);

      const effectiveDelta = deltaForDisplay !== 0 ? deltaForDisplay : clamped;
      setSeekFeedback({ delta: effectiveDelta, targetSeconds: clamped });
      if (seekFeedbackTimerRef.current) window.clearTimeout(seekFeedbackTimerRef.current);
      seekFeedbackTimerRef.current = window.setTimeout(() => {
        setSeekFeedback(null);
      }, 1250);

      updatePlaybackProgress(
        item.id,
        clamped,
        expectedDurationSeconds,
        playerEngine === "moqtada" ? "manual" : playerEngine
      );

      if (playerEngine === "moqtada") {
        setMoqtadaSeekRequest({ seconds: clamped, nonce: Date.now() });
        return;
      }

      if (useNativeVideo && nativeVideoRef.current) {
        nativeVideoRef.current.currentTime = clamped;
        return;
      }

      if (isDrive && embedSrc && !useNativeVideo) {
        toast(
          language === "ar"
            ? `تم ضبط علامة التتبع عند ${formatTimestamp(clamped)}`
            : `Watch tracker moved to ${formatTimestamp(clamped)}`
        );
      } else if (!isDrive && embedSrc) {
        toast(
          language === "ar"
            ? `تم ضبط التتبع عند ${formatTimestamp(clamped)} (سيرفر MEGA لا يدعم القفز التلقائي للإطار)`
            : `Tracker set to ${formatTimestamp(clamped)} (MEGA embed does not expose time seek)`
        );
      }
    },
    [embedSrc, expectedDurationSeconds, isDrive, useNativeVideo, item.id, language, playerEngine, updatePlaybackProgress]
  );

  const handleSeekBy = useCallback(
    (deltaSeconds: number) => {
      seekToSeconds(trackedSecondsRef.current + deltaSeconds, deltaSeconds);
    },
    [seekToSeconds]
  );

  const handleSkipIntro = useCallback(() => {
    setResumePromptSeconds(null);
    seekToSeconds(trackedSecondsRef.current + 85, 85);
    toast.success(
      language === "ar" ? "تم تخطي شارة البداية (+85 ثانية)" : "Skipped intro (+85s)"
    );
  }, [seekToSeconds, language]);

  const numberLabel = isMovie
    ? `${t(language, "movieLabel")} ${item.episodeNumber.toString().padStart(2, "0")}`
    : `${t(language, "ep")} ${item.episodeNumber.toString().padStart(2, "0")}`;

  useEffect(() => {
    let preferredEngine: "drive" | "mega" | "moqtada" = hasDrive ? "drive" : hasMega ? "mega" : "moqtada";
    try {
      const saved = localStorage.getItem("conan_player_engine");
      if (saved === "moqtada") preferredEngine = "moqtada";
      else if (saved === "mega" && hasMega) preferredEngine = "mega";
      else if (saved === "drive" && hasDrive) preferredEngine = "drive";
    } catch {
      /* ignore storage errors */
    }

    let nextEngine = preferredEngine;
    let nextIdx = 0;
    let nextDriveMode: "preview" | "minimal" | "direct" = "preview";

    if (preferredEngine !== "moqtada" && allQualitySources.length > 0) {
      const savedNeedle = preferredResolution.toLowerCase().replace("p", "").trim();
      const matchedQuality =
        preferredResolution !== "Auto" && savedNeedle
          ? allQualitySources.find((s) => s.quality.toLowerCase().includes(savedNeedle))
          : undefined;

      if (matchedQuality) {
        nextEngine = matchedQuality.engine;
        const targetList =
          nextEngine === "mega" ? megaSources : [...driveSources, ...directSources];
        const idx = targetList.findIndex((s) => s.url === matchedQuality.url);
        nextIdx = idx >= 0 ? idx : 0;
        if (matchedQuality.engineLabel === "MP4") nextDriveMode = "direct";
      } else {
        const targetList =
          nextEngine === "mega" ? megaSources : [...driveSources, ...directSources];
        if (targetList.length === 0 && allQualitySources[0]) {
          nextEngine = allQualitySources[0].engine;
        }
        nextIdx = 0;
        const firstUrl = targetList[0]?.url || "";
        if (isDirectVideoUrl(firstUrl)) nextDriveMode = "direct";
      }
    }

    setPlayerEngine(nextEngine);
    setSelectedSourceIndex(nextIdx);
    setDrivePlayMode(nextDriveMode);

    setShowBookmarkForm(false);
    setBookmarkTimeInput("00:00");
    setBookmarkLabelInput("");
    setShowPostEpisodeQuizBanner(false);
    setHoverRating(null);
    setIsLoadingFrame(nextEngine !== "moqtada" && Boolean(hasDrive || hasMega));
    setOpenMenu(null);
    // Intentionally reset only when the episode or its source lists change so explicit quality picks persist.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, hasDrive, hasMega, allQualitySources]);

  const openQuickBookmarkForm = useCallback((explicitSeconds?: number) => {
    const fallbackSecs =
      typeof explicitSeconds === "number" ? explicitSeconds : trackedSecondsRef.current;
    setBookmarkTimeInput(formatTimestamp(fallbackSecs));
    setShowBookmarkForm(true);
    window.setTimeout(() => bookmarkLabelRef.current?.focus(), 40);
  }, []);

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
      playerViewportRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      seekToSeconds(bm.seconds);
      toast(`${t(language, "jumpToScene")}: ${formatTimestamp(bm.seconds)} · ${bm.label}`);
    },
    [language, seekToSeconds]
  );

  useEffect(() => {
    setIsLoadingFrame(Boolean(resolvedEmbedSrc));
    if (!resolvedEmbedSrc) return;
    const timer = window.setTimeout(() => {
      setIsLoadingFrame(false);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [resolvedEmbedSrc, frameNonce]);

  useEffect(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const syncNativeFullscreen = () => {
      setIsNativeFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", syncNativeFullscreen);
    document.addEventListener("webkitfullscreenchange", syncNativeFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncNativeFullscreen);
      document.removeEventListener("webkitfullscreenchange", syncNativeFullscreen);
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        try {
          if (document.exitFullscreen) {
            void document.exitFullscreen();
          } else if (doc.webkitExitFullscreen) {
            void doc.webkitExitFullscreen();
          }
        } catch {
          /* ignore exit error */
        }
      }
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const activeNative = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (isFullscreenActive) {
      if (activeNative) {
        try {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (doc.webkitExitFullscreen) {
            await doc.webkitExitFullscreen();
          }
        } catch {
          /* ignore */
        }
      }
      try {
        (screen.orientation as { unlock?: () => void } | undefined)?.unlock?.();
      } catch {
        /* ignore */
      }
      setIsExpandedFallback(false);
      return;
    }

    if (phoneMode && typeof window !== "undefined" && window.innerWidth >= 768) {
      setIsExpandedFallback(true);
      return;
    }

    const target = playerViewportRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!target) {
      setIsExpandedFallback(true);
      return;
    }

    try {
      if (target.requestFullscreen) {
        await target.requestFullscreen();
        setIsExpandedFallback(false);
        if (typeof window !== "undefined" && window.innerWidth < 768) {
          try {
            await (screen.orientation as { lock?: (o: string) => Promise<void> } | undefined)?.lock?.("landscape");
          } catch {
            /* orientation lock unsupported in browser */
          }
        }
      } else if (target.webkitRequestFullscreen) {
        await target.webkitRequestFullscreen();
        setIsExpandedFallback(false);
      } else {
        setIsExpandedFallback(true);
      }
    } catch {
      setIsExpandedFallback(true);
    }
  }, [isFullscreenActive, phoneMode]);

  useEffect(() => {
    try {
      localStorage.setItem("conan_playback_speed", String(playbackSpeed));
    } catch {
      /* ignore storage failures */
    }
  }, [playbackSpeed]);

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
      toast.success(
        `${t(language, "playbackSpeed")}: ${nextSpeed === 1 ? t(language, "normalSpeed") : `${nextSpeed}x`}`
      );
    },
    [language]
  );

  const handleSelectResolution = useCallback(
    (label: string, sourceIndex?: number) => {
      const savedPref = detectStandardQualityTier(label) || label;
      setPreferredResolution(savedPref);
      try {
        localStorage.setItem("conan_preferred_quality", savedPref);
      } catch {
        /* ignore storage failures */
      }
      if (typeof sourceIndex === "number" && sourceIndex >= 0 && sourceIndex < sources.length) {
        setSelectedSourceIndex(sourceIndex);
      } else {
        const needle = label.toLowerCase().replace("p", "").trim();
        const match = allQualitySources.find((s) => s.quality.toLowerCase().includes(needle));
        if (match) {
          setPlayerEngine(match.engine);
          if (match.engine === "drive") {
            setDrivePlayMode(match.engineLabel === "MP4" ? "direct" : "preview");
          }
          const targetList =
            match.engine === "mega" ? megaSources : [...driveSources, ...directSources];
          const idx = targetList.findIndex((s) => s.url === match.url);
          setSelectedSourceIndex(idx >= 0 ? idx : 0);
          setDirectVideoError(false);
          setIsLoadingFrame(true);
        }
      }
      setOpenMenu(null);
      toast.success(`${t(language, "resolution")}: ${label}`);
    },
    [allQualitySources, directSources, driveSources, language, megaSources, sources.length]
  );

  const handleSelectQualityLink = useCallback(
    (entry: {
      quality: string;
      url: string;
      engine: "drive" | "mega";
      engineLabel: "Drive" | "MP4" | "MEGA";
    }) => {
      const savedPref = detectStandardQualityTier(entry.quality) || entry.quality;
      setPreferredResolution(savedPref);
      try {
        localStorage.setItem("conan_preferred_quality", savedPref);
      } catch {
        /* ignore storage failures */
      }
      setPlayerEngine(entry.engine);
      if (entry.engine === "drive") {
        setDrivePlayMode(entry.engineLabel === "MP4" ? "direct" : "preview");
      }
      const targetList =
        entry.engine === "mega" ? megaSources : [...driveSources, ...directSources];
      const targetIdx = targetList.findIndex((s) => s.url === entry.url);
      setSelectedSourceIndex(targetIdx >= 0 ? targetIdx : 0);
      setDirectVideoError(false);
      setIsLoadingFrame(true);
      setOpenMenu(null);
      toast.success(`${t(language, "resolution")}: ${entry.quality}`);
    },
    [directSources, driveSources, language, megaSources]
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
      // Browser Tab Capture cropped precisely to the video player viewport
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
  }, [isCapturing, language, saveScreenshotResult]);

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
        else if (isExpandedFallback) setIsExpandedFallback(false);
        else onClose();
      } else if (e.key === "ArrowLeft") {
        rtl ? hasNext && onNext?.() : hasPrev && onPrev?.();
      } else if (e.key === "ArrowRight") {
        rtl ? hasPrev && onPrev?.() : hasNext && onNext?.();
      } else if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        void toggleFullscreen();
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
    isExpandedFallback,
    toggleFullscreen,
    captureScreenshot,
    playbackSpeed,
    handleSpeedChange,
  ]);

  const downloadLinks =
    item.downloadLinks && item.downloadLinks.length > 0
      ? item.downloadLinks
      : isActiveMega && activeUrl
      ? [{ quality: "MEGA", url: getMegaViewLink(activeUrl) }]
      : isDrive && activeUrl
      ? [{ quality: "Google Drive", url: getDriveDownloadLink(activeUrl) }]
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
  const activePhoneTab = phoneTab === "playlist" && !hasSidebar ? "info" : phoneTab;

  const isPortraitIframeCropRisk =
    !isFullscreenActive && playerEngine !== "moqtada" && !useNativeVideo && portraitTallFrame;

  const playerNode = (
    <div
      className={`fixed inset-x-0 bottom-0 flex flex-col ${
        isExpandedFallback
          ? phoneMode
            ? "top-0 z-[220] w-full md:max-w-[440px] md:mx-auto bg-black overflow-hidden"
            : "top-0 z-[220] bg-black overflow-hidden"
          : theaterMode
          ? "top-0 z-[125] bg-[#04060A]/95 backdrop-blur-md overflow-y-auto"
          : phoneMode
          ? "top-0 z-[130] w-full md:max-w-[440px] md:mx-auto md:border-x md:border-white/10 shadow-2xl bg-[#04060A]/98 backdrop-blur-md overflow-y-auto"
          : "top-[105px] md:top-16 z-[90] bg-[#04060A]/95 backdrop-blur-md overflow-y-auto"
      }`}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      {/* Top Cinema Control Bar (Pinned at top in Phone Mode) */}
      <div
        className={`w-full border-b border-white/10 flex items-center justify-between gap-2.5 shrink-0 ${
          phoneMode
            ? "sticky top-0 z-30 h-[56px] px-3 bg-[#080B12] backdrop-blur-md"
            : "bg-[#080B12]/90 px-4 sm:px-8 py-3.5 gap-4"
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
            title={phoneMode ? t(language, "desktopMode") : t(language, "phoneMode")}
            className={`inline-flex items-center justify-center gap-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phoneMode ? "min-w-[40px] min-h-[40px] px-2.5" : "px-2.5 py-2"
            } ${
              phoneMode
                ? "bg-red-600/20 border-red-500/50 text-red-400"
                : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-300 hover:text-white"
            }`}
          >
            {phoneMode ? <Monitor className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
            {!phoneMode && <span className="hidden lg:inline">{t(language, "phoneMode")}</span>}
          </button>

          {!phoneMode && (
            <button
              type="button"
              data-sfx="shutter"
              onClick={captureScreenshot}
              disabled={isCapturing}
              className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-100 hover:text-white bg-white/5 hover:bg-red-600/20 border border-white/10 hover:border-red-500/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              title={`${t(language, "screenshot")} (S)`}
            >
              <Camera className="w-4 h-4 text-red-400" />
              <span className="hidden sm:inline">
                {isCapturing ? t(language, "capturingScreenshot") : t(language, "screenshot")}
              </span>
            </button>
          )}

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

          <button
            type="button"
            data-sfx="tab"
            onClick={() => void toggleFullscreen()}
            aria-pressed={isFullscreenActive}
            title={`${t(language, isFullscreenActive ? "fullscreenExit" : "fullscreenEnter")} (F)`}
            className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phoneMode ? "min-w-[40px] min-h-[40px] px-2.5" : "px-2.5 sm:px-3 py-2"
            } ${
              isFullscreenActive
                ? "bg-red-600 text-white border-red-500 shadow-lg shadow-red-600/30"
                : "bg-red-600/15 hover:bg-red-600/30 border-red-500/40 text-red-200 hover:text-white"
            }`}
          >
            {isFullscreenActive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            {!phoneMode && (
              <span>{t(language, isFullscreenActive ? "fullscreenExit" : "fullscreenEnter")}</span>
            )}
          </button>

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

          {!phoneMode && onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={t(language, "goHome")}
            >
              <Home className="w-4 h-4 text-red-400" />
              <span className="hidden sm:inline">{t(language, "goHome")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phoneMode ? "min-w-[40px] min-h-[40px] px-2.5" : "px-4 py-2"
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
            ? "px-0 pt-0 pb-10 pb-safe"
            : theaterMode
            ? "max-w-[1440px] px-4 sm:px-6 lg:px-8 py-5"
            : "max-w-[1480px] px-4 sm:px-6 lg:px-8 py-5"
        }`}
      >
        <div
          className={`grid items-start ${
            phoneMode ? "grid-cols-1 gap-0" : "grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5"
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
            {/* Attached Player Header Bar (Desktop only; Phone places Server & Prev/Next cleanly below video) */}
            {!phoneMode && (
            <div className="bg-[#0B0F18] border border-white/10 border-b-0 rounded-t-xl flex items-center justify-between flex-wrap px-4 py-3 gap-3">
              <div className="flex items-center justify-between gap-2.5 min-w-0 flex-1 flex-wrap">
                {!phoneMode && (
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
                )}

                {/* Triple Stream Engine Switcher: Google Drive, MEGA & moqtada */}
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10 shrink-0"
                  role="group"
                  aria-label={t(language, "playerEngine")}
                >
                  <button
                    type="button"
                    data-sfx="tab"
                    disabled={!hasDrive}
                    onClick={() => handleSelectEngine("drive")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                      phoneMode ? "min-h-[34px]" : ""
                    } ${
                      playerEngine === "drive" && hasDrive
                        ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                    title={t(language, "switchToDrive")}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>{t(language, "playerDrive")}</span>
                  </button>

                  <button
                    type="button"
                    data-sfx="tab"
                    disabled={!hasMega}
                    onClick={() => handleSelectEngine("mega")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                      phoneMode ? "min-h-[34px]" : ""
                    } ${
                      playerEngine === "mega" && hasMega
                        ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                        : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                    title={t(language, "switchToMega")}
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{t(language, "playerMega")}</span>
                  </button>

                  <button
                    type="button"
                    data-sfx="tab"
                    onClick={() => handleSelectEngine("moqtada")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      phoneMode ? "min-h-[34px]" : ""
                    } ${
                      playerEngine === "moqtada"
                        ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                        : "text-emerald-300 hover:text-white hover:bg-emerald-500/15"
                    }`}
                    title={t(language, "switchToMoqtada")}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{t(language, "playerMoqtada")}</span>
                    {(hasMoqtadaMatch || moqtadaServerItems.length > 0) && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold ${
                          playerEngine === "moqtada"
                            ? "bg-white/20 text-white"
                            : hasMoqtadaMatch
                            ? "bg-emerald-500/30 text-emerald-200 border border-emerald-400/50"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {hasMoqtadaMatch ? "✓" : moqtadaServerItems.length}
                      </span>
                    )}
                  </button>
                </div>

                {phoneMode && (onPrev || onNext) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-sfx="tab"
                      disabled={!hasPrev}
                      onClick={onPrev}
                      aria-label={t(language, "prevItem")}
                      className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 disabled:opacity-35 cursor-pointer"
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
                      className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 disabled:opacity-35 cursor-pointer"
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

              {!phoneMode && (
              <div
                ref={controlsMenuRef}
                className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end sm:gap-2"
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
                      {allQualitySources.length > 0 &&
                      (allQualitySources.length > 1 ||
                        Boolean(detectStandardQualityTier(activeSource?.quality || "")))
                        ? activeSource?.quality
                        : preferredResolution}
                    </span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>

                  {openMenu === "quality" && (
                    <div className="absolute end-0 top-11 z-40 w-56 bg-[#0D121D] border border-white/15 rounded-xl shadow-2xl p-1.5 space-y-1">
                      <div className="px-2.5 py-1.5 text-[10px] font-semibold text-slate-400 border-b border-white/10">
                        {t(language, "resolution")}
                      </div>
                      {allQualitySources.length > 1 ||
                      (allQualitySources.length === 1 &&
                        Boolean(detectStandardQualityTier(allQualitySources[0].quality)))
                        ? allQualitySources.map((src, idx) => {
                            const isSelected = activeUrl === src.url && playerEngine === src.engine;
                            return (
                              <button
                                key={`${src.quality}-${src.engineLabel}-${idx}`}
                                type="button"
                                onClick={() => handleSelectQualityLink(src)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-red-600 text-white font-semibold"
                                    : "text-slate-300 hover:text-white hover:bg-white/5"
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-mono truncate">{src.quality}</span>
                                  {hasMixedQualityEngines && (
                                    <span
                                      className={`text-[9px] font-mono px-1 py-0.5 rounded shrink-0 ${
                                        isSelected
                                          ? "bg-white/20 text-white"
                                          : "bg-white/5 text-slate-400"
                                      }`}
                                    >
                                      {src.engineLabel}
                                    </span>
                                  )}
                                </span>
                                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            );
                          })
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
                      {isDrive && allQualitySources.length <= 1 && (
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

                <motion.button
                  type="button"
                  data-sfx="success"
                  whileTap={prefersReduced ? undefined : { scale: 0.94 }}
                  onClick={() => {
                    const nowWatched = toggleWatched(
                      item.id,
                      parseDurationMinutes(item.duration, isMovie)
                    );
                    toast(
                      t(
                        language,
                        nowWatched ? "markedWatchedToast" : "unmarkedWatchedToast"
                      )
                    );
                  }}
                  aria-pressed={itemWatchState.completed}
                  aria-label={
                    itemWatchState.completed
                      ? t(language, "markAsUnwatched")
                      : t(language, "markAsWatched")
                  }
                  title={
                    itemWatchState.completed
                      ? t(language, "markAsUnwatched")
                      : t(language, "markAsWatched")
                  }
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    itemWatchState.completed
                      ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
                      : itemWatchState.status === "in_progress"
                      ? "bg-red-600/15 border-red-500/40 text-red-200 hover:bg-red-600/25"
                      : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white"
                  }`}
                >
                  <motion.span
                    key={itemWatchState.completed ? "player-done" : "player-open"}
                    initial={
                      prefersReduced || !itemWatchState.completed
                        ? false
                        : { scale: 0.68, opacity: 0.6 }
                    }
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 440, damping: 22 }}
                    className="inline-flex shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  </motion.span>
                  <span className="hidden xl:inline font-mono tabular-nums">
                    {itemWatchState.completed
                      ? t(language, "watchStatusWatched")
                      : itemWatchState.status === "in_progress"
                      ? `${itemWatchState.progressPct}%`
                      : t(language, "markAsWatched")}
                  </span>
                </motion.button>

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
              )}
            </div>
            )}

            {/* 16:9 Video Frame (Sticky directly beneath Top Bar in Phone Mode, or Full Phone Screen when Maximized) */}
            <div
              ref={playerViewportRef}
              className={
                isExpandedFallback
                  ? phoneMode
                    ? "fixed inset-0 z-[220] w-full md:max-w-[440px] md:mx-auto h-[100dvh] bg-black overflow-hidden"
                    : "fixed inset-0 z-[220] w-screen h-[100dvh] bg-black overflow-hidden"
                  : isNativeFullscreen
                  ? "relative w-screen h-screen bg-black overflow-hidden"
                  : phoneMode
                  ? playerEngine === "moqtada"
                    ? "relative w-full bg-black border-b border-white/10 overflow-hidden shadow-2xl"
                    : isPortraitIframeCropRisk
                    ? "sticky top-[56px] z-20 relative w-full aspect-[4/3] bg-black border-b border-white/10 overflow-hidden shadow-2xl"
                    : "sticky top-[56px] z-20 relative w-full aspect-video bg-black border-b border-white/10 overflow-hidden shadow-2xl"
                  : playerEngine === "moqtada"
                  ? "relative w-full aspect-video bg-black border border-white/10 rounded-b-xl overflow-hidden shadow-2xl"
                  : isPortraitIframeCropRisk
                  ? "relative w-full aspect-[4/3] sm:aspect-video bg-black border border-white/10 rounded-b-xl overflow-hidden shadow-2xl"
                  : "relative w-full aspect-video bg-black border border-white/10 rounded-b-xl overflow-hidden shadow-2xl"
              }
            >
              {playerEngine !== "moqtada" && isLoadingFrame && Boolean(useNativeVideo ? nativeVideoSrc : resolvedEmbedSrc) && !directVideoError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07090E] z-10 pointer-events-none">
                  <div className="w-10 h-10 border-2 border-red-600 border-t-transparent rounded-full animate-spin mb-3" />
                  <p className="text-xs text-slate-400 font-mono">{t(language, "loadingStream")}</p>
                </div>
              )}

              {shutterFlash && (
                <div className="absolute inset-0 bg-white/70 z-30 pointer-events-none transition-opacity duration-200" />
              )}

              {playerEngine === "moqtada" ? (
                <MoqtadaPlayerPanel
                  episodeId={item.id}
                  episodeTitle={item.title}
                  language={language}
                  playbackSpeed={playbackSpeed}
                  initialSeconds={itemWatchState.currentSeconds || 0}
                  autoSeekOnLoad={false}
                  externalSeekRequest={moqtadaSeekRequest}
                  onProgressTick={handleMoqtadaProgress}
                  onEnded={handleVideoEnded}
                  phoneMode={phoneMode}
                  driveSources={driveSources}
                  onSwitchToDrive={() => handleSelectEngine("drive")}
                />
              ) : !hasAnySource || !(useNativeVideo ? nativeVideoSrc : resolvedEmbedSrc) ? (
                <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#07090E] px-5 text-center space-y-3.5 overflow-y-auto py-4">
                  {isFullscreenActive && (
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      className="absolute top-3 end-3 z-20 min-h-[38px] px-3.5 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>{t(language, "fullscreenExit")}</span>
                    </button>
                  )}
                  <div className="w-12 h-12 rounded-2xl bg-red-600/15 border border-red-500/35 text-red-400 flex items-center justify-center shrink-0">
                    {playerEngine === "mega" ? (
                      <Cloud className="w-6 h-6" />
                    ) : (
                      <HardDrive className="w-6 h-6" />
                    )}
                  </div>
                  <div className="space-y-1 max-w-md">
                    <p className="text-sm font-bold text-white">
                      {hasFolderLink
                        ? language === "ar"
                          ? "الرابط المضاف هو رابط مجلد Google Drive وليس فيديو!"
                          : "The attached link is a Google Drive folder, not a video file"
                        : language === "ar"
                        ? "لا يوجد رابط Google Drive أو MEGA مضاف حالياً"
                        : "No Google Drive or MEGA source attached"}
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {hasFolderLink
                        ? language === "ar"
                          ? "افتح الحلقة داخل Google Drive واضغط مشاركة لنسخ رابط ملف الفيديو نفسه (يحتوي على /file/d/...)."
                          : "Open the episode file inside Drive and copy the file link containing /file/d/..."
                        : t(language, "noPlayerSourceMsg")}
                    </p>
                  </div>

                  {/* Quick Paste Drive Link Form for Instant Playback */}
                  <form
                    onSubmit={handleApplyQuickDriveLink}
                    className="w-full max-w-md flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
                  >
                    <input
                      type="text"
                      dir="ltr"
                      value={quickLinkDraft}
                      onChange={(e) => setQuickLinkDraft(e.target.value)}
                      placeholder="https://drive.google.com/file/d/.../view"
                      className="flex-1 min-w-0 bg-black/70 border border-white/15 focus:border-red-500 rounded-xl px-3.5 py-2 text-xs text-white font-mono placeholder:text-slate-500 outline-none"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{language === "ar" ? "تشغيل الرابط" : "Play Link"}</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSelectEngine("moqtada")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-lg shadow-emerald-600/20"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>
                        {language === "ar" ? "استيراد وتشغيل عبر moqtada" : "Import with moqtada"}
                      </span>
                    </button>

                    {(hasDrive || hasMega) && (
                      <button
                        type="button"
                        onClick={() => handleSelectEngine(hasDrive ? "drive" : "mega")}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>{hasDrive ? t(language, "switchToDrive") : t(language, "switchToMega")}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="relative w-full h-full">
                  {useNativeVideo ? (
                    directVideoError ? (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#07090E] px-5 text-center gap-3">
                        <HardDrive className="w-9 h-9 text-amber-400" />
                        <div className="space-y-1 max-w-md">
                          <p className="text-sm font-bold text-white">
                            {language === "ar"
                              ? "تعذر التشغيل المباشر لهذا الرابط من Google Drive"
                              : "Direct streaming was blocked by Google Drive"}
                          </p>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            {language === "ar"
                              ? "تأكد أن مشاركة الملف مضبوطة على «أي شخص لديه الرابط يمكنه العرض»، أو جرّب وضع المعاينة أو فتحه مباشرة في Drive."
                              : "Ensure Drive sharing is set to Anyone with the link (Viewer), or switch back to Preview mode."}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDirectVideoError(false);
                              setDrivePlayMode("preview");
                              setIsLoadingFrame(true);
                              setFrameNonce((n) => n + 1);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                          >
                            {language === "ar" ? "الرجوع لوضع المعاينة" : "Switch to Preview"}
                          </button>
                          {activeUrl && (
                            <a
                              href={isDrive ? getDriveViewLink(activeUrl) : activeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{t(language, "openInGoogleDrive")}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <video
                        ref={nativeVideoRef}
                        key={`${nativeVideoSrc}-${frameNonce}`}
                        src={nativeVideoSrc}
                        controls
                        playsInline
                        autoPlay
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          e.currentTarget.playbackRate = playbackSpeed;
                        }}
                        onLoadedData={() => setIsLoadingFrame(false)}
                        onCanPlay={() => setIsLoadingFrame(false)}
                        onTimeUpdate={(e) => {
                          const v = e.currentTarget;
                          if (v.duration > 0) handleMoqtadaProgress(v.currentTime, v.duration);
                        }}
                        onEnded={handleVideoEnded}
                        onError={() => {
                          setIsLoadingFrame(false);
                          setDirectVideoError(true);
                        }}
                        className="w-full h-full bg-black object-contain"
                      />
                    )
                  ) : (
                    <iframe
                      key={`${resolvedEmbedSrc}-${frameNonce}`}
                      src={resolvedEmbedSrc}
                      title={item.title}
                      onLoad={() => setIsLoadingFrame(false)}
                      referrerPolicy="origin"
                      allow="autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write"
                      allowFullScreen
                      className="w-full h-full border-0 bg-black"
                    />
                  )}
                  {phoneMode && isFullscreenActive && (
                    <div className="absolute top-3 inset-x-3 z-30 flex items-center justify-between gap-2 pointer-events-none pt-safe">
                      <div className="pointer-events-auto max-w-[62%] px-3 py-1.5 rounded-full bg-black/80 border border-white/15 backdrop-blur-sm flex items-center gap-1.5 text-[11px] text-white truncate">
                        <span className="font-mono font-bold text-red-400 shrink-0">{numberLabel}</span>
                        <span aria-hidden="true" className="text-white/30">·</span>
                        <span className="truncate font-semibold">{item.title}</span>
                      </div>

                      <button
                        type="button"
                        data-sfx="tab"
                        onClick={() => void toggleFullscreen()}
                        aria-label={t(language, "fullscreenExit")}
                        className="pointer-events-auto min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600/95 hover:bg-red-500 text-white text-xs font-bold border border-red-400/50 shadow-lg cursor-pointer transition-colors shrink-0"
                      >
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>{t(language, "fullscreenExit")}</span>
                      </button>
                    </div>
                  )}
                  {!phoneMode && (
                  <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 opacity-90 hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      aria-pressed={isFullscreenActive}
                      title={`${t(language, isFullscreenActive ? "fullscreenExit" : "fullscreenEnter")} (F)`}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors shadow inline-flex items-center gap-1 cursor-pointer ${
                        isFullscreenActive
                          ? "bg-red-600 hover:bg-red-500 text-white border-red-400/60"
                          : "bg-black/85 hover:bg-red-600 text-white border-white/25 hover:border-red-400"
                      }`}
                    >
                      {isFullscreenActive ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                      <span>{t(language, isFullscreenActive ? "fullscreenExit" : "fullscreenEnter")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectVideoError(false);
                        setIsLoadingFrame(true);
                        setFrameNonce((n) => n + 1);
                      }}
                      title={t(language, "retryPlayback")}
                      className="px-2 py-1 rounded-md bg-black/85 hover:bg-white/20 text-[11px] font-semibold text-slate-200 border border-white/20 transition-colors shadow inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span className="hidden sm:inline">{t(language, "retryPlayback")}</span>
                    </button>
                    {activeUrl && (
                      <a
                        href={isActiveMega ? getMegaViewLink(activeUrl) : isDrive ? getDriveViewLink(activeUrl) : activeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-md bg-black/85 hover:bg-white/20 text-[11px] font-semibold text-slate-200 border border-white/20 transition-colors shadow inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>
                          {isActiveMega ? t(language, "openInMega") : t(language, "openInGoogleDrive")}
                        </span>
                      </a>
                    )}
                  </div>
                  )}
                </div>
              )}

              {/* Up-Next Auto-Play Countdown Overlay */}
              {upNextCountdown !== null && hasNext && onNext && (
                <div className="absolute inset-x-3 bottom-3 sm:inset-auto sm:end-4 sm:bottom-4 z-30 sm:w-80 rounded-2xl bg-[#090D16]/94 backdrop-blur-xl border border-red-500/45 p-3.5 shadow-2xl space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono font-bold text-red-400 uppercase tracking-wider block">
                        {language === "ar"
                          ? `التالي تلقائياً خلال ${upNextCountdown}ث`
                          : `Up Next in ${upNextCountdown}s`}
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                        {nextPlaylistItem?.title || t(language, "nextItem")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUpNextCountdown(null)}
                      aria-label={t(language, "close")}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-red-500 transition-all duration-1000 ease-linear"
                      style={{ width: `${Math.max(0, Math.min(100, (upNextCountdown / 5) * 100))}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => {
                        setUpNextCountdown(null);
                        onNext();
                      }}
                      className="flex-1 py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{language === "ar" ? "تشغيل الآن" : "Play Now"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpNextCountdown(null)}
                      className="py-2 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      {language === "ar" ? "إلغاء" : "Cancel"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Smart Resume Prompt Banner */}
            {resumePromptSeconds !== null && resumePromptSeconds >= 10 && (
              <div className={`${phoneMode ? "mx-3" : ""} mt-2.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/15 via-[#0F1524] to-[#0B0F18] border border-amber-400/40 flex flex-wrap items-center justify-between gap-2.5 shadow-lg`}>
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-bold text-white">
                    {language === "ar"
                      ? `هل تريد استئناف المشاهدة من ${formatTimestamp(resumePromptSeconds)}؟`
                      : `Resume playback from ${formatTimestamp(resumePromptSeconds)}?`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-sfx="tab"
                    onClick={() => {
                      const target = resumePromptSeconds;
                      setResumePromptSeconds(null);
                      seekToSeconds(target, 0);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>
                      {language === "ar"
                        ? `استئناف (${formatTimestamp(resumePromptSeconds)})`
                        : `Resume (${formatTimestamp(resumePromptSeconds)})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResumePromptSeconds(null);
                      seekToSeconds(0, 0);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    {language === "ar" ? "من البداية" : "Start Over"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResumePromptSeconds(null)}
                    aria-label={t(language, "close")}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Compact Drive Playback Mode & Rescue Strip (Desktop & Phone Mode) */}
            {hasAnySource && playerEngine !== "moqtada" && (
              <div className="mt-2 px-3 sm:px-3.5 py-2 rounded-xl bg-[#0B0F18] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isDrive && (
                    <div
                      className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#07090E] border border-white/10"
                      role="group"
                      aria-label={language === "ar" ? "وضع تشغيل Google Drive" : "Google Drive playback mode"}
                    >
                      {(
                        [
                          { id: "preview", label: language === "ar" ? "معاينة" : "Preview" },
                          { id: "minimal", label: language === "ar" ? "خفيف" : "Minimal" },
                          { id: "direct", label: language === "ar" ? "مباشر" : "Direct" },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            setDirectVideoError(false);
                            setDrivePlayMode(mode.id);
                            setIsLoadingFrame(true);
                            setFrameNonce((n) => n + 1);
                          }}
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                            drivePlayMode === mode.id
                              ? "bg-red-600 text-white"
                              : "text-slate-300 hover:text-white"
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {!useNativeVideo && (
                    <button
                      type="button"
                      onClick={() => setPortraitTallFrame((v) => !v)}
                      title={
                        language === "ar"
                          ? "توسيع ارتفاع المشغّل في الوضع العمودي لإظهار كامل الصورة والترجمة السفلية"
                          : "Expand portrait height so full frame & subtitles remain visible"
                      }
                      className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors sm:hidden ${
                        phoneMode ? "!inline-flex" : ""
                      } ${
                        portraitTallFrame
                          ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                          : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-300"
                      }`}
                    >
                      <span>
                        {portraitTallFrame
                          ? language === "ar"
                            ? "إطار كامل (للترجمة)"
                            : "Full Frame (Subs)"
                          : language === "ar"
                          ? "إطار 16:9"
                          : "16:9 Fit"}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowQuickPaste((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      showQuickPaste
                        ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                        : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-200"
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5 text-red-400" />
                    <span>{language === "ar" ? "تغيير / تجربة رابط" : "Paste Drive Link"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDriveHelp((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      showDriveHelp
                        ? "bg-sky-500/20 border-sky-400/45 text-sky-200"
                        : "bg-white/5 hover:bg-white/10 border-white/10 text-slate-300"
                    }`}
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>{language === "ar" ? "الحلقة لا تعمل؟" : "Won't play?"}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDirectVideoError(false);
                      setIsLoadingFrame(true);
                      setFrameNonce((n) => n + 1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{language === "ar" ? "تحديث" : "Reload"}</span>
                  </button>
                  {activeUrl && (
                    <a
                      href={isActiveMega ? getMegaViewLink(activeUrl) : isDrive ? getDriveViewLink(activeUrl) : activeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{language === "ar" ? "فتح خارجياً" : "Open"}</span>
                    </a>
                  )}
                </div>

                {showQuickPaste && (
                  <form
                    onSubmit={handleApplyQuickDriveLink}
                    className="w-full pt-2 mt-1 border-t border-white/10 flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      dir="ltr"
                      value={quickLinkDraft}
                      onChange={(e) => setQuickLinkDraft(e.target.value)}
                      placeholder="https://drive.google.com/file/d/FILE_ID/view أو FILE_ID"
                      className="flex-1 min-w-0 bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      {language === "ar" ? "تشغيل فوراً" : "Play Now"}
                    </button>
                  </form>
                )}

                {showDriveHelp && (
                  <div className="w-full pt-2 mt-1 border-t border-white/10 text-xs text-slate-300 leading-relaxed space-y-1">
                    {language === "ar" ? (
                      <>
                        <p>• تأكد أن رابط Google Drive لملف فيديو وليس مجلداً (يجب أن يحتوي على <span className="font-mono text-amber-300">/file/d/...</span>).</p>
                        <p>• اضبط الصلاحية في Drive على: <strong className="text-white">أي شخص لديه الرابط ← عارض</strong>.</p>
                        <p>• إذا بقي الإطار أسوداً، بدّل الوضع أعلاه إلى <strong className="text-white">خفيف</strong> أو <strong className="text-white">مباشر</strong>، أو افتح الحلقة خارجياً في Drive.</p>
                      </>
                    ) : (
                      <>
                        <p>• Make sure the link points to a video file (<span className="font-mono text-amber-300">/file/d/...</span>), not a folder.</p>
                        <p>• Set Drive sharing permission to <strong className="text-white">Anyone with the link → Viewer</strong>.</p>
                        <p>• Try switching between <strong className="text-white">Preview</strong>, <strong className="text-white">Minimal</strong>, and <strong className="text-white">Direct</strong> modes or open directly in Drive.</p>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Mobile-First Organized Player Controls, Quick Actions Menu & Section Tabs */}
            {phoneMode && (
              <div className="px-3 pt-3 space-y-2.5">
                {/* Card 1: Unified Playback Control Deck (Seek -10s/+10s, Server, Prev/Next & Full Phone Screen) */}
                <div className="bg-[#0B0F18] border border-white/10 rounded-2xl p-2.5 space-y-2.5 shadow-lg">
                  {/* Seek Row: -10s Rewind | Live Time & Progress | +10s Forward */}
                  <div className="flex items-center gap-2">
                    <motion.button
                      type="button"
                      data-sfx="tab"
                      whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                      onClick={() => handleSeekBy(-10)}
                      disabled={!embedSrc}
                      aria-label={language === "ar" ? "تأخير 10 ثواني" : "Rewind 10 seconds"}
                      className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#07090E] hover:bg-red-600/15 border border-white/10 hover:border-red-500/40 text-xs font-bold text-slate-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer transition-colors shrink-0"
                    >
                      <RotateCcw className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{language === "ar" ? "10 ث-" : "-10s"}</span>
                    </motion.button>

                    <div className="flex-1 min-w-0 bg-[#07090E] border border-white/10 rounded-xl px-2.5 py-1.5 flex flex-col justify-center gap-1">
                      <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                        <span className="text-white font-bold">
                          {formatTimestamp(trackedSeconds)}
                        </span>
                        {seekFeedback ? (
                          <span className="px-1.5 py-0.5 rounded bg-red-600/20 border border-red-500/40 text-red-300 text-[10px] font-bold">
                            {seekFeedback.delta > 0
                              ? language === "ar"
                                ? "+10 ث"
                                : "+10s"
                              : language === "ar"
                              ? "-10 ث"
                              : "-10s"}
                          </span>
                        ) : (
                          <span className="text-slate-500 text-[10px]">
                            {formatTimestamp(expectedDurationSeconds)}
                          </span>
                        )}
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-red-600 rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(
                              100,
                              expectedDurationSeconds > 0
                                ? Math.round((trackedSeconds / expectedDurationSeconds) * 100)
                                : 0
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      data-sfx="tab"
                      whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                      onClick={() => handleSeekBy(10)}
                      disabled={!embedSrc}
                      aria-label={language === "ar" ? "تقديم 10 ثواني" : "Forward 10 seconds"}
                      className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#07090E] hover:bg-red-600/15 border border-white/10 hover:border-red-500/40 text-xs font-bold text-slate-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer transition-colors shrink-0"
                    >
                      <span>{language === "ar" ? "+10 ث" : "+10s"}</span>
                      <RotateCw className="w-4 h-4 text-red-400 shrink-0" />
                    </motion.button>
                  </div>

                  {/* Quick Phone Actions: Skip Intro (+85s) & Auto-Next Toggle */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={handleSkipIntro}
                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>{language === "ar" ? "تخطي الشارة (+85ث)" : "Skip Intro (+85s)"}</span>
                    </button>
                    {onNext && (
                      <button
                        type="button"
                        data-sfx="tab"
                        aria-pressed={autoNextEnabled}
                        onClick={toggleAutoNext}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          autoNextEnabled
                            ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                            : "bg-[#07090E] border-white/10 text-slate-400"
                        }`}
                      >
                        <SkipForward className="w-3.5 h-3.5 shrink-0" />
                        <span>{language === "ar" ? "التالي التلقائي" : "Auto Next"}</span>
                      </button>
                    )}
                  </div>

                  {/* Server Switcher (Drive / MEGA / moqtada) + Prev/Next Episode Stepper */}
                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#07090E] border border-white/10 shrink-0"
                      role="group"
                      aria-label={t(language, "playerEngine")}
                    >
                      <button
                        type="button"
                        data-sfx="tab"
                        disabled={!hasDrive}
                        onClick={() => handleSelectEngine("drive")}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          playerEngine === "drive" && hasDrive
                            ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                            : "text-slate-300 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        <HardDrive className="w-3.5 h-3.5 shrink-0" />
                        <span>{t(language, "playerDrive")}</span>
                      </button>

                      <button
                        type="button"
                        data-sfx="tab"
                        disabled={!hasMega}
                        onClick={() => handleSelectEngine("mega")}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          playerEngine === "mega" && hasMega
                            ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                            : "text-slate-300 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        <Cloud className="w-3.5 h-3.5 shrink-0" />
                        <span>{t(language, "playerMega")}</span>
                      </button>

                      <button
                        type="button"
                        data-sfx="tab"
                        onClick={() => handleSelectEngine("moqtada")}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                          playerEngine === "moqtada"
                            ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                            : "text-emerald-300 hover:text-white hover:bg-emerald-500/15"
                        }`}
                      >
                        <Film className="w-3.5 h-3.5 shrink-0" />
                        <span>{t(language, "playerMoqtada")}</span>
                        {(hasMoqtadaMatch || moqtadaServerItems.length > 0) && (
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold ${
                              playerEngine === "moqtada"
                                ? "bg-white/20 text-white"
                                : hasMoqtadaMatch
                                ? "bg-emerald-500/30 text-emerald-200 border border-emerald-400/50"
                                : "bg-white/10 text-slate-300"
                            }`}
                          >
                            {hasMoqtadaMatch ? "✓" : moqtadaServerItems.length}
                          </span>
                        )}
                      </button>
                    </div>

                    {(onPrev || onNext) && (
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#07090E] border border-white/10 shrink-0">
                        <button
                          type="button"
                          data-sfx="tab"
                          disabled={!hasPrev}
                          onClick={onPrev}
                          aria-label={t(language, "prevItem")}
                          className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg hover:bg-white/10 text-[11px] font-semibold text-slate-200 disabled:opacity-35 cursor-pointer transition-colors"
                        >
                          {language === "ar" ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronLeft className="w-3.5 h-3.5" />
                          )}
                          <span>{t(language, "prevItem")}</span>
                        </button>
                        <span className="w-px h-4 bg-white/10" aria-hidden="true" />
                        <button
                          type="button"
                          data-sfx="tab"
                          disabled={!hasNext}
                          onClick={onNext}
                          aria-label={t(language, "nextItem")}
                          className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg hover:bg-white/10 text-[11px] font-semibold text-slate-200 disabled:opacity-35 cursor-pointer transition-colors"
                        >
                          <span>{t(language, "nextItem")}</span>
                          {language === "ar" ? (
                            <ChevronLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Full Phone Screen CTA */}
                  <div className="pt-2 border-t border-white/10">
                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={() => void toggleFullscreen()}
                      aria-pressed={isFullscreenActive}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/45 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4 text-red-400 shrink-0" />
                      <span>
                        {language === "ar"
                          ? "تكبير الشاشة · عرض الحلقة بملء شاشة الهاتف"
                          : "Maximize Screen · Full Phone View"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Organized 3x2 Quick Actions Menu */}
                <div className="bg-[#0B0F18] border border-white/10 rounded-2xl p-2 space-y-2">
                  <div className="px-1 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span>{language === "ar" ? "أدوات وإجراءات سريعة" : "Quick Actions"}</span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {numberLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <motion.button
                      type="button"
                      data-sfx="success"
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => {
                        const nowWatched = toggleWatched(
                          item.id,
                          parseDurationMinutes(item.duration, isMovie)
                        );
                        toast(
                          t(
                            language,
                            nowWatched ? "markedWatchedToast" : "unmarkedWatchedToast"
                          )
                        );
                      }}
                      aria-pressed={itemWatchState.completed}
                      className={`min-h-[54px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl border text-[11px] font-semibold text-center leading-tight transition-colors cursor-pointer ${
                        itemWatchState.completed
                          ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
                          : "bg-[#07090E] hover:bg-white/5 border-white/10 text-slate-200"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="line-clamp-1">
                        {itemWatchState.completed
                          ? t(language, "watchStatusWatched")
                          : t(language, "markAsWatched")}
                      </span>
                    </motion.button>

                    <button
                      type="button"
                      data-sfx="success"
                      onClick={() => {
                        const added = toggleFavorite(item.id);
                        toast(t(language, added ? "addedFav" : "removedFav"));
                      }}
                      aria-pressed={isItemFavorite}
                      className={`min-h-[54px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl border text-[11px] font-semibold text-center leading-tight transition-colors cursor-pointer ${
                        isItemFavorite
                          ? "bg-red-600/20 border-red-500/50 text-red-400"
                          : "bg-[#07090E] hover:bg-white/5 border-white/10 text-slate-200"
                      }`}
                    >
                      <Heart className={`w-4 h-4 shrink-0 ${isItemFavorite ? "fill-current" : ""}`} />
                      <span className="line-clamp-1">{t(language, "favorites")}</span>
                    </button>

                    <button
                      type="button"
                      data-sfx="success"
                      onClick={() => {
                        setPhoneTab("notes");
                        openQuickBookmarkForm();
                      }}
                      className={`min-h-[54px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl border text-[11px] font-semibold text-center leading-tight transition-colors cursor-pointer ${
                        showBookmarkForm || episodeBookmarks.length > 0
                          ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                          : "bg-[#07090E] hover:bg-white/5 border-white/10 text-slate-200"
                      }`}
                    >
                      <BookmarkPlus className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="line-clamp-1">
                        {t(language, "bookmarkScene")}
                        {episodeBookmarks.length > 0 ? ` (${episodeBookmarks.length})` : ""}
                      </span>
                    </button>

                    {onOpenQuiz && (
                      <button
                        type="button"
                        data-sfx="deduction"
                        onClick={() => onOpenQuiz(item)}
                        className="min-h-[54px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/40 text-[11px] font-semibold text-red-200 text-center leading-tight transition-colors cursor-pointer"
                      >
                        <Brain className="w-4 h-4 shrink-0 text-red-400" />
                        <span className="line-clamp-1">{t(language, "detectiveQuiz")}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-sfx="shutter"
                      onClick={captureScreenshot}
                      disabled={isCapturing}
                      className="min-h-[54px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl bg-[#07090E] hover:bg-white/5 border border-white/10 text-[11px] font-semibold text-slate-200 text-center leading-tight transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="w-4 h-4 text-red-400 shrink-0" />
                      <span className="line-clamp-1">{t(language, "screenshot")}</span>
                    </button>

                    <button
                      type="button"
                      data-sfx="success"
                      onClick={handleCopyEpisodeLink}
                      className={`min-h-[54px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl border text-[11px] font-semibold text-center leading-tight transition-colors cursor-pointer ${
                        linkCopiedState
                          ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-400"
                          : "bg-[#07090E] hover:bg-white/5 border-white/10 text-slate-200"
                      }`}
                    >
                      {linkCopiedState ? (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <Share2 className="w-4 h-4 text-red-400 shrink-0" />
                      )}
                      <span className="line-clamp-1">{t(language, "copyLink")}</span>
                    </button>
                  </div>
                </div>

                {/* Row 3: Organized Stacked Section Switcher */}
                <div
                  className={`grid gap-1 p-1.5 bg-[#0B0F18] border border-white/10 rounded-2xl ${
                    hasSidebar ? "grid-cols-4" : "grid-cols-3"
                  }`}
                  role="tablist"
                >
                  {hasSidebar && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activePhoneTab === "playlist"}
                      data-sfx="tab"
                      onClick={() => setPhoneTab("playlist")}
                      className={`min-h-[50px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        activePhoneTab === "playlist"
                          ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                          : "text-slate-400 hover:text-white hover:bg-white/5"
                      }`}
                    >
                      <List className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-full">
                        {isMovie ? t(language, "movies") : t(language, "episodes")}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePhoneTab === "info"}
                    data-sfx="tab"
                    onClick={() => setPhoneTab("info")}
                    className={`min-h-[50px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      activePhoneTab === "info"
                        ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <Info className="w-4 h-4 shrink-0" />
                    <span className="truncate max-w-full">
                      {language === "ar" ? "التفاصيل" : "Details"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePhoneTab === "notes"}
                    data-sfx="tab"
                    onClick={() => setPhoneTab("notes")}
                    className={`min-h-[50px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      activePhoneTab === "notes"
                        ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <div className="inline-flex items-center gap-1">
                      <FileText className="w-4 h-4 shrink-0" />
                      {(episodeBookmarks.length > 0 || screenshots.length > 0) && (
                        <span className="text-[10px] font-mono opacity-90 tabular-nums">
                          {episodeBookmarks.length + screenshots.length}
                        </span>
                      )}
                    </div>
                    <span className="truncate max-w-full">
                      {language === "ar" ? "التعليقات" : "Comments"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePhoneTab === "settings"}
                    data-sfx="tab"
                    onClick={() => setPhoneTab("settings")}
                    className={`min-h-[50px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      activePhoneTab === "settings"
                        ? "bg-red-600 text-white shadow-md shadow-red-600/25"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4 shrink-0" />
                    <span className="truncate max-w-full">
                      {language === "ar" ? "الجودة" : "Quality"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Post-Episode Detective Quiz Prompt Banner */}
            {showPostEpisodeQuizBanner && onOpenQuiz && (
              <div className={`mt-4 ${phoneMode ? "mx-3" : ""} p-4 rounded-xl bg-gradient-to-r from-red-950/60 via-[#120B12] to-[#0B0F18] border border-red-500/45 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg`}>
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
            {(!phoneMode || activePhoneTab === "info") && (() => {
              const avgScore = ratingSummary?.average ?? 0;
              const voteCount = ratingSummary?.count ?? 0;
              const myRating = ratingSummary?.myRating ?? null;
              const displayedStars = hoverRating ?? myRating ?? 0;

              return (
                <div
                  className={`mt-4 ${phoneMode ? "mx-3" : ""} bg-[#0B0F18] border border-white/10 rounded-xl px-4 py-3 flex gap-3 ${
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
            {(!phoneMode || activePhoneTab === "settings") && (
            <div
              className={`${
                phoneMode
                  ? "mx-3 mt-3 bg-[#0B0F18] border border-white/10 rounded-xl p-4 space-y-4"
                  : "mt-4 bg-[#0B0F18] border border-white/10 rounded-xl p-3.5 sm:p-4 space-y-3"
              }`}
            >
              {/* Row 1: Resolution / Stream Source & Playback Speed */}
              <div
                className={
                  phoneMode
                    ? "space-y-3.5"
                    : "flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
                }
              >
                {/* Resolution / Sources Capsule */}
                <div className={phoneMode ? "space-y-1.5" : "inline-flex flex-wrap items-center gap-1 p-1 bg-[#07090E] border border-white/10 rounded-lg"}>
                  <span
                    className={
                      phoneMode
                        ? "text-xs font-semibold text-slate-300 flex items-center gap-1.5"
                        : "px-2.5 py-1 text-[11px] font-medium text-slate-400 inline-flex items-center gap-1.5 border-e border-white/10 me-0.5 shrink-0"
                    }
                  >
                    <HardDrive className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span>{t(language, "resolution")}</span>
                  </span>

                  <div
                    className={
                      phoneMode
                        ? `grid gap-1.5 p-1 bg-[#07090E] border border-white/10 rounded-xl ${
                            allQualitySources.length > 1 ||
                            (allQualitySources.length === 1 &&
                              Boolean(detectStandardQualityTier(allQualitySources[0].quality)))
                              ? "grid-cols-2 sm:grid-cols-3"
                              : "grid-cols-4"
                          }`
                        : "flex flex-wrap items-center gap-1"
                    }
                  >
                    {allQualitySources.length > 1 ||
                    (allQualitySources.length === 1 &&
                      Boolean(detectStandardQualityTier(allQualitySources[0].quality)))
                      ? allQualitySources.map((src, idx) => {
                          const isSelected = activeUrl === src.url && playerEngine === src.engine;
                          return (
                            <button
                              key={`${src.quality}-${src.engineLabel}-${idx}`}
                              type="button"
                              onClick={() => handleSelectQualityLink(src)}
                              className={`${
                                phoneMode ? "min-h-[38px] px-2.5" : "min-h-[30px] px-2.5"
                              } py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1 ${
                                isSelected
                                  ? "bg-red-600 text-white shadow-sm shadow-red-600/30"
                                  : "text-slate-300 hover:text-white hover:bg-white/5"
                              }`}
                            >
                              <span className="font-mono">{src.quality}</span>
                              {hasMixedQualityEngines && (
                                <span
                                  className={`text-[9px] font-mono px-1 rounded ${
                                    isSelected
                                      ? "bg-white/20 text-white"
                                      : "bg-white/5 text-slate-400"
                                  }`}
                                >
                                  {src.engineLabel}
                                </span>
                              )}
                            </button>
                          );
                        })
                      : RESOLUTION_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleSelectResolution(preset)}
                            className={`${
                              phoneMode ? "min-h-[38px] px-2" : "min-h-[30px] px-2.5"
                            } py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              preferredResolution === preset
                                ? "bg-red-600 text-white shadow-sm shadow-red-600/30"
                                : "text-slate-300 hover:text-white hover:bg-white/5"
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                  </div>
                </div>

                {/* Playback Speed Capsule */}
                <div className={phoneMode ? "space-y-1.5" : "inline-flex flex-wrap items-center gap-1 p-1 bg-[#07090E] border border-white/10 rounded-lg"}>
                  <span
                    className={
                      phoneMode
                        ? "text-xs font-semibold text-slate-300 flex items-center gap-1.5"
                        : "px-2.5 py-1 text-[11px] font-medium text-slate-400 inline-flex items-center gap-1.5 border-e border-white/10 me-0.5 shrink-0"
                    }
                  >
                    <Gauge className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span>{t(language, "playbackSpeed")}</span>
                  </span>

                  <div
                    className={
                      phoneMode
                        ? "grid grid-cols-5 gap-1 p-1 bg-[#07090E] border border-white/10 rounded-xl"
                        : "flex flex-wrap items-center gap-1"
                    }
                  >
                    {([0.75, 1, 1.25, 1.5, 2] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handleSpeedChange(spd)}
                        className={`${
                          phoneMode ? "min-h-[38px] px-1.5" : "min-h-[30px] px-2.5"
                        } py-1 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                          playbackSpeed === spd
                            ? "bg-red-600 text-white font-semibold shadow-sm shadow-red-600/30"
                            : "text-slate-300 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 2: Utility Actions, Downloads & Prev/Next Episode Navigation */}
              {phoneMode ? (
                <div
                  className={`grid gap-2 pt-3 border-t border-white/10 ${
                    (isDrive || isActiveMega) && activeUrl ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoadingFrame(true);
                      setFrameNonce((n) => n + 1);
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#07090E] hover:bg-white/5 border border-white/10 rounded-xl transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span className="truncate">{t(language, "retryPlayback")}</span>
                  </button>

                  {(isDrive || isActiveMega) && activeUrl && (
                    <a
                      href={isActiveMega ? getMegaViewLink(activeUrl) : getDriveViewLink(activeUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#07090E] hover:bg-white/5 border border-white/10 hover:border-white/25 rounded-xl transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span className="truncate">
                        {isActiveMega ? t(language, "openInMega") : t(language, "openInDrive")}
                      </span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {(isDrive || isActiveMega) && activeUrl && (
                      <a
                        href={isActiveMega ? getMegaViewLink(activeUrl) : getDriveViewLink(activeUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-200 hover:text-white bg-[#07090E] hover:bg-white/10 border border-white/10 hover:border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-red-400" />
                        <span>{isActiveMega ? t(language, "openInMega") : t(language, "openInDrive")}</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleCopyEpisodeLink}
                      className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        linkCopiedState
                          ? "text-emerald-400 bg-emerald-600/15 border-emerald-500/40"
                          : "text-slate-200 hover:text-white bg-[#07090E] hover:bg-white/10 border-white/10"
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
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-200 hover:text-white bg-[#07090E] hover:bg-white/10 border border-white/10 hover:border-red-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5 text-red-400" />
                        <span>
                          {t(language, "download")}{" "}
                          {dl.quality !== t(language, "download") ? `· ${dl.quality}` : ""}
                        </span>
                      </a>
                    ))}

                    <button
                      type="button"
                      data-sfx="tab"
                      onClick={handleSkipIntro}
                      className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold text-amber-200 hover:text-white bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5 text-amber-400" />
                      <span>{language === "ar" ? "تخطي الشارة (+85ث)" : "Skip Intro (+85s)"}</span>
                    </button>

                    {onNext && (
                      <button
                        type="button"
                        data-sfx="tab"
                        aria-pressed={autoNextEnabled}
                        onClick={toggleAutoNext}
                        className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          autoNextEnabled
                            ? "text-emerald-300 bg-emerald-500/15 border-emerald-400/40"
                            : "text-slate-300 bg-[#07090E] border-white/10 hover:text-white"
                        }`}
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        <span>{language === "ar" ? "تشغيل تلقائي للتالي" : "Auto-Play Next"}</span>
                      </button>
                    )}
                  </div>

                  {(onPrev || onNext) && (
                    <div className="inline-flex items-center gap-1.5 p-1 bg-[#07090E] border border-white/10 rounded-lg ms-auto shrink-0">
                      <button
                        type="button"
                        disabled={!hasPrev}
                        onClick={onPrev}
                        className="inline-flex items-center gap-1 h-7 px-3 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/5 rounded-md disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {language === "ar" ? (
                          <ChevronRight className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronLeft className="w-3.5 h-3.5" />
                        )}
                        <span>{t(language, "prevItem")}</span>
                      </button>

                      <span className="w-px h-4 bg-white/10" aria-hidden="true" />

                      <button
                        type="button"
                        disabled={!hasNext}
                        onClick={onNext}
                        className="inline-flex items-center gap-1 h-7 px-3 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/5 rounded-md disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{t(language, "nextItem")}</span>
                        {language === "ar" ? (
                          <ChevronLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            )}

            {/* Deduction Scene Timestamp Bookmarks Panel */}
            {(!phoneMode || activePhoneTab === "notes") && (
            <div className={`mt-4 ${phoneMode ? "mx-3" : "mt-5"} bg-[#0B0F18] border border-white/10 rounded-xl p-4 space-y-3`}>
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
                          className="w-full bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg ps-8 pe-2.5 py-2.5 text-base sm:text-xs font-mono text-white outline-none"
                        />
                      </div>
                    </div>

                    <input
                      ref={bookmarkLabelRef}
                      type="text"
                      value={bookmarkLabelInput}
                      onChange={(e) => setBookmarkLabelInput(e.target.value)}
                      placeholder={t(language, "bookmarkLabelPlaceholder")}
                      className="flex-1 bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg px-3 py-2.5 text-base sm:text-xs text-white placeholder:text-slate-500 outline-none"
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
                  <p className="text-[11px] text-slate-500">
                    {t(language, "driveTimestampHint")}
                  </p>
                </div>
              )}
            </div>
            )}

            {/* Personal Watch Notes & Theories Panel */}
            {(!phoneMode || activePhoneTab === "notes") && (
            <div className={`mt-4 ${phoneMode ? "mx-3" : "mt-5"} bg-[#0B0F18] border border-white/10 rounded-xl p-4`}>
              <PersonalWatchNotesPanel
                language={language}
                phoneMode={phoneMode}
                lockedEpisode={{ episode: item, collectionTitle }}
                compact
                onTimestampClick={(seconds, note) => {
                  playerViewportRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  toast(
                    `${t(language, "jumpToScene")}: ${formatTimestamp(seconds)}${
                      note.title ? ` · ${note.title}` : ""
                    }`
                  );
                }}
              />
            </div>
            )}

            {/* Episode / Movie Community Comments Panel */}
            {(!phoneMode || activePhoneTab === "notes") && (
            <div className={`mt-4 ${phoneMode ? "mx-3" : "mt-5"} bg-[#0B0F18] border border-white/10 rounded-xl p-4`}>
              <PlayerCommentsPanel
                episode={item}
                language={language}
                memberUser={memberUser}
                isMemberSigningIn={isMemberSigningIn}
                onSignInGoogle={onSignInGoogle}
                canModerate={canModerate}
              />
            </div>
            )}

            {/* Captured Screenshots Gallery Tray */}
            {(!phoneMode || activePhoneTab === "notes") && screenshots.length > 0 && (
              <div className={`mt-4 ${phoneMode ? "mx-3" : "mt-5"} bg-[#0B0F18] border border-white/10 rounded-xl p-4`}>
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

            {/* Episode Synopsis, Download Links & Metadata */}
            {(!phoneMode || activePhoneTab === "info") && (
            <div
              className={`${
                phoneMode
                  ? "mx-3 mt-3 bg-[#0B0F18] border border-white/10 rounded-xl p-4 space-y-4 text-sm"
                  : "mt-5 bg-[#0B0F18] border border-white/10 rounded-xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-sm"
              }`}
            >
              <div className={phoneMode ? "space-y-3" : "md:col-span-2 space-y-2.5"}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {phoneMode ? (
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/30 text-red-400 font-semibold">
                          {numberLabel}
                        </span>
                        {item.type && (
                          <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">
                            {translateEpisodeType(item.type, language)}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-white">
                      <Info className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{language === "ar" ? "تفاصيل القصة" : "Episode Synopsis"}</span>
                    </div>
                  )}
                </div>

                {item.description && (
                  <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">{item.description}</p>
                )}

                {phoneMode && downloadLinks.length > 0 && (
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <span className="text-[11px] font-semibold text-slate-400 block">
                      {t(language, "download")}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {downloadLinks.map((dl, idx) => (
                        <a
                          key={`mob-dl-${dl.quality}-${idx}`}
                          href={dl.url}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#07090E] hover:bg-white/5 border border-white/12 rounded-xl transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          <span>
                            {t(language, "download")}{" "}
                            {dl.quality !== t(language, "download") ? `· ${dl.quality}` : ""}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`grid gap-2 content-start ${
                  phoneMode
                    ? "grid-cols-2 pt-3 border-t border-white/10"
                    : "grid-cols-2 md:grid-cols-1 lg:grid-cols-2"
                }`}
              >
                {item.arc && (
                  <div className="bg-[#07090E] border border-white/10 rounded-lg px-3 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] text-slate-400 truncate">
                      {language === "ar" ? "الأرك / القسم" : "Arc"}
                    </span>
                    <span className="text-xs text-slate-100 font-medium truncate">{item.arc}</span>
                  </div>
                )}
                {item.releaseDate && (
                  <div className="bg-[#07090E] border border-white/10 rounded-lg px-3 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] text-slate-400 truncate">
                      {t(language, "releaseDate")}
                    </span>
                    <span className="text-xs text-slate-100 font-mono tabular-nums truncate">
                      {item.releaseDate}
                    </span>
                  </div>
                )}
                {item.staff && (
                  <div className="bg-[#07090E] border border-white/10 rounded-lg px-3 py-2 flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] text-slate-400 truncate">{t(language, "staff")}</span>
                    <span className="text-xs text-slate-100 truncate">{item.staff}</span>
                  </div>
                )}
                <div className="bg-[#07090E] border border-white/10 rounded-lg px-3 py-2 flex flex-col gap-0.5 min-w-0">
                  <span className="text-[10px] text-slate-400 truncate">
                    {language === "ar" ? "المصدر" : "Stream Engine"}
                  </span>
                  <span className="text-xs text-red-400 font-medium inline-flex items-center gap-1 truncate">
                    {isActiveMega ? (
                      <Cloud className="w-3 h-3 shrink-0" />
                    ) : (
                      <HardDrive className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate">
                      {isActiveMega ? t(language, "playerMega") : t(language, "playerDrive")}
                    </span>
                  </span>
                </div>
              </div>
            </div>
            )}
          </div>

          {/* Adjacent Episode Navigation Panel (Sidebar next to Player or Tabbed in Phone Mode) */}
          {hasSidebar && (!phoneMode || activePhoneTab === "playlist") && (
            <aside
              className={`bg-[#0B0F18] border border-white/10 rounded-xl overflow-hidden flex flex-col ${
                phoneMode ? "mx-3 mt-3 max-h-[54dvh]" : "lg:col-span-4 xl:col-span-3 h-[460px] lg:h-[640px]"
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
                  const epState = getEpisodeWatchState(ep, watchedSet, progressMap);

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
                          {epState.progressPct > 0 && (
                            <div className="absolute bottom-0 inset-x-0 h-1 bg-black/60">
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
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-bold tabular-nums inline-flex items-center gap-1.5 ${
                              isActive ? "text-red-400" : "text-slate-200 group-hover:text-white"
                            }`}
                          >
                            <span>{epNumText}</span>
                            <AnimatePresence mode="wait" initial={false}>
                              {epState.completed && (
                                <motion.span
                                  key="pl-done"
                                  initial={prefersReduced ? false : { scale: 0.65, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  exit={prefersReduced ? { opacity: 0 } : { scale: 0.75, opacity: 0 }}
                                  transition={{ type: "spring", stiffness: 420, damping: 24 }}
                                  className="inline-flex shrink-0"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                </motion.span>
                              )}
                            </AnimatePresence>
                            {!epState.completed && epState.progressPct > 0 && (
                              <span className="text-[10px] font-mono text-red-400 tabular-nums">
                                {epState.progressPct}%
                              </span>
                            )}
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

  if (typeof document !== "undefined") {
    return createPortal(playerNode, document.body);
  }
  return playerNode;
}
