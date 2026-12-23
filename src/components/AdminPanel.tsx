import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  Show,
  Episode,
  NewsItem,
  MediaLink,
  PlatformConfig,
  AnnouncementTone,
  AccentTheme,
  RoomTabKey,
  AdminSecurityOverview,
  ImageLibraryItem,
  TriviaDifficulty,
  TriviaQuestion,
  CharacterAffiliation,
  CharacterNotableEpisode,
  ConanCharacter,
  CommunityStatsSummary,
  EpisodeRatingsMap,
} from "../types";
import {
  QUALITY_TIER_OPTIONS,
  QualityTierKey,
  detectStandardQualityTier,
  extractDriveFileId,
  extractMegaUrlInfo,
  getMediaSourceKind,
  getQualitySortRank,
  isDirectVideoUrl,
  isGoogleDriveFolderUrl,
  isGoogleDriveUrl,
  isMegaUrl,
  normalizeDriveUrl,
  resolveImageKey,
} from "../utils";
import { EXPLICIT_IMAGES } from "../lib/initialData";
import AdminMoqtadaTab from "./AdminMoqtadaTab";
import AdminCommentsTab from "./AdminCommentsTab";
import AdminStatsCenter from "./AdminStatsCenter";
import {
  formatBytes,
  hasMoqtadaServerWriteAccess,
  saveLocalMoqtadaFile,
  uploadFileToMoqtadaServer,
} from "../lib/moqtadaStorage";
import {
  Shield,
  ShieldCheck,
  X,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Upload,
  Link as LinkIcon,
  CheckCircle2,
  Film,
  Clock,
  Calendar,
  FileText,
  AlertTriangle,
  Key,
  KeyRound,
  Search,
  Layers,
  HardDrive,
  Download,
  Sliders,
  RefreshCw,
  Mail,
  LogOut,
  Copy,
  Image as ImageIcon,
  Newspaper,
  Brain,
  Users,
  Sparkles,
  BarChart3,
  Star,
  Smartphone,
  Monitor,
  Tv,
  Cloud,
  Send,
  Unlink,
  Palette,
  Megaphone,
  LayoutGrid,
  RotateCcw,
  ShieldAlert,
  Info,
  MessageSquare,
} from "lucide-react";
import { User } from "firebase/auth";
import { CatalogCloudStatus } from "../store";
import {
  CatalogStaffRecord,
  grantCatalogStaffMember,
  listCatalogStaffMembers,
  revokeCatalogStaffMember,
} from "../lib/firestoreCatalog";
import {
  connectGmailAlerts,
  disconnectGmailAlerts,
  getGmailAccessToken,
} from "../lib/auth";
import {
  broadcastEpisodesViaGmail,
  fetchGmailSubscribersPreview,
  GmailSubscribersPreview,
  toGmailEpisodePayload,
} from "../lib/gmail";

function compressImageDataUrl(dataUrl: string, maxChars = 190000): Promise<string> {
  if (!dataUrl.startsWith("data:image/") || dataUrl.length <= maxChars) {
    return Promise.resolve(dataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 900;
        let width = img.naturalWidth || img.width || 800;
        let height = img.naturalHeight || img.height || 600;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let compressed = canvas.toDataURL("image/jpeg", 0.82);
        if (compressed.length > maxChars) {
          compressed = canvas.toDataURL("image/jpeg", 0.65);
        }
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

interface AdminPanelProps {
  mode: "admin" | "moderator";
  roomToken?: string | null;
  shows: Show[];
  news: NewsItem[];
  imageLibrary: ImageLibraryItem[];
  platformConfig: PlatformConfig;
  initialOneTimeCode?: string | null;
  onUpdatePlatformConfig: (partial: Partial<PlatformConfig>) => void;
  onAddLibraryImage: (payload: {
    key: string;
    label: string;
    url: string;
  }) => Promise<{ ok: boolean; error?: string; image?: ImageLibraryItem }>;
  onUpdateLibraryImage: (
    key: string,
    payload: { label: string; url: string }
  ) => Promise<{ ok: boolean; error?: string; image?: ImageLibraryItem }>;
  onDeleteLibraryImage: (key: string) => Promise<{ ok: boolean; error?: string }>;
  onFetchSecurityOverview: () => Promise<AdminSecurityOverview | null>;
  onUpdateRotationConfig: (payload: {
    recipientEmail: string;
    rotationIntervalMinutes: number;
    autoRotateEnabled: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onTriggerCodeRotation: () => Promise<{
    ok: boolean;
    error?: string;
    emailSent?: boolean;
    emailStatus?: string;
    emailError?: string | null;
    recipientEmail?: string;
    lastRotatedAt?: number;
    nextRotationAt?: number;
    generatedCodePreview?: string | null;
  }>;
  onChangeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLogoutRoom: () => void;
  onClose: () => void;
  onAddEpisode: (showId: string, episodeData: Omit<Episode, "id">) => Promise<any>;
  onUpdateEpisode: (episodeId: string, updatedData: Partial<Episode>) => Promise<void>;
  onDeleteEpisode: (episodeId: string) => Promise<void | { ok: boolean; error?: string }>;
  onToggleStatus: (episodeId: string) => Promise<void>;
  onReorderEpisodes: (showId: string, episodeId: string, direction: "up" | "down") => Promise<void>;
  onAddNews: (newsData: Omit<NewsItem, "id">) => Promise<NewsItem>;
  onUpdateNews: (newsId: string, updatedData: Partial<NewsItem>) => Promise<void>;
  onDeleteNews: (newsId: string) => Promise<void>;
  triviaQuestions: TriviaQuestion[];
  onAddTriviaQuestion: (payload: {
    questionAr: string;
    questionEn: string;
    optionsAr: string[];
    optionsEn: string[];
    correctIndex: number;
    explanationAr?: string;
    explanationEn?: string;
    difficulty: TriviaDifficulty;
    episodeId?: string;
    isActive: boolean;
  }) => Promise<{ ok: boolean; error?: string; question?: TriviaQuestion }>;
  onUpdateTriviaQuestion: (
    id: string,
    payload: {
      questionAr: string;
      questionEn: string;
      optionsAr: string[];
      optionsEn: string[];
      correctIndex: number;
      explanationAr?: string;
      explanationEn?: string;
      difficulty: TriviaDifficulty;
      episodeId?: string;
      isActive: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string; question?: TriviaQuestion }>;
  onDeleteTriviaQuestion: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleTriviaQuestionActive: (q: TriviaQuestion) => Promise<{ ok: boolean; error?: string }>;
  characters: ConanCharacter[];
  onAddCharacter: (
    payload: Omit<ConanCharacter, "id">
  ) => Promise<{ ok: boolean; error?: string; character?: ConanCharacter }>;
  onUpdateCharacter: (
    id: string,
    payload: Omit<ConanCharacter, "id">
  ) => Promise<{ ok: boolean; error?: string; character?: ConanCharacter }>;
  onDeleteCharacter: (id: string) => Promise<{ ok: boolean; error?: string }>;
  communityStats: CommunityStatsSummary | null;
  onRefreshCommunityStats: () => Promise<CommunityStatsSummary | null>;
  episodeRatings: EpisodeRatingsMap;
  catalogCloudStatus?: CatalogCloudStatus;
  onSyncCatalogNow?: () => Promise<{ ok: boolean; error?: string }>;
  memberUser?: User | null;
  isMemberSigningIn?: boolean;
  onSignInGoogle?: () => Promise<boolean>;
}

const CHARACTER_AFFILIATION_OPTIONS: Array<{
  value: CharacterAffiliation;
  labelAr: string;
  labelEn: string;
}> = [
  { value: "detective", labelAr: "المحققون والحلفاء", labelEn: "Detectives & Allies" },
  { value: "police_fbi", labelAr: "الشرطة والمخابرات", labelEn: "Police & Intelligence" },
  { value: "black_org", labelAr: "المنظمة السوداء", labelEn: "Black Organization" },
  { value: "rivals_allies", labelAr: "اللصوص والمنافسون", labelEn: "Phantom Thieves & Rivals" },
];

const CHARACTER_COLOR_PRESETS = [
  "#dc2626",
  "#2563eb",
  "#9333ea",
  "#e11d48",
  "#0d9488",
  "#0284c7",
  "#be123c",
  "#d97706",
  "#475569",
  "#991b1b",
];

const INTERVAL_OPTIONS = [
  { value: 15, label: "كل 15 دقيقة" },
  { value: 60, label: "كل ساعة (60 دقيقة)" },
  { value: 360, label: "كل 6 ساعات" },
  { value: 720, label: "كل 12 ساعة" },
  { value: 1440, label: "كل 24 ساعة (يومي)" },
  { value: 10080, label: "كل 7 أيام (أسبوعي)" },
];

export default function AdminPanel({
  mode,
  roomToken,
  shows,
  news,
  imageLibrary,
  platformConfig,
  initialOneTimeCode,
  onUpdatePlatformConfig,
  onAddLibraryImage,
  onUpdateLibraryImage,
  onDeleteLibraryImage,
  onFetchSecurityOverview,
  onUpdateRotationConfig,
  onTriggerCodeRotation,
  onChangeAdminPassword,
  onLogoutRoom,
  onClose,
  onAddEpisode,
  onUpdateEpisode,
  onDeleteEpisode,
  onToggleStatus,
  onReorderEpisodes,
  onAddNews,
  onUpdateNews,
  onDeleteNews,
  triviaQuestions,
  onAddTriviaQuestion,
  onUpdateTriviaQuestion,
  onDeleteTriviaQuestion,
  onToggleTriviaQuestionActive,
  characters,
  onAddCharacter,
  onUpdateCharacter,
  onDeleteCharacter,
  communityStats,
  onRefreshCommunityStats,
  episodeRatings,
  catalogCloudStatus,
  onSyncCatalogNow,
  memberUser,
  isMemberSigningIn,
  onSignInGoogle,
}: AdminPanelProps) {
  const isAdmin = mode === "admin";
  const initialRoomTab: RoomTabKey = (() => {
    if (initialOneTimeCode && isAdmin) return "settings";
    const configured = platformConfig.defaultRoomTab || "list";
    if (!isAdmin && configured === "settings") return "list";
    return configured;
  })();
  const [activeTab, setActiveTab] = useState<RoomTabKey>(initialRoomTab);
  const [commentsCount, setCommentsCount] = useState<number | null>(null);
  const [moqtadaTargetEpisodeId, setMoqtadaTargetEpisodeId] = useState<string>("");
  const moqtadaDeviceInputRef = useRef<HTMLInputElement | null>(null);
  const [moqtadaDeviceFile, setMoqtadaDeviceFile] = useState<File | null>(null);
  const [moqtadaDeviceTarget, setMoqtadaDeviceTarget] = useState<"server" | "local">("server");
  const [moqtadaDeviceUploadPct, setMoqtadaDeviceUploadPct] = useState<number>(0);
  const [roomDensity, setRoomDensity] = useState<"comfortable" | "compact">(() => {
    try {
      return localStorage.getItem("conan_room_density") === "compact" ? "compact" : "comfortable";
    } catch {
      return "comfortable";
    }
  });
  const [roomAccent, setRoomAccent] = useState<AccentTheme>(() => {
    try {
      const saved = localStorage.getItem("conan_room_accent");
      if (saved === "cobalt" || saved === "amber" || saved === "emerald" || saved === "crimson") {
        return saved;
      }
    } catch {
      /* ignore */
    }
    return isAdmin ? "crimson" : "amber";
  });
  const [isRefreshingUsersStats, setIsRefreshingUsersStats] = useState(false);
  const [isManualCloudSyncing, setIsManualCloudSyncing] = useState(false);
  const [staffRecords, setStaffRecords] = useState<CatalogStaffRecord[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(false);
  const [newStaffUid, setNewStaffUid] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<"moderator" | "admin">("moderator");
  const [newStaffLabel, setNewStaffLabel] = useState("");
  const [isSavingStaff, setIsSavingStaff] = useState(false);

  const [editingEpisodeId, setEditingEpisodeId] = useState<string | null>(null);
  const [selectedShowId, setSelectedShowId] = useState<string>(
    shows.find((s) => s.id === "conan-episodes")?.id || shows[0]?.id || "conan-episodes"
  );
  const [seasonNumber, setSeasonNumber] = useState<number>(29);
  const [episodeNumber, setEpisodeNumber] = useState<number | string>("");
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [arc, setArc] = useState<string>("");
  const [coverType, setCoverType] = useState<"key" | "file" | "explicit">("key");
  const [coverImageUrl, setCoverImageUrl] = useState<string>("");
  const [driveUrl, setDriveUrl] = useState<string>("");
  const [megaUrl, setMegaUrl] = useState<string>("");
  const [qualitySlotUrls, setQualitySlotUrls] = useState<Record<QualityTierKey, string>>({
    "1080p": "",
    "720p": "",
    "480p": "",
    "360p": "",
  });
  const [extraWatchLinks, setExtraWatchLinks] = useState<MediaLink[]>([]);
  const [downloadLinks, setDownloadLinks] = useState<MediaLink[]>([]);
  const [duration, setDuration] = useState<string>("24:00");
  const [releaseDate, setReleaseDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [status, setStatus] = useState<"published" | "draft">("published");
  const [adminNotes, setAdminNotes] = useState<string>("");
  const [staff, setStaff] = useState<string>("ترجمة: فريق موثاري");
  const [type, setType] = useState<string>("manga");

  // List Filter States
  const [listSearch, setListSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");

  // Platform Settings & Customization States
  const [heroTitleAr, setHeroTitleAr] = useState(platformConfig.heroTitleAr);
  const [heroTitleEn, setHeroTitleEn] = useState(platformConfig.heroTitleEn);
  const [heroDescAr, setHeroDescAr] = useState(platformConfig.heroDescAr);
  const [heroDescEn, setHeroDescEn] = useState(platformConfig.heroDescEn);
  const [heroImage, setHeroImage] = useState(platformConfig.heroImage);
  const [brandNameAr, setBrandNameAr] = useState(platformConfig.brandNameAr || "المتحري الصغير · Mothari");
  const [brandNameEn, setBrandNameEn] = useState(platformConfig.brandNameEn || "Little Detective · Mothari");
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(platformConfig.accentTheme || "crimson");
  const [telegramUrl, setTelegramUrl] = useState(platformConfig.telegramUrl || "https://t.me/detective1196");
  const [announcementEnabled, setAnnouncementEnabled] = useState(Boolean(platformConfig.announcementEnabled));
  const [announcementTextAr, setAnnouncementTextAr] = useState(platformConfig.announcementTextAr || "");
  const [announcementTextEn, setAnnouncementTextEn] = useState(platformConfig.announcementTextEn || "");
  const [announcementTone, setAnnouncementTone] = useState<AnnouncementTone>(
    platformConfig.announcementTone || "crimson"
  );
  const [announcementLink, setAnnouncementLink] = useState(platformConfig.announcementLink || "");
  const [showHeroSection, setShowHeroSection] = useState(platformConfig.showHeroSection !== false);
  const [showMetricsStrip, setShowMetricsStrip] = useState(platformConfig.showMetricsStrip !== false);
  const [showCharactersShowcase, setShowCharactersShowcase] = useState(
    platformConfig.showCharactersShowcase !== false
  );
  const [showNewsStrip, setShowNewsStrip] = useState(platformConfig.showNewsStrip !== false);
  const [showAgasaButton, setShowAgasaButton] = useState(platformConfig.showAgasaButton !== false);
  const [showQuizButton, setShowQuizButton] = useState(platformConfig.showQuizButton !== false);
  const [showFooterToggle, setShowFooterToggle] = useState(platformConfig.showFooterToggle !== false);
  const [showConanWorksHub, setShowConanWorksHub] = useState(
    platformConfig.showConanWorksHub !== false
  );
  const [conanWorkTitleAr, setConanWorkTitleAr] = useState(
    platformConfig.conanWorkTitleAr || "أنمي كونان"
  );
  const [conanWorkTitleEn, setConanWorkTitleEn] = useState(
    platformConfig.conanWorkTitleEn || "Detective Conan Anime"
  );
  const [conanWorkDescAr, setConanWorkDescAr] = useState(
    platformConfig.conanWorkDescAr ||
      "السلسلة الأساسية الكاملة للمحقق كونان — رحلة شينتشي كودو في حل أخطر القضايا ومواجهة المنظمة السوداء. ادخل الآن لتصفح جميع الحلقات، المواسم، والأركات المختارة."
  );
  const [conanWorkDescEn, setConanWorkDescEn] = useState(
    platformConfig.conanWorkDescEn ||
      "The complete flagship Detective Conan anime series following Shinichi Kudo as he solves intricate mysteries and confronts the Black Organization."
  );
  const [conanWorkPoster, setConanWorkPoster] = useState(
    platformConfig.conanWorkPoster || "/assets/aistudio/image_4d22f24a.png"
  );
  const [conanWorkYearsAr, setConanWorkYearsAr] = useState(
    platformConfig.conanWorkYearsAr || "1996 – مستمر"
  );
  const [conanWorkYearsEn, setConanWorkYearsEn] = useState(
    platformConfig.conanWorkYearsEn || "1996 – Ongoing"
  );
  const [moviesBgLeft, setMoviesBgLeft] = useState(
    platformConfig.moviesBgLeft || "/assets/aistudio/image_901b8024.png"
  );
  const [moviesBgRight, setMoviesBgRight] = useState(
    platformConfig.moviesBgRight || "/assets/aistudio/image_11a6cccc.png"
  );
  const [roomBgImage, setRoomBgImage] = useState(platformConfig.roomBgImage || "");
  const [visualPickerTarget, setVisualPickerTarget] = useState<
    "heroImage" | "moviesBgLeft" | "moviesBgRight" | "roomBgImage"
  >("roomBgImage");
  const [visualPickerSource, setVisualPickerSource] = useState<"site" | "characters">("site");
  const [staffNoteAr, setStaffNoteAr] = useState(platformConfig.staffNoteAr || "");
  const [defaultRoomTab, setDefaultRoomTab] = useState<RoomTabKey>(platformConfig.defaultRoomTab || "list");
  const [maintenanceMode, setMaintenanceMode] = useState(Boolean(platformConfig.maintenanceMode));
  const [maintenanceMessageAr, setMaintenanceMessageAr] = useState(
    platformConfig.maintenanceMessageAr || ""
  );
  const [maintenanceMessageEn, setMaintenanceMessageEn] = useState(
    platformConfig.maintenanceMessageEn || ""
  );

  const [securityOverview, setSecurityOverview] = useState<AdminSecurityOverview | null>(null);
  const [recipientEmail, setRecipientEmail] = useState("wacs25732@gmail.com");
  const [rotationIntervalMinutes, setRotationIntervalMinutes] = useState(1440);
  const [autoRotateEnabled, setAutoRotateEnabled] = useState(true);
  const [oneTimeRotatedCode, setOneTimeRotatedCode] = useState<string | null>(
    initialOneTimeCode || null
  );
  const [isRotatingNow, setIsRotatingNow] = useState(false);

  const [currentAdminPassword, setCurrentAdminPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "episode" | "character" | "news" | "trivia" | "image";
    id: string;
    title: string;
    detail?: string;
  } | null>(null);
  const [isDeletingConfirm, setIsDeletingConfirm] = useState(false);

  // Gmail Subscriber Notification Broadcast States
  const [gmailConnectedEmail, setGmailConnectedEmail] = useState<string | null>(
    () => getGmailAccessToken().email
  );
  const [gmailConnected, setGmailConnected] = useState<boolean>(
    () => Boolean(getGmailAccessToken().token)
  );
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [broadcastCandidate, setBroadcastCandidate] = useState<Episode | null>(null);
  const [broadcastPreview, setBroadcastPreview] = useState<GmailSubscribersPreview | null>(null);
  const [isLoadingBroadcastPreview, setIsLoadingBroadcastPreview] = useState(false);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);

  // Moderator & Admin Image Library States
  const [editingImageKey, setEditingImageKey] = useState<string | null>(null);
  const [libImageKey, setLibImageKey] = useState("");
  const [libImageLabel, setLibImageLabel] = useState("");
  const [libImageUrl, setLibImageUrl] = useState("");
  const [isSavingImage, setIsSavingImage] = useState(false);

  // News Room Editor States
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState("");
  const [newsContent, setNewsContent] = useState("");
  const [newsImage, setNewsImage] = useState("");
  const [newsDate, setNewsDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [isSavingNews, setIsSavingNews] = useState(false);

  // Trivia Quiz Questions Editor States (Moderators & Admins)
  const [editingTriviaId, setEditingTriviaId] = useState<string | null>(null);
  const [triviaQuestionAr, setTriviaQuestionAr] = useState("");
  const [triviaQuestionEn, setTriviaQuestionEn] = useState("");
  const [triviaOptionsAr, setTriviaOptionsAr] = useState<string[]>(["", "", "", ""]);
  const [triviaOptionsEn, setTriviaOptionsEn] = useState<string[]>(["", "", "", ""]);
  const [triviaCorrectIndex, setTriviaCorrectIndex] = useState<number>(0);
  const [triviaExplanationAr, setTriviaExplanationAr] = useState("");
  const [triviaExplanationEn, setTriviaExplanationEn] = useState("");
  const [triviaDifficulty, setTriviaDifficulty] = useState<TriviaDifficulty>("medium");
  const [triviaEpisodeId, setTriviaEpisodeId] = useState<string>("");
  const [triviaIsActive, setTriviaIsActive] = useState<boolean>(true);
  const [triviaSearch, setTriviaSearch] = useState<string>("");
  const [triviaDifficultyFilter, setTriviaDifficultyFilter] = useState<"all" | TriviaDifficulty>("all");
  const [isSavingTrivia, setIsSavingTrivia] = useState(false);

  // Characters Management Room States (Moderators & Admins)
  const [editingCharId, setEditingCharId] = useState<string | null>(null);
  const [charNameAr, setCharNameAr] = useState("");
  const [charNameEn, setCharNameEn] = useState("");
  const [charAliasAr, setCharAliasAr] = useState("");
  const [charAliasEn, setCharAliasEn] = useState("");
  const [charRoleAr, setCharRoleAr] = useState("");
  const [charRoleEn, setCharRoleEn] = useState("");
  const [charAffiliation, setCharAffiliation] = useState<CharacterAffiliation>("detective");
  const [charFirstAppAr, setCharFirstAppAr] = useState("");
  const [charFirstAppEn, setCharFirstAppEn] = useState("");
  const [charBioAr, setCharBioAr] = useState("");
  const [charBioEn, setCharBioEn] = useState("");
  const [charTraitsArText, setCharTraitsArText] = useState("");
  const [charTraitsEnText, setCharTraitsEnText] = useState("");
  const [charPortraitImage, setCharPortraitImage] = useState("");
  const [charPortraitMode, setCharPortraitMode] = useState<"key" | "explicit" | "file">("key");
  const [charPortraitVariant, setCharPortraitVariant] = useState<"studio" | "cinematic">("cinematic");
  const [charAccentColor, setCharAccentColor] = useState("#dc2626");
  const [charFeatured, setCharFeatured] = useState(false);
  const [charNotableEpisodes, setCharNotableEpisodes] = useState<CharacterNotableEpisode[]>([]);
  const [charSearch, setCharSearch] = useState("");
  const [charAffiliationFilter, setCharAffiliationFilter] = useState<"all" | CharacterAffiliation>("all");
  const [isSavingChar, setIsSavingChar] = useState(false);

  const detectedDriveId = useMemo(() => extractDriveFileId(driveUrl), [driveUrl]);
  const detectedMegaInfo = useMemo(() => extractMegaUrlInfo(megaUrl), [megaUrl]);
  const libPreviewResolved = useMemo(
    () => resolveImageKey(libImageUrl, imageLibrary),
    [libImageUrl, imageLibrary]
  );
  const newsPreviewResolved = useMemo(
    () => resolveImageKey(newsImage, imageLibrary),
    [newsImage, imageLibrary]
  );
  const charPortraitResolved = useMemo(
    () => resolveImageKey(charPortraitImage, imageLibrary),
    [charPortraitImage, imageLibrary]
  );

  const showToast = (message: string, toastType: "success" | "error" = "success") => {
    setFeedback({ message, type: toastType });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleConnectAdminGmail = async (): Promise<boolean> => {
    setIsConnectingGmail(true);
    try {
      const res = await connectGmailAlerts();
      setGmailConnected(Boolean(res.accessToken));
      setGmailConnectedEmail(res.email || "");
      showToast(`تم ربط حساب Gmail (${res.email}) لإرسال إشعارات الحلقات للمشتركين.`);
      return true;
    } catch (err: any) {
      showToast(err?.message || "تعذر ربط حساب Gmail.", "error");
      return false;
    } finally {
      setIsConnectingGmail(false);
    }
  };

  const handleDisconnectAdminGmail = () => {
    disconnectGmailAlerts();
    setGmailConnected(false);
    setGmailConnectedEmail(null);
    showToast("تم فصل ربط Gmail مؤقتاً.");
  };

  const handleOpenBroadcastConfirm = async (ep: Episode) => {
    let { token } = getGmailAccessToken();
    if (!token) {
      const ok = await handleConnectAdminGmail();
      if (!ok) return;
      token = getGmailAccessToken().token;
    }
    if (!token) return;
    if (!roomToken) {
      showToast("يرجى تسجيل الدخول لغرفة الإدارة أو المشرف.", "error");
      return;
    }

    setBroadcastCandidate(ep);
    setBroadcastPreview(null);
    setIsLoadingBroadcastPreview(true);
    try {
      const preview = await fetchGmailSubscribersPreview({
        roomToken,
        episodes: [toGmailEpisodePayload(ep)],
      });
      setBroadcastPreview(preview);
    } catch (err: any) {
      showToast(err?.message || "تعذر تحميل قائمة المشتركين.", "error");
      setBroadcastCandidate(null);
    } finally {
      setIsLoadingBroadcastPreview(false);
    }
  };

  const handleConfirmSendGmailBroadcast = async () => {
    if (!broadcastCandidate || !roomToken) return;
    const { token } = getGmailAccessToken();
    if (!token) {
      setBroadcastCandidate(null);
      setGmailConnected(false);
      showToast("انتهت جلسة Gmail، يرجى إعادة الربط.", "error");
      return;
    }

    setIsSendingBroadcast(true);
    try {
      const result = await broadcastEpisodesViaGmail({
        gmailToken: token,
        roomToken,
        episodes: [toGmailEpisodePayload(broadcastCandidate)],
      });
      setBroadcastCandidate(null);
      setBroadcastPreview(null);
      if (result.sentCount > 0) {
        showToast(
          `تم إرسال إشعار Gmail بنجاح إلى ${result.sentCount} مشترك${
            result.failedCount > 0 ? ` (تعذر ${result.failedCount})` : ""
          }.`
        );
      } else if (result.totalSubscribers === 0) {
        showToast("لا يوجد مشتركين مفعّلين في قائمة التنبيهات البريدية بعد.", "error");
      } else {
        showToast("لا يوجد مشتركين مطابقين لنوع هذا الإصدار حالياً.", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ أثناء إرسال إشعارات Gmail.", "error");
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const loadSecurityOverview = useCallback(async () => {
    if (!isAdmin) return;
    const data = await onFetchSecurityOverview();
    if (data) {
      setSecurityOverview(data);
      setRecipientEmail(data.recipientEmail);
      setRotationIntervalMinutes(data.rotationIntervalMinutes);
      setAutoRotateEnabled(data.autoRotateEnabled);
    }
  }, [isAdmin, onFetchSecurityOverview]);

  useEffect(() => {
    if (isAdmin && activeTab === "settings") {
      void loadSecurityOverview();
    }
  }, [isAdmin, activeTab, loadSecurityOverview]);

  useEffect(() => {
    if (activeTab === "users_stats") {
      setIsRefreshingUsersStats(true);
      void onRefreshCommunityStats().finally(() => setIsRefreshingUsersStats(false));
    }
  }, [activeTab, onRefreshCommunityStats]);

  const handleCollectionChange = (showId: string) => {
    setSelectedShowId(showId);
    if (showId === "conan-movies") {
      setType("movie");
      setSeasonNumber(1);
      if (duration === "24:00") setDuration("110:00");
    } else {
      if (type === "movie") setType("manga");
      if (duration === "110:00") setDuration("24:00");
    }
  };

  const handleEditClick = (ep: Episode, showId: string) => {
    setEditingEpisodeId(ep.id);
    setSelectedShowId(showId);
    setSeasonNumber(ep.seasonNumber || 1);
    setEpisodeNumber(ep.episodeNumber);
    setTitle(ep.title || "");
    setDescription(ep.description || "");
    setArc(ep.arc || "");
    setCoverImageUrl(ep.coverImage || "");
    setCoverType("key");

    const rawWatchSources = [
      ...(ep.watchLinks || []),
      ...(ep.link ? [{ quality: isMegaUrl(ep.link) ? "MEGA" : isDirectVideoUrl(ep.link) ? "MP4" : "Google Drive", url: ep.link }] : []),
    ].filter((w) => w && typeof w.url === "string" && w.url.trim());

    const nextSlots: Record<QualityTierKey, string> = {
      "1080p": "",
      "720p": "",
      "480p": "",
      "360p": "",
    };
    const seen = new Set<string>();
    let firstDrive = "";
    let firstMega = "";
    const additionalWatch: MediaLink[] = [];

    for (const w of rawWatchSources) {
      const rawUrl = w.url.trim();
      const normUrl = isGoogleDriveUrl(rawUrl) ? normalizeDriveUrl(rawUrl) : rawUrl;
      if (!rawUrl || seen.has(normUrl)) continue;
      if (!isGoogleDriveUrl(rawUrl) && !isMegaUrl(rawUrl) && !isDirectVideoUrl(rawUrl)) continue;
      seen.add(normUrl);

      const tier = detectStandardQualityTier(w.quality || "");
      if (tier && !nextSlots[tier]) {
        nextSlots[tier] = rawUrl;
        continue;
      }

      if (isGoogleDriveUrl(rawUrl) && !firstDrive && !tier) {
        firstDrive = rawUrl;
        continue;
      }
      if (isMegaUrl(rawUrl) && !firstMega && !tier) {
        firstMega = rawUrl;
        continue;
      }
      additionalWatch.push({ quality: w.quality || (isMegaUrl(rawUrl) ? "MEGA" : isDirectVideoUrl(rawUrl) ? "MP4" : "Google Drive"), url: rawUrl });
    }

    setQualitySlotUrls(nextSlots);
    setDriveUrl(firstDrive);
    setMegaUrl(firstMega);
    setExtraWatchLinks(additionalWatch);
    setDownloadLinks(ep.downloadLinks || []);

    setDuration(ep.duration || "24:00");
    setReleaseDate(ep.releaseDate || new Date().toISOString().split("T")[0]);
    setStatus(ep.status || "published");
    setAdminNotes(ep.adminNotes || "");
    setStaff(ep.staff || "");
    setType(ep.type || (showId === "conan-movies" ? "movie" : "manga"));
    setActiveTab("form");
  };

  const handleResetForm = () => {
    setEditingEpisodeId(null);
    setEpisodeNumber("");
    setTitle("");
    setDescription("");
    setArc("");
    setCoverImageUrl("");
    setCoverType("key");
    setDriveUrl("");
    setMegaUrl("");
    setQualitySlotUrls({ "1080p": "", "720p": "", "480p": "", "360p": "" });
    setExtraWatchLinks([]);
    setDownloadLinks([]);
    setDuration(selectedShowId === "conan-movies" ? "110:00" : "24:00");
    setReleaseDate(new Date().toISOString().split("T")[0]);
    setStatus("published");
    setAdminNotes("");
    setStaff("ترجمة: فريق موثاري");
    setType(selectedShowId === "conan-movies" ? "movie" : "manga");
    setMoqtadaDeviceFile(null);
    setMoqtadaDeviceUploadPct(0);
    if (moqtadaDeviceInputRef.current) moqtadaDeviceInputRef.current.value = "";
  };

  const handleCoverFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      if (typeof event.target?.result === "string") {
        const compressed = await compressImageDataUrl(event.target.result);
        setCoverImageUrl(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLibraryFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      if (typeof event.target?.result === "string") {
        const compressed = await compressImageDataUrl(event.target.result);
        setLibImageUrl(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetImageForm = () => {
    setEditingImageKey(null);
    setLibImageKey("");
    setLibImageLabel("");
    setLibImageUrl("");
  };

  const resetNewsForm = () => {
    setEditingNewsId(null);
    setNewsTitle("");
    setNewsContent("");
    setNewsImage("");
    setNewsDate(new Date().toISOString().split("T")[0]);
  };

  const handleNewsFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      if (typeof event.target?.result === "string") {
        const compressed = await compressImageDataUrl(event.target.result);
        setNewsImage(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsContent.trim()) {
      showToast("يرجى إدخال عنوان الخبر وتفاصيله.", "error");
      return;
    }

    setIsSavingNews(true);
    try {
      const payload = {
        title: newsTitle.trim(),
        content: newsContent.trim(),
        image: newsImage.trim(),
        date: newsDate || new Date().toISOString().split("T")[0],
      };

      if (editingNewsId) {
        await onUpdateNews(editingNewsId, payload);
        showToast("تم تحديث الخبر في غرفة الأخبار بنجاح.");
      } else {
        await onAddNews(payload);
        showToast("تم نشر الخبر في غرفة الأخبار بنجاح.");
      }
      resetNewsForm();
    } catch {
      showToast("تعذر حفظ الخبر، يرجى المحاولة مرة أخرى.", "error");
    } finally {
      setIsSavingNews(false);
    }
  };

  const handleSaveLibraryImage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = libImageLabel.trim();
    const cleanUrl = libImageUrl.trim();
    const cleanKey = libImageKey.trim();

    if (!cleanLabel || !cleanUrl) {
      showToast("يرجى إدخال عنوان الصورة ومصدرها (رابط، Drive ID، أو رفع ملف).", "error");
      return;
    }

    setIsSavingImage(true);
    try {
      if (editingImageKey) {
        const res = await onUpdateLibraryImage(editingImageKey, {
          label: cleanLabel,
          url: cleanUrl,
        });
        if (!res.ok) {
          showToast(res.error || "تعذر تعديل الصورة.", "error");
          return;
        }
        showToast("تم تعديل الصورة في المكتبة بنجاح.");
        resetImageForm();
      } else {
        if (!cleanKey) {
          showToast("يرجى إدخال مفتاح فريد للصورة (مثال: conan-movie-27).", "error");
          return;
        }
        const res = await onAddLibraryImage({
          key: cleanKey,
          label: cleanLabel,
          url: cleanUrl,
        });
        if (!res.ok) {
          showToast(res.error || "تعذر إضافة الصورة.", "error");
          return;
        }
        showToast(`تمت إضافة الصورة بمفتاح (${res.image?.key || cleanKey}) بنجاح.`);
        resetImageForm();
      }
    } finally {
      setIsSavingImage(false);
    }
  };

  const resetTriviaForm = () => {
    setEditingTriviaId(null);
    setTriviaQuestionAr("");
    setTriviaQuestionEn("");
    setTriviaOptionsAr(["", "", "", ""]);
    setTriviaOptionsEn(["", "", "", ""]);
    setTriviaCorrectIndex(0);
    setTriviaExplanationAr("");
    setTriviaExplanationEn("");
    setTriviaDifficulty("medium");
    setTriviaEpisodeId("");
    setTriviaIsActive(true);
  };

  const handleSaveTrivia = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQAr = triviaQuestionAr.trim() || triviaQuestionEn.trim();
    const cleanQEn = triviaQuestionEn.trim() || triviaQuestionAr.trim();
    if (!cleanQAr) {
      showToast("يرجى كتابة نص سؤال الاستنتاج أولاً.", "error");
      return;
    }

    const validPairs: Array<{ ar: string; en: string; originalIdx: number }> = [];
    for (let i = 0; i < triviaOptionsAr.length; i++) {
      const ar = (triviaOptionsAr[i] || "").trim();
      const en = (triviaOptionsEn[i] || "").trim();
      if (!ar && !en) continue;
      validPairs.push({ ar: ar || en, en: en || ar, originalIdx: i });
    }

    if (validPairs.length < 2) {
      showToast("يرجى إدخال خيارين على الأقل للإجابة.", "error");
      return;
    }

    const mappedCorrectIdx = validPairs.findIndex((p) => p.originalIdx === triviaCorrectIndex);
    if (mappedCorrectIdx === -1) {
      showToast("يرجى التأكد من أن الإجابة الصحيحة المختارة تحتوي على نص.", "error");
      return;
    }

    setIsSavingTrivia(true);
    try {
      const payload = {
        questionAr: cleanQAr,
        questionEn: cleanQEn,
        optionsAr: validPairs.map((p) => p.ar),
        optionsEn: validPairs.map((p) => p.en),
        correctIndex: mappedCorrectIdx,
        explanationAr: triviaExplanationAr.trim(),
        explanationEn: triviaExplanationEn.trim(),
        difficulty: triviaDifficulty,
        episodeId: triviaEpisodeId,
        isActive: triviaIsActive,
      };

      const res = editingTriviaId
        ? await onUpdateTriviaQuestion(editingTriviaId, payload)
        : await onAddTriviaQuestion(payload);

      if (!res.ok) {
        showToast(res.error || "تعذر حفظ السؤال.", "error");
        return;
      }

      showToast(editingTriviaId ? "تم تحديث سؤال الاستنتاج بنجاح." : "تمت إضافة السؤال إلى بنك الاختبار بنجاح.");
      resetTriviaForm();
    } finally {
      setIsSavingTrivia(false);
    }
  };

  const resetCharForm = () => {
    setEditingCharId(null);
    setCharNameAr("");
    setCharNameEn("");
    setCharAliasAr("");
    setCharAliasEn("");
    setCharRoleAr("");
    setCharRoleEn("");
    setCharAffiliation("detective");
    setCharFirstAppAr("");
    setCharFirstAppEn("");
    setCharBioAr("");
    setCharBioEn("");
    setCharTraitsArText("");
    setCharTraitsEnText("");
    setCharPortraitImage("");
    setCharPortraitMode("key");
    setCharPortraitVariant("cinematic");
    setCharAccentColor("#dc2626");
    setCharFeatured(false);
    setCharNotableEpisodes([]);
  };

  const handleEditCharacter = (c: ConanCharacter) => {
    setEditingCharId(c.id);
    setCharNameAr(c.nameAr || "");
    setCharNameEn(c.nameEn || "");
    setCharAliasAr(c.aliasAr || "");
    setCharAliasEn(c.aliasEn || "");
    setCharRoleAr(c.roleAr || "");
    setCharRoleEn(c.roleEn || "");
    setCharAffiliation(c.affiliation || "detective");
    setCharFirstAppAr(c.firstAppearanceAr || "");
    setCharFirstAppEn(c.firstAppearanceEn || "");
    setCharBioAr(c.bioAr || "");
    setCharBioEn(c.bioEn || "");
    setCharTraitsArText((c.traitsAr || []).join("\n"));
    setCharTraitsEnText((c.traitsEn || []).join("\n"));
    setCharPortraitImage(c.portraitImage || "");
    setCharPortraitMode("key");
    setCharPortraitVariant(c.portraitVariant === "studio" ? "studio" : "cinematic");
    setCharAccentColor(c.accentColor || "#dc2626");
    setCharFeatured(Boolean(c.featured));
    setCharNotableEpisodes((c.notableEpisodes || []).map((ne) => ({ ...ne })));
  };

  const handleCharPortraitUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === "string") {
        setCharPortraitImage(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const parseTraitsList = (text: string) =>
    text
      .split(/[\n،,·]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

  const handleSaveCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNameAr = charNameAr.trim() || charNameEn.trim();
    const cleanNameEn = charNameEn.trim() || charNameAr.trim();
    const cleanBioAr = charBioAr.trim() || charBioEn.trim();
    const cleanBioEn = charBioEn.trim() || charBioAr.trim();

    if (!cleanNameAr) {
      showToast("يرجى إدخال اسم الشخصية.", "error");
      return;
    }
    if (!cleanBioAr) {
      showToast("يرجى كتابة نبذة تعريفية عن الشخصية.", "error");
      return;
    }

    const affMeta =
      CHARACTER_AFFILIATION_OPTIONS.find((opt) => opt.value === charAffiliation) ||
      CHARACTER_AFFILIATION_OPTIONS[0];

    const traitsAr = parseTraitsList(charTraitsArText);
    const traitsEn = parseTraitsList(charTraitsEnText);

    const cleanNotable = charNotableEpisodes
      .filter((ne) => Number.isFinite(Number(ne.episodeNumber)) && Number(ne.episodeNumber) >= 1)
      .map((ne) => {
        const epNum = Math.round(Number(ne.episodeNumber));
        const isMovie = Boolean(ne.isMovie);
        const tAr = ne.titleAr.trim() || ne.titleEn.trim() || (isMovie ? `الفيلم ${epNum}` : `الحلقة ${epNum}`);
        const tEn = ne.titleEn.trim() || ne.titleAr.trim() || (isMovie ? `Movie ${epNum}` : `Episode ${epNum}`);
        return {
          ...(ne.episodeId?.trim() ? { episodeId: ne.episodeId.trim() } : {}),
          episodeNumber: epNum,
          isMovie,
          titleAr: tAr,
          titleEn: tEn,
          roleNoteAr: ne.roleNoteAr.trim() || ne.roleNoteEn.trim(),
          roleNoteEn: ne.roleNoteEn.trim() || ne.roleNoteAr.trim(),
        };
      });

    setIsSavingChar(true);
    try {
      const payload: Omit<ConanCharacter, "id"> = {
        nameAr: cleanNameAr,
        nameEn: cleanNameEn,
        aliasAr: charAliasAr.trim() || charAliasEn.trim(),
        aliasEn: charAliasEn.trim() || charAliasAr.trim(),
        roleAr: charRoleAr.trim() || charRoleEn.trim(),
        roleEn: charRoleEn.trim() || charRoleAr.trim(),
        affiliation: charAffiliation,
        affiliationLabelAr: affMeta.labelAr,
        affiliationLabelEn: affMeta.labelEn,
        firstAppearanceAr: charFirstAppAr.trim() || charFirstAppEn.trim() || "—",
        firstAppearanceEn: charFirstAppEn.trim() || charFirstAppAr.trim() || "—",
        bioAr: cleanBioAr,
        bioEn: cleanBioEn,
        traitsAr: traitsAr.length > 0 ? traitsAr : traitsEn,
        traitsEn: traitsEn.length > 0 ? traitsEn : traitsAr,
        portraitImage: charPortraitImage.trim(),
        portraitVariant: charPortraitVariant,
        accentColor: charAccentColor,
        featured: charFeatured,
        notableEpisodes: cleanNotable,
      };

      const res = editingCharId
        ? await onUpdateCharacter(editingCharId, payload)
        : await onAddCharacter(payload);

      if (!res.ok) {
        showToast(res.error || "تعذر حفظ بيانات الشخصية.", "error");
        return;
      }

      showToast(
        editingCharId
          ? `تم تحديث ملف "${cleanNameAr}" في دليل الشخصيات.`
          : `تمت إضافة "${cleanNameAr}" إلى دليل الشخصيات بنجاح.`
      );
      resetCharForm();
    } finally {
      setIsSavingChar(false);
    }
  };

  const submitEpisodeCore = async (allowMoqtadaOnly = false) => {
    if (!selectedShowId) {
      showToast("يرجى اختيار القسم (الحلقات أو الأفلام) أولاً.", "error");
      return;
    }
    if (episodeNumber === "" || isNaN(Number(episodeNumber))) {
      showToast("يرجى إدخال رقم الحلقة أو الفيلم بشكل صحيح.", "error");
      return;
    }

    const isMovie = selectedShowId === "conan-movies" || type === "movie";
    const cleanDrive = driveUrl.trim();
    const cleanMega = megaUrl.trim();

    if (cleanDrive && isGoogleDriveFolderUrl(cleanDrive)) {
      showToast("هذا رابط مجلد Google Drive وليس ملف فيديو! افتح الحلقة داخل Drive وانسخ رابط الملف.", "error");
      return;
    }
    if (cleanDrive && !isGoogleDriveUrl(cleanDrive)) {
      showToast("رابط Google Drive غير صالح. أدخل رابط ملف Drive صحيح أو File ID.", "error");
      return;
    }
    if (cleanMega && !isMegaUrl(cleanMega)) {
      showToast("رابط MEGA غير صالح. يجب أن يكون رابط ملف MEGA صحيح (mega.nz).", "error");
      return;
    }

    const normalizedDrive = cleanDrive ? normalizeDriveUrl(cleanDrive) : "";

    const qualityEntries: MediaLink[] = [];
    for (const tier of QUALITY_TIER_OPTIONS) {
      const rawUrl = (qualitySlotUrls[tier] || "").trim();
      if (!rawUrl) continue;
      if (isGoogleDriveFolderUrl(rawUrl)) {
        showToast(`رابط جودة ${tier} يحتوي على مجلد Drive وليس ملف فيديو.`, "error");
        return;
      }
      const kind = getMediaSourceKind(rawUrl);
      if (!kind) {
        showToast(`رابط جودة ${tier} غير صالح. أدخل رابط Google Drive أو MEGA أو رابط فيديو مباشر (MP4/WebM/MOV).`, "error");
        return;
      }
      qualityEntries.push({
        quality: tier,
        url: kind === "drive" ? normalizeDriveUrl(rawUrl) : rawUrl,
      });
    }

    const cleanedExtraWatch = extraWatchLinks
      .filter((w) => w.url.trim())
      .map((w) => {
        const rawUrl = w.url.trim();
        return {
          quality:
            w.quality.trim() ||
            (isMegaUrl(rawUrl) ? "MEGA" : isDirectVideoUrl(rawUrl) ? "MP4" : "Google Drive"),
          url: isGoogleDriveUrl(rawUrl) ? normalizeDriveUrl(rawUrl) : rawUrl,
        };
      });

    if (cleanedExtraWatch.some((w) => isGoogleDriveFolderUrl(w.url))) {
      showToast("أحد السيرفرات الإضافية يحتوي على رابط مجلد Drive وليس رابط فيديو.", "error");
      return;
    }
    if (cleanedExtraWatch.some((w) => !getMediaSourceKind(w.url))) {
      showToast("الروابط الإضافية تدعم روابط Google Drive أو MEGA أو رابط فيديو مباشر (MP4/WebM/MOV).", "error");
      return;
    }

    const rawCombined: MediaLink[] = [...qualityEntries];
    if (normalizedDrive) {
      rawCombined.push({ quality: "Google Drive", url: normalizedDrive });
    }
    if (cleanMega) {
      rawCombined.push({ quality: "MEGA", url: cleanMega });
    }
    rawCombined.push(...cleanedExtraWatch);

    const dedupUrls = new Set<string>();
    const combinedWatchLinks: MediaLink[] = [];
    for (const entry of rawCombined) {
      const key = entry.url.trim();
      if (!key || dedupUrls.has(key)) continue;
      dedupUrls.add(key);
      combinedWatchLinks.push(entry);
    }
    combinedWatchLinks.sort(
      (a, b) => getQualitySortRank(a.quality) - getQualitySortRank(b.quality)
    );
    const cappedWatchLinks = combinedWatchLinks.slice(0, 20);

    if (cappedWatchLinks.length === 0 && !allowMoqtadaOnly && !moqtadaDeviceFile) {
      showToast(
        "يرجى إدخال رابط مشاهدة أو رابط جودة (1080p/720p/...) أو استيراد فيديو من جهازك لمشغّل moqtada.",
        "error"
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanUrl = cappedWatchLinks[0]?.url || normalizedDrive || cleanMega || "";

      const cleanedDownloads = downloadLinks
        .filter((d) => d.url.trim())
        .map((d) => ({
          quality: d.quality.trim() || "Download",
          url: d.url.trim(),
        }));

      const episodeData: Omit<Episode, "id"> = {
        showId: selectedShowId,
        seasonNumber: Number(seasonNumber) || 1,
        episodeNumber: Number(episodeNumber),
        title:
          title.trim() ||
          (isMovie ? `الفيلم ${episodeNumber}` : `الحلقة ${episodeNumber}`),
        link: cleanUrl || cappedWatchLinks[0]?.url || "",
        watchLinks: cappedWatchLinks,
        downloadLinks: cleanedDownloads,
        description: description.trim(),
        arc: arc.trim(),
        coverImage: coverImageUrl.trim(),
        duration: duration.trim(),
        releaseDate: releaseDate,
        status: status,
        adminNotes: adminNotes.trim(),
        staff: staff.trim(),
        type: isMovie ? "movie" : type,
      };

      let targetEpId = editingEpisodeId || "";
      if (editingEpisodeId) {
        await onUpdateEpisode(editingEpisodeId, episodeData);
        showToast("تم تعديل البيانات وحفظها بنجاح.");
      } else {
        const createdEp = await onAddEpisode(selectedShowId, episodeData);
        if (createdEp && createdEp.id) targetEpId = createdEp.id;
        showToast(isMovie ? "تمت إضافة الفيلم بنجاح." : "تمت إضافة الحلقة بنجاح.");
        if (episodeData.status === "published" && createdEp && getGmailAccessToken().token) {
          void handleOpenBroadcastConfirm(createdEp);
        }
      }

      if (moqtadaDeviceFile && targetEpId) {
        setMoqtadaDeviceUploadPct(5);
        const wantServer = moqtadaDeviceTarget === "server";
        let importedOk = false;
        if (wantServer) {
          if (!hasMoqtadaServerWriteAccess()) {
            showToast(
              "تم حفظ الحلقة لكن جلسة السيرفر غير متصلة — أعد تسجيل الدخول وارفع الفيديو من تبويب «مشغّل moqtada» ليظهر للمتابعين.",
              "error"
            );
          } else {
            const uploadRes = await uploadFileToMoqtadaServer(
              moqtadaDeviceFile,
              { title: episodeData.title, episodeId: targetEpId },
              (pct) => setMoqtadaDeviceUploadPct(pct)
            );
            if (uploadRes.ok) {
              importedOk = true;
              showToast("تم رفع الفيديو إلى السيرفر وربطه بمشغّل moqtada — متاح الآن للمتابعين!");
            } else if ("status" in uploadRes && (uploadRes.status === 401 || uploadRes.status === 403)) {
              showToast(
                "تم حفظ الحلقة لكن انتهت جلسة المشرف — أعد تسجيل الدخول لرفع الفيديو إلى السيرفر.",
                "error"
              );
            } else {
              showToast(
                "error" in uploadRes
                  ? uploadRes.error
                  : "تم حفظ الحلقة لكن تعذر رفع الفيديو إلى السيرفر.",
                "error"
              );
            }
          }
        } else {
          setMoqtadaDeviceUploadPct(60);
          await saveLocalMoqtadaFile(moqtadaDeviceFile, {
            title: episodeData.title,
            episodeId: targetEpId,
          });
          setMoqtadaDeviceUploadPct(100);
          importedOk = true;
          showToast("تم حفظ الفيديو على جهازك الحالي فقط (لن يظهر للمتابعين).");
        }
        if (importedOk) {
          window.dispatchEvent(new Event("moqtada-library-updated"));
        }
      }

      const hadAttachedDeviceFile = Boolean(moqtadaDeviceFile);
      handleResetForm();
      if (allowMoqtadaOnly && targetEpId && !hadAttachedDeviceFile) {
        setMoqtadaTargetEpisodeId(targetEpId);
        setActiveTab("moqtada");
      } else {
        setActiveTab("list");
      }
    } catch (err) {
      console.error(err);
      showToast("حدث خطأ أثناء الحفظ، يرجى المحاولة مجدداً.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitEpisodeCore(false);
  };

  const handleSavePlatformConfig = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onUpdatePlatformConfig({
      heroTitleAr: heroTitleAr.trim(),
      heroTitleEn: heroTitleEn.trim(),
      heroDescAr: heroDescAr.trim(),
      heroDescEn: heroDescEn.trim(),
      heroImage: heroImage.trim(),
      brandNameAr: brandNameAr.trim(),
      brandNameEn: brandNameEn.trim(),
      accentTheme,
      telegramUrl: telegramUrl.trim(),
      announcementEnabled,
      announcementTextAr: announcementTextAr.trim(),
      announcementTextEn: announcementTextEn.trim(),
      announcementTone,
      announcementLink: announcementLink.trim(),
      showHeroSection,
      showMetricsStrip,
      showCharactersShowcase,
      showNewsStrip,
      showAgasaButton,
      showQuizButton,
      showFooterToggle,
      showConanWorksHub,
      conanWorkTitleAr: conanWorkTitleAr.trim() || "أنمي كونان",
      conanWorkTitleEn: conanWorkTitleEn.trim() || "Detective Conan Anime",
      conanWorkDescAr: conanWorkDescAr.trim(),
      conanWorkDescEn: conanWorkDescEn.trim(),
      conanWorkPoster: conanWorkPoster.trim() || "/assets/aistudio/image_4d22f24a.png",
      conanWorkYearsAr: conanWorkYearsAr.trim() || "1996 – مستمر",
      conanWorkYearsEn: conanWorkYearsEn.trim() || "1996 – Ongoing",
      moviesBgLeft: moviesBgLeft.trim() || "/assets/aistudio/image_901b8024.png",
      moviesBgRight: moviesBgRight.trim() || "/assets/aistudio/image_11a6cccc.png",
      roomBgImage: roomBgImage.trim(),
      defaultRoomTab,
      ...(isAdmin
        ? {
            staffNoteAr: staffNoteAr.trim(),
            maintenanceMode,
            maintenanceMessageAr: maintenanceMessageAr.trim(),
            maintenanceMessageEn: maintenanceMessageEn.trim(),
          }
        : {}),
    });
    showToast("تم حفظ تخصيصات المنصة والغرفة بنجاح.");
  };

  const handleRoomDensityChange = (next: "comfortable" | "compact") => {
    setRoomDensity(next);
    try {
      localStorage.setItem("conan_room_density", next);
    } catch {
      /* ignore */
    }
    showToast(next === "compact" ? "تم تفعيل العرض المضغوط للغرفة." : "تم تفعيل العرض المريح للغرفة.");
  };

  const handleRoomAccentChange = (next: AccentTheme) => {
    setRoomAccent(next);
    try {
      localStorage.setItem("conan_room_accent", next);
    } catch {
      /* ignore */
    }
  };

  const handleExportConfigBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      platformConfig: {
        heroTitleAr,
        heroTitleEn,
        heroDescAr,
        heroDescEn,
        heroImage,
        brandNameAr,
        brandNameEn,
        accentTheme,
        telegramUrl,
        announcementEnabled,
        announcementTextAr,
        announcementTextEn,
        announcementTone,
        announcementLink,
        showHeroSection,
        showMetricsStrip,
        showCharactersShowcase,
        showNewsStrip,
        showAgasaButton,
        showQuizButton,
        showFooterToggle,
        showConanWorksHub,
        conanWorkTitleAr,
        conanWorkTitleEn,
        conanWorkDescAr,
        conanWorkDescEn,
        conanWorkPoster,
        conanWorkYearsAr,
        conanWorkYearsEn,
        moviesBgLeft,
        moviesBgRight,
        roomBgImage,
        staffNoteAr,
        defaultRoomTab,
        maintenanceMode,
        maintenanceMessageAr,
        maintenanceMessageEn,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mothari-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("تم تنزيل نسخة احتياطية لإعدادات المنصة.");
  };

  const handleResetCustomizationDefaults = () => {
    setBrandNameAr("المتحري الصغير · Mothari");
    setBrandNameEn("Little Detective · Mothari");
    setAccentTheme("crimson");
    setTelegramUrl("https://t.me/detective1196");
    setAnnouncementEnabled(false);
    setAnnouncementTextAr("");
    setAnnouncementTextEn("");
    setAnnouncementTone("crimson");
    setAnnouncementLink("");
    setShowHeroSection(true);
    setShowMetricsStrip(true);
    setShowCharactersShowcase(true);
    setShowNewsStrip(true);
    setShowAgasaButton(true);
    setShowQuizButton(true);
    setShowFooterToggle(true);
    setShowConanWorksHub(true);
    setConanWorkTitleAr("أنمي كونان");
    setConanWorkTitleEn("Detective Conan Anime");
    setConanWorkDescAr(
      "السلسلة الأساسية الكاملة للمحقق كونان — رحلة شينتشي كودو في حل أخطر القضايا ومواجهة المنظمة السوداء. ادخل الآن لتصفح جميع الحلقات، المواسم، والأركات المختارة."
    );
    setConanWorkDescEn(
      "The complete flagship Detective Conan anime series following Shinichi Kudo as he solves intricate mysteries and confronts the Black Organization."
    );
    setConanWorkPoster("/assets/aistudio/image_4d22f24a.png");
    setConanWorkYearsAr("1996 – مستمر");
    setConanWorkYearsEn("1996 – Ongoing");
    setMoviesBgLeft("/assets/aistudio/image_901b8024.png");
    setMoviesBgRight("/assets/aistudio/image_11a6cccc.png");
    setRoomBgImage("");
    setDefaultRoomTab("list");
    showToast("تمت استعادة القيم الافتراضية في النموذج — اضغط حفظ لتطبيقها.");
  };

  const handleSaveRotationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onUpdateRotationConfig({
      recipientEmail: recipientEmail.trim(),
      rotationIntervalMinutes: Number(rotationIntervalMinutes),
      autoRotateEnabled,
    });
    if (res.ok) {
      showToast("تم حفظ إعدادات التدوير التلقائي والبريد الإلكتروني.");
      await loadSecurityOverview();
    } else {
      showToast(res.error || "تعذر حفظ إعدادات التدوير.", "error");
    }
  };

  const handleRotateNow = async () => {
    setIsRotatingNow(true);
    try {
      const res = await onTriggerCodeRotation();
      if (!res.ok) {
        showToast(res.error || "فشل تدوير الرمز.", "error");
        return;
      }
      if (res.emailSent) {
        setOneTimeRotatedCode(null);
        showToast(`تم تدوير الرمز وإرساله بنجاح إلى ${res.recipientEmail}`);
      } else {
        setOneTimeRotatedCode(res.generatedCodePreview || null);
        showToast("تم تدوير الرمز. يرجى تهيئة SMTP لإرساله تلقائياً عبر البريد.", "error");
      }
      await loadSecurityOverview();
    } finally {
      setIsRotatingNow(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      showToast("كلمة المرور الجديدة يجب أن تكون 6 خانات على الأقل.", "error");
      return;
    }
    const res = await onChangeAdminPassword(currentAdminPassword, newPassword.trim());
    if (res.ok) {
      setCurrentAdminPassword("");
      setNewPassword("");
      showToast("تم تحديث كلمة مرور الإدارة على الخادم بنجاح.");
    } else {
      showToast(res.error || "تعذر تحديث كلمة المرور.", "error");
    }
  };

  const allItems = useMemo(() => {
    const list: Array<Episode & { collectionTitle: string }> = [];
    for (const s of shows) {
      for (const ep of s.episodes) {
        list.push({
          ...ep,
          showId: s.id,
          collectionTitle: s.title,
        });
      }
    }
    return list;
  }, [shows]);

  const filteredItems = useMemo(() => {
    return allItems.filter((ep) => {
      if (collectionFilter !== "all" && ep.showId !== collectionFilter) return false;
      if (statusFilter === "published" && ep.status === "draft") return false;
      if (statusFilter === "draft" && ep.status !== "draft") return false;
      if (listSearch.trim()) {
        const q = listSearch.toLowerCase();
        const hit =
          ep.title.toLowerCase().includes(q) ||
          ep.episodeNumber.toString().includes(q) ||
          (ep.adminNotes || "").toLowerCase().includes(q) ||
          (ep.arc || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [allItems, collectionFilter, statusFilter, listSearch]);

  const stats = useMemo(() => {
    const total = allItems.length;
    const published = allItems.filter((e) => e.status !== "draft").length;
    const drafts = total - published;
    const publishedEpisodes = allItems.filter(
      (e) => e.status !== "draft" && e.showId !== "conan-movies" && e.type !== "movie"
    ).length;
    const publishedMovies = allItems.filter(
      (e) => e.status !== "draft" && (e.showId === "conan-movies" || e.type === "movie")
    ).length;
    return { total, published, drafts, publishedEpisodes, publishedMovies };
  }, [allItems]);

  const topCommunityRatedWorks = useMemo(() => {
    const works: Array<{
      id: string;
      title: string;
      episodeNumber: number;
      isMovie: boolean;
      average: number;
      count: number;
    }> = [];
    for (const ep of allItems) {
      if (ep.status === "draft") continue;
      const r = episodeRatings[ep.id];
      if (r && r.count > 0 && r.average > 0) {
        works.push({
          id: ep.id,
          title: ep.title,
          episodeNumber: ep.episodeNumber,
          isMovie: ep.showId === "conan-movies" || ep.type === "movie",
          average: r.average,
          count: r.count,
        });
      }
    }
    works.sort((a, b) => {
      if (b.average !== a.average) return b.average - a.average;
      if (b.count !== a.count) return b.count - a.count;
      return b.episodeNumber - a.episodeNumber;
    });
    return works.slice(0, 12);
  }, [allItems, episodeRatings]);

  const filteredTriviaQuestions = useMemo(() => {
    return triviaQuestions.filter((q) => {
      if (triviaDifficultyFilter !== "all" && q.difficulty !== triviaDifficultyFilter) {
        return false;
      }
      if (triviaSearch.trim()) {
        const s = triviaSearch.toLowerCase().trim();
        const hit =
          q.questionAr.toLowerCase().includes(s) ||
          q.questionEn.toLowerCase().includes(s) ||
          q.optionsAr.some((o) => o.toLowerCase().includes(s));
        if (!hit) return false;
      }
      return true;
    });
  }, [triviaQuestions, triviaDifficultyFilter, triviaSearch]);

  const filteredCharactersList = useMemo(() => {
    const q = charSearch.trim().toLowerCase();
    return characters.filter((c) => {
      if (charAffiliationFilter !== "all" && c.affiliation !== charAffiliationFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = `${c.nameAr} ${c.nameEn} ${c.aliasAr} ${c.aliasEn} ${c.roleAr} ${c.roleEn} ${c.bioAr}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [characters, charAffiliationFilter, charSearch]);

  const previewResolved = resolveImageKey(coverImageUrl, imageLibrary);

  const formatTimestamp = (ts: number | null | undefined) => {
    if (!ts) return "—";
    try {
      return new Date(ts).toLocaleString("ar-EG", {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return new Date(ts).toISOString();
    }
  };

  const roomAccentClasses =
    roomAccent === "cobalt"
      ? { tabActive: "bg-blue-600 text-white", iconBox: "bg-blue-600/15 border-blue-500/35 text-blue-400" }
      : roomAccent === "amber"
      ? { tabActive: "bg-amber-600 text-white", iconBox: "bg-amber-500/15 border-amber-500/35 text-amber-400" }
      : roomAccent === "emerald"
      ? { tabActive: "bg-emerald-600 text-white", iconBox: "bg-emerald-500/15 border-emerald-500/35 text-emerald-400" }
      : { tabActive: "bg-red-600 text-white", iconBox: "bg-red-600/15 border-red-500/35 text-red-400" };

  const resolvedRoomBg = resolveImageKey(roomBgImage, imageLibrary);

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#06080D]/95 backdrop-blur-xl flex flex-col overflow-hidden text-white font-sans"
      dir="rtl"
    >
      {/* Custom Moderator/Admin Room Background Wallpaper */}
      {resolvedRoomBg && (
        <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
          <img
            src={resolvedRoomBg}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-22"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06080D]/80 via-[#06080D]/82 to-[#06080D]/94" />
        </div>
      )}

      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-[130] flex items-center gap-2.5 px-5 py-3 rounded-xl shadow-2xl font-bold text-xs ${
            feedback.type === "success"
              ? "bg-emerald-600 text-white border border-emerald-400/50"
              : "bg-red-600 text-white border border-red-400/50"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertTriangle className="w-4 h-4" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Header */}
      <header className="relative z-10 h-20 bg-[#0B0F17]/92 border-b border-white/10 px-4 sm:px-8 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center ${roomAccentClasses.iconBox}`}
          >
            {isAdmin ? <Shield className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-white">
              {isAdmin ? "غرفة إدارة منصة المحقق كونان" : "غرفة المشرف — مراجعة وتحديث المحتوى"}
            </h1>
            <p className="text-xs text-slate-400">
              {isAdmin
                ? "تحكم كامل بالعناوين، مفاتيح الصور، روابط البث، والتدوير التلقائي لرمز المشرف"
                : "تعديل وحذف الحلقات، إدخال مفاتيح الصور، تحديث روابط البث، ومراجعة المسودات"}
            </p>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-4 text-xs font-mono text-slate-400 tabular-nums">
          <span>
            الإجمالي: <strong className="text-white">{stats.total}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-400">منشور: {stats.published}</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-400">مسودات: {stats.drafts}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onLogoutRoom();
              const hash = window.location.hash.toLowerCase();
              if (hash === "#admin" || hash === "#moderator") {
                window.history.replaceState(null, "", window.location.pathname);
              }
              onClose();
            }}
            className="inline-flex items-center gap-1.5 bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            title="تسجيل الخروج من الجلسة"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج الجلسة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const hash = window.location.hash.toLowerCase();
              if (hash === "#admin" || hash === "#moderator") {
                window.history.replaceState(null, "", window.location.pathname);
              }
              onClose();
            }}
            className="inline-flex items-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>إغلاق</span>
            <X className="w-4 h-4 text-red-400" />
          </button>
        </div>
      </header>

      {/* Sub-Navigation */}
      <div className="relative z-10 bg-[#0D111A]/92 border-b border-white/10 px-4 sm:px-8 py-3 flex items-center gap-2 overflow-x-auto shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab("list")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "list"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>إدارة الحلقات والأفلام ({stats.total})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            handleResetForm();
            setActiveTab("form");
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "form" && !editingEpisodeId
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>إضافة حلقة أو فيلم</span>
        </button>

        {editingEpisodeId && (
          <button
            type="button"
            onClick={() => setActiveTab("form")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 text-white whitespace-nowrap shrink-0"
          >
            <Edit3 className="w-4 h-4" />
            <span>جاري تعديل عنصر</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab("characters")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "characters"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>غرفة الشخصيات ({characters.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("news")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "news"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <Newspaper className="w-4 h-4" />
          <span>غرفة الأخبار ({news.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("trivia")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "trivia"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <Brain className="w-4 h-4" />
          <span>أسئلة الاختبار ({triviaQuestions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("users_stats")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "users_stats"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>إحصائيات المستخدمين</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("comments")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "comments"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>
            إدارة التعليقات{commentsCount !== null ? ` (${commentsCount})` : ""}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("images")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "images"
              ? "bg-red-600 text-white"
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>مكتبة الصور ({EXPLICIT_IMAGES.length + imageLibrary.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("moqtada")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "moqtada"
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
              : "bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 hover:text-white"
          }`}
        >
          <Film className="w-4 h-4" />
          <span>مشغّل moqtada</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("customize")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === "customize"
              ? roomAccentClasses.tabActive
              : "bg-white/5 text-slate-300 hover:text-white"
          }`}
        >
          <Palette className="w-4 h-4" />
          <span>تخصيص المنصة والغرفة</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "settings"
                ? roomAccentClasses.tabActive
                : "bg-white/5 text-slate-300 hover:text-white"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>الأمان والتدوير التلقائي</span>
          </button>
        )}
      </div>

      {/* Main Content */}
      <div
        className={`relative z-10 flex-1 overflow-y-auto max-w-5xl w-full mx-auto ${
          roomDensity === "compact" ? "p-3 sm:p-5" : "p-4 sm:p-8"
        }`}
      >
        {/* Internal Admin Note Banner for Moderators & Admins */}
        {platformConfig.staffNoteAr && (
          <div className="mb-4 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-100">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-bold text-amber-300">ملاحظة داخلية للفريق: </span>
              <span className="leading-relaxed">{platformConfig.staffNoteAr}</span>
            </div>
          </div>
        )}
        {catalogCloudStatus && (
          <div
            className={`mb-5 rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              catalogCloudStatus.staffStatus.isStaff
                ? "bg-emerald-950/30 border-emerald-500/35 text-emerald-100"
                : "bg-amber-950/30 border-amber-500/35 text-amber-100"
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Cloud
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  catalogCloudStatus.staffStatus.isStaff ? "text-emerald-400" : "text-amber-400"
                }`}
              />
              <div className="text-xs leading-relaxed min-w-0">
                {catalogCloudStatus.staffStatus.isStaff ? (
                  <>
                    <p className="font-bold text-white">
                      متصل بـ Firebase Firestore — الإضافات والتعديلات والحذف محفوظة سحابياً بشكل دائم
                    </p>
                    <p className="text-[11px] text-emerald-200/85 mt-0.5">
                      الحساب المعتمد: {catalogCloudStatus.staffStatus.email || memberUser?.email}
                      {catalogCloudStatus.pendingOpsCount > 0
                        ? ` · يوجد ${catalogCloudStatus.pendingOpsCount} تعديل بانتظار المزامنة`
                        : " · جميع التعديلات والحذف متزامنة الآن"}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-bold text-white">
                      المزامنة السحابية الدائمة عبر Firebase بانتظار ربط حساب المشرف المعتمد
                    </p>
                    <p className="text-[11px] text-amber-200/90 mt-0.5">
                      {!memberUser
                        ? `أي إضافة أو حذف حالياً يُحفظ في الخادم والجهاز (${catalogCloudStatus.pendingOpsCount} عملية معلقة). اربط حساب Google المعتمد لتثبيت التغييرات في Firestore بشكل دائم.`
                        : `الحساب الحالي (${memberUser.email}) غير مضاف كمشرف كتالوج في Firestore بعد. سجّل الدخول بحساب الإدارة الرئيسي أو أضف المعرّف: ${memberUser.uid}`}
                    </p>
                  </>
                )}
                {catalogCloudStatus.lastError && (
                  <p className="text-[11px] text-red-300 mt-1">{catalogCloudStatus.lastError}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {!catalogCloudStatus.staffStatus.isStaff && memberUser && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(memberUser.uid);
                    showToast("تم نسخ معرّف حسابك (UID).");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ UID</span>
                </button>
              )}

              {!catalogCloudStatus.staffStatus.isStaff && onSignInGoogle && (
                <button
                  type="button"
                  disabled={isMemberSigningIn}
                  onClick={async () => {
                    const ok = await onSignInGoogle();
                    if (ok && onSyncCatalogNow) {
                      const res = await onSyncCatalogNow();
                      if (res.ok) {
                        showToast("تم الربط ومزامنة الكتالوج مع Firebase بنجاح.");
                      }
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>
                    {isMemberSigningIn
                      ? "جاري الربط..."
                      : memberUser
                      ? "تبديل إلى حساب الإدارة في Google"
                      : "ربط حساب Google للتخزين الدائم (Firebase)"}
                  </span>
                </button>
              )}

              {catalogCloudStatus.staffStatus.isStaff && onSyncCatalogNow && (
                <button
                  type="button"
                  disabled={isManualCloudSyncing || catalogCloudStatus.isSyncing}
                  onClick={async () => {
                    setIsManualCloudSyncing(true);
                    try {
                      const res = await onSyncCatalogNow();
                      if (res.ok) {
                        showToast("تمت مزامنة الحلقات وسجل المحذوفات مع Firebase Firestore.");
                      } else {
                        showToast(res.error || "تعذرت المزامنة مع Firebase.", "error");
                      }
                    } finally {
                      setIsManualCloudSyncing(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/35 text-emerald-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isManualCloudSyncing || catalogCloudStatus.isSyncing ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {catalogCloudStatus.pendingOpsCount > 0
                      ? `مزامنة الآن (${catalogCloudStatus.pendingOpsCount})`
                      : "تحديث من السحابة"}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === "form" && (
          <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6 sm:p-8">
            <div className="flex items-center justify-between pb-5 border-b border-white/10 mb-6">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  {editingEpisodeId ? (
                    <Edit3 className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Plus className="w-5 h-5 text-red-500" />
                  )}
                  <span>
                    {editingEpisodeId
                      ? "تعديل العنوان، مفتاح الصورة، وروابط الفيديو"
                      : "إضافة حلقة أو فيلم للمحقق كونان"}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  يمكنك إدخال مفتاح الصورة (Google Drive ID أو رابط مباشر) وروابط بث Google Drive.
                </p>
              </div>
              {editingEpisodeId && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="bg-white/5 hover:bg-white/10 text-slate-300 text-xs px-4 py-2 rounded-lg cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-6">
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    القسم (حلقات أو أفلام المحقق كونان)
                  </label>
                  <select
                    value={selectedShowId}
                    onChange={(e) => handleCollectionChange(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    required
                  >
                    {shows.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    رقم الموسم
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={seasonNumber}
                    onChange={(e) => setSeasonNumber(Number(e.target.value))}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none font-mono text-center tabular-nums"
                    required
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    {selectedShowId === "conan-movies" ? "رقم الفيلم *" : "رقم الحلقة *"}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={episodeNumber}
                    onChange={(e) => setEpisodeNumber(e.target.value)}
                    placeholder={selectedShowId === "conan-movies" ? "27" : "1125"}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none font-mono text-center tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    عنوان الحلقة أو الفيلم *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: لغز الكنز المفقود"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    الأرك / التصنيف الفرعي (اختياري)
                  </label>
                  <input
                    type="text"
                    value={arc}
                    onChange={(e) => setArc(e.target.value)}
                    placeholder="مثال: أرك المنظمة السوداء"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-2">
                  وصف الحلقة / ملخص القضية
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="نبذة مختصرة عن القضية..."
                  className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-none"
                />
              </div>

              {/* Video Sources: Strictly Google Drive & MEGA */}
              <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-white flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-amber-400" />
                    <span>مصادر البث المعتمدة (Google Drive و MEGA فقط) *</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    أدخل أحدهما أو كليهما ليتنقل المشاهد بين المشغلين
                  </span>
                </div>

                {/* Google Drive Input */}
                <div className="p-3.5 rounded-xl bg-[#0D111A] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-red-400" />
                      <span>رابط Google Drive</span>
                    </span>
                    {driveUrl.trim() && (
                      isGoogleDriveFolderUrl(driveUrl) ? (
                        <span className="text-[11px] text-amber-400">
                          رابط مجلد — انسخ رابط الفيديو نفسه
                        </span>
                      ) : detectedDriveId ? (
                        <span className="text-[11px] font-mono text-emerald-400">
                          ✓ Drive ID: {detectedDriveId.slice(0, 14)}...
                        </span>
                      ) : (
                        <span className="text-[11px] text-red-400">
                          رابط Google Drive غير مكتمل
                        </span>
                      )
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={driveUrl}
                      onChange={(e) => setDriveUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/FILE_ID/view أو FILE_ID"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 pl-10 text-white text-sm outline-none font-mono"
                      dir="ltr"
                    />
                    <LinkIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    تأكد أن مشاركة الملف في Google Drive مضبوطة على «أي شخص لديه الرابط يمكنه العرض».
                  </p>
                </div>

                {/* MEGA Input */}
                <div className="p-3.5 rounded-xl bg-[#0D111A] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5 text-red-400" />
                      <span>رابط MEGA</span>
                    </span>
                    {megaUrl.trim() && (
                      detectedMegaInfo ? (
                        <span className="text-[11px] font-mono text-emerald-400">
                          ✓ MEGA ID: {detectedMegaInfo.id}
                        </span>
                      ) : (
                        <span className="text-[11px] text-red-400">
                          تأكد من تضمين مفتاح فك التشفير (#KEY) في رابط MEGA
                        </span>
                      )
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={megaUrl}
                      onChange={(e) => setMegaUrl(e.target.value)}
                      placeholder="https://mega.nz/file/FILE_ID#DECRYPTION_KEY"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 pl-10 text-white text-sm outline-none font-mono"
                      dir="ltr"
                    />
                    <Cloud className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    يدعم روابط MEGA القياسية (<span dir="ltr">mega.nz/file/...#...</span>) وروابط التضمين أو الروابط القديمة.
                  </p>
                </div>

                {/* Direct Device Video Import for moqtada Player */}
                <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>استيراد فيديو من الجهاز مباشرة (مشغّل moqtada)</span>
                    </span>

                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#07090E] border border-white/10 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setMoqtadaDeviceTarget("server")}
                        className={`px-2 py-1 rounded cursor-pointer ${
                          moqtadaDeviceTarget === "server"
                            ? "bg-emerald-600 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        تخزين السيرفر (للجميع)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMoqtadaDeviceTarget("local")}
                        className={`px-2 py-1 rounded cursor-pointer ${
                          moqtadaDeviceTarget === "local"
                            ? "bg-sky-600 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        جهازك الحالي
                      </button>
                    </div>
                  </div>

                  <input
                    ref={moqtadaDeviceInputRef}
                    type="file"
                    accept="video/*,.mp4,.m4v,.webm,.mov,.mkv,.ogg,.ogv,.3gp,.avi"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      setMoqtadaDeviceFile(picked);
                      if (picked && !title.trim()) {
                        setTitle(picked.name.replace(/\.[^.]+$/, ""));
                      }
                    }}
                    className="hidden"
                  />

                  {moqtadaDeviceFile ? (
                    <div className="flex items-center justify-between gap-3 bg-[#07090E] border border-emerald-500/40 rounded-lg px-3 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Film className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{moqtadaDeviceFile.name}</div>
                          <div className="text-[11px] font-mono text-emerald-300">
                            {formatBytes(moqtadaDeviceFile.size)} · سيُربط تلقائياً بمشغّل moqtada عند الحفظ
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMoqtadaDeviceFile(null);
                          setMoqtadaDeviceUploadPct(0);
                          if (moqtadaDeviceInputRef.current) moqtadaDeviceInputRef.current.value = "";
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600 text-slate-300 hover:text-white cursor-pointer shrink-0"
                        title="إزالة الملف"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => moqtadaDeviceInputRef.current?.click()}
                      className="w-full py-3 rounded-xl border border-dashed border-emerald-500/40 hover:border-emerald-400 bg-[#07090E]/70 hover:bg-emerald-500/10 text-xs font-semibold text-emerald-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Upload className="w-4 h-4 text-emerald-400" />
                      <span>اختر ملف فيديو من جهازك (MP4 · MKV · WebM · MOV)</span>
                    </button>
                  )}

                  {isSubmitting && moqtadaDeviceFile && moqtadaDeviceUploadPct > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-emerald-300 font-mono">
                        <span>جاري رفع الفيديو لمشغّل moqtada...</span>
                        <span>{moqtadaDeviceUploadPct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-150"
                          style={{ width: `${moqtadaDeviceUploadPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Dedicated Quality Links (1080p, 720p, 480p, 360p) + Custom */}
                <div className="pt-3 border-t border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5 text-amber-400" />
                        <span>روابط الجودات (لكل جودة رابطها الخاص)</span>
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        اربط كل جودة برابط منفصل (Google Drive أو MEGA أو رابط فيديو مباشر MP4) لتظهر تلقائياً في قائمة الجودة داخل المشغّل.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setExtraWatchLinks((prev) => [...prev, { quality: "1080p", url: "" }])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-semibold text-amber-300 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة جودة مخصصة</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {QUALITY_TIER_OPTIONS.map((tier) => {
                      const val = qualitySlotUrls[tier] || "";
                      const trimmed = val.trim();
                      const isFolder = Boolean(trimmed) && isGoogleDriveFolderUrl(trimmed);
                      const kind = trimmed && !isFolder ? getMediaSourceKind(trimmed) : null;
                      const tierDesc =
                        tier === "1080p"
                          ? "Full HD"
                          : tier === "720p"
                          ? "HD"
                          : tier === "480p"
                          ? "SD"
                          : "موفّرة";
                      return (
                        <div
                          key={tier}
                          className="p-2.5 rounded-xl bg-[#0D111A] border border-white/10 flex flex-col sm:flex-row sm:items-center gap-2"
                        >
                          <div className="sm:w-28 shrink-0 flex items-center justify-between sm:justify-start gap-2">
                            <span
                              dir="ltr"
                              className={`inline-flex items-center justify-center px-2 py-1 rounded-md text-xs font-bold font-mono border ${
                                tier === "1080p"
                                  ? "bg-red-600/20 border-red-500/40 text-red-300"
                                  : tier === "720p"
                                  ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                                  : "bg-white/5 border-white/15 text-slate-200"
                              }`}
                            >
                              {tier}
                            </span>
                            <span className="text-[10px] text-slate-400">{tierDesc}</span>
                          </div>

                          <input
                            type="text"
                            value={val}
                            onChange={(e) =>
                              setQualitySlotUrls((prev) => ({
                                ...prev,
                                [tier]: e.target.value,
                              }))
                            }
                            placeholder={`رابط جودة ${tier} (Drive / MEGA / MP4)`}
                            dir="ltr"
                            className="flex-1 bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                          />

                          <div className="flex items-center justify-end gap-1.5 sm:w-28 shrink-0">
                            {trimmed && (
                              isFolder ? (
                                <span className="text-[10px] text-amber-400 font-semibold">مجلد!</span>
                              ) : kind === "drive" ? (
                                <span className="text-[10px] font-mono text-emerald-400 font-semibold">✓ Drive</span>
                              ) : kind === "mega" ? (
                                <span className="text-[10px] font-mono text-emerald-400 font-semibold">✓ MEGA</span>
                              ) : kind === "direct" ? (
                                <span className="text-[10px] font-mono text-sky-400 font-semibold">✓ MP4</span>
                              ) : (
                                <span className="text-[10px] text-red-400 font-semibold">غير صالح</span>
                              )
                            )}
                            {val && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQualitySlotUrls((prev) => ({
                                    ...prev,
                                    [tier]: "",
                                  }))
                                }
                                className="p-1.5 rounded-md bg-white/5 hover:bg-red-600/80 text-slate-400 hover:text-white cursor-pointer"
                                title="مسح الرابط"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {extraWatchLinks.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[11px] font-semibold text-slate-400 block">
                        جودات أو سيرفرات إضافية مخصصة
                      </span>
                      {extraWatchLinks.map((wl, i) => (
                        <div key={i} className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={wl.quality}
                            onChange={(e) =>
                              setExtraWatchLinks((prev) =>
                                prev.map((row, idx) =>
                                  idx === i ? { ...row, quality: e.target.value } : row
                                )
                              )
                            }
                            placeholder="الجودة (مثال: 4K أو 1080p HEVC)"
                            className="sm:w-40 bg-[#0D111A] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                          />
                          <input
                            type="text"
                            value={wl.url}
                            onChange={(e) =>
                              setExtraWatchLinks((prev) =>
                                prev.map((row, idx) =>
                                  idx === i ? { ...row, url: e.target.value } : row
                                )
                              )
                            }
                            placeholder="https://drive.google.com/... أو https://mega.nz/... أو رابط MP4"
                            dir="ltr"
                            className="flex-1 bg-[#0D111A] border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setExtraWatchLinks((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="px-3 py-2 bg-white/5 hover:bg-red-600/80 text-slate-300 hover:text-white rounded-lg text-xs cursor-pointer"
                          >
                            حذف
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Download Links */}
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span>روابط تحميل مخصصة (اختياري)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDownloadLinks((prev) => [...prev, { quality: "1080p MP4", url: "" }])
                      }
                      className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة رابط تحميل</span>
                    </button>
                  </div>

                  {downloadLinks.map((dl, i) => (
                    <div key={i} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={dl.quality}
                        onChange={(e) =>
                          setDownloadLinks((prev) =>
                            prev.map((row, idx) =>
                              idx === i ? { ...row, quality: e.target.value } : row
                            )
                          )
                        }
                        placeholder="الوصف (مثال: 1080p)"
                        className="sm:w-36 bg-[#0D111A] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={dl.url}
                        onChange={(e) =>
                          setDownloadLinks((prev) =>
                            prev.map((row, idx) =>
                              idx === i ? { ...row, url: e.target.value } : row
                            )
                          )
                        }
                        placeholder="https://drive.google.com/uc?export=download&id=..."
                        dir="ltr"
                        className="flex-1 bg-[#0D111A] border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDownloadLinks((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="px-3 py-2 bg-white/5 hover:bg-red-600/80 text-slate-300 hover:text-white rounded-lg text-xs cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Image Key / Explicit Images Selector */}
              <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-300 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    <span>مفتاح صورة الغلاف (Drive ID، رابط، أو صورة مرفقة)</span>
                  </label>
                  <div className="flex items-center gap-1 p-1 bg-[#0D111A] rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() => setCoverType("key")}
                      className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${
                        coverType === "key" ? "bg-red-600 text-white" : "text-slate-400"
                      }`}
                    >
                      إدخال مفتاح
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverType("explicit")}
                      className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${
                        coverType === "explicit" ? "bg-red-600 text-white" : "text-slate-400"
                      }`}
                    >
                      مكتبة الصور ({EXPLICIT_IMAGES.length + imageLibrary.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverType("file")}
                      className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${
                        coverType === "file" ? "bg-red-600 text-white" : "text-slate-400"
                      }`}
                    >
                      رفع ملف
                    </button>
                  </div>
                </div>

                {coverType === "key" && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={coverImageUrl}
                      onChange={(e) => setCoverImageUrl(e.target.value)}
                      placeholder="أدخل مفتاح الصورة: conan-main أو معرف Google Drive أو رابط صورة"
                      className="w-full bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none font-mono"
                      dir="ltr"
                    />
                    <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                      Built-in: conan-main · conan-closeup · kaito-kid
                      {imageLibrary.length > 0
                        ? ` · Library: ${imageLibrary.map((i) => i.key).slice(0, 6).join(" · ")}`
                        : ""}
                    </p>
                  </div>
                )}

                {coverType === "explicit" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    {EXPLICIT_IMAGES.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setCoverImageUrl(item.key)}
                        className={`group rounded-lg overflow-hidden border text-start transition-colors cursor-pointer ${
                          coverImageUrl === item.url || coverImageUrl === item.key
                            ? "border-red-500 ring-1 ring-red-500"
                            : "border-white/10 hover:border-white/30"
                        }`}
                      >
                        <div className="aspect-video w-full bg-black overflow-hidden">
                          <img
                            src={item.url}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="block p-2 text-[11px] text-slate-300 truncate">
                          {item.label} ({item.key})
                        </span>
                      </button>
                    ))}
                    {imageLibrary.map((item) => {
                      const imgSrc = resolveImageKey(item.url, imageLibrary);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setCoverImageUrl(item.key)}
                          className={`group rounded-lg overflow-hidden border text-start transition-colors cursor-pointer ${
                            coverImageUrl === item.key || coverImageUrl === item.url
                              ? "border-red-500 ring-1 ring-red-500"
                              : "border-white/10 hover:border-white/30"
                          }`}
                        >
                          <div className="aspect-video w-full bg-black overflow-hidden">
                            <img
                              src={imgSrc}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="block p-2 text-[11px] text-amber-300 truncate">
                            {item.label} ({item.key})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {coverType === "file" && (
                  <div className="border border-dashed border-white/20 hover:border-red-500/60 rounded-lg p-4 text-center cursor-pointer bg-[#0D111A]">
                    <input
                      type="file"
                      accept="image/*"
                      id="cover-file-input"
                      onChange={handleCoverFileUpload}
                      className="hidden"
                    />
                    <label htmlFor="cover-file-input" className="cursor-pointer flex flex-col items-center">
                      <Upload className="w-5 h-5 text-amber-400 mb-1.5" />
                      <span className="text-xs text-slate-300">اختر صورة من جهازك</span>
                    </label>
                  </div>
                )}

                {previewResolved && (
                  <div className="mt-2 flex items-center gap-3 p-2.5 bg-[#0D111A] rounded-lg border border-white/10">
                    <img
                      src={previewResolved}
                      alt="معاينة الغلاف"
                      referrerPolicy="no-referrer"
                      className="w-20 h-12 object-cover rounded"
                    />
                    <span className="text-xs text-emerald-400 flex-1 truncate font-mono" dir="ltr">
                      {coverImageUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCoverImageUrl("")}
                      className="text-xs text-red-400 hover:text-red-300 px-2 py-1 cursor-pointer"
                    >
                      إزالة
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-2">المدة</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="24:00"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 pr-10 text-white text-sm outline-none font-mono"
                    />
                    <Clock className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    تاريخ النشر
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={releaseDate}
                      onChange={(e) => setReleaseDate(e.target.value)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 pr-10 text-white text-sm outline-none font-mono"
                    />
                    <Calendar className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Status Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setStatus("published")}
                  className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
                    status === "published"
                      ? "bg-emerald-500/10 border-emerald-500/60"
                      : "bg-[#07090E] border-white/10 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-white">
                    <Eye className="w-4 h-4 text-emerald-400" />
                    <span>منشورة (تظهر للزوار)</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    تظهر فوراً في الصفحة الرئيسية وقسم الحلقات أو الأفلام.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatus("draft")}
                  className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
                    status === "draft"
                      ? "bg-amber-500/10 border-amber-500/60"
                      : "bg-[#07090E] border-white/10 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-white">
                    <EyeOff className="w-4 h-4 text-amber-400" />
                    <span>مسودة (مخفية عن الزوار)</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    لا يراها الزوار، وتبقى محفوظة للمراجعة حتى يتم نشرها.
                  </p>
                </button>
              </div>

              <div>
                <label className="text-xs font-medium text-amber-400 block mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>ملاحظات داخلية للإدارة والمشرفين (لا تظهر للزوار)</span>
                </label>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="ملاحظات داخلية حول الترجمة أو الجودة أو مفاتيح الصور..."
                  className="w-full bg-[#07090E] border border-amber-500/25 focus:border-amber-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-2">
                    فريق الترجمة / العاملين
                  </label>
                  <input
                    type="text"
                    value={staff}
                    onChange={(e) => setStaff(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-2">النوع</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                  >
                    <option value="manga">من المانجا (Canon)</option>
                    <option value="special">حلقة خاصة (Special)</option>
                    <option value="filler">فلر (Filler)</option>
                    <option value="movie">فيلم سينمائي (Movie)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-red-600 hover:bg-red-500 text-white font-semibold text-sm py-3.5 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {editingEpisodeId
                      ? "حفظ التعديلات"
                      : status === "published"
                      ? "حفظ ونشر الآن"
                      : "حفظ كمسودة"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void submitEpisodeCore(true)}
                  className="sm:w-auto px-5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm py-3.5 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  title="حفظ الحلقة والانتقال مباشرة لرفع أو استيراد الفيديو في مشغّل moqtada"
                >
                  <Film className="w-4 h-4" />
                  <span>حفظ وربط بمشغّل moqtada</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === "list" && (
          <div className="space-y-5">
            {/* Gmail Subscriber Alerts Connection Bar */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    إشعارات Gmail المباشرة للمشتركين
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {gmailConnected && gmailConnectedEmail
                      ? `متصل بالحساب: ${gmailConnectedEmail} — اضغط على «تنبيه Gmail» بجانب أي حلقة منشورة لإرسال إشعار للمشتركين.`
                      : "اربط حساب Gmail الرسمي لإرسال تنبيهات الحلقات والأفلام الجديدة مباشرة إلى بريد المشتركين."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {gmailConnected && gmailConnectedEmail ? (
                  <>
                    {filteredItems.find((item) => item.status !== "draft") && (
                      <button
                        type="button"
                        onClick={() => {
                          const latestPub = filteredItems.find((item) => item.status !== "draft");
                          if (latestPub) void handleOpenBroadcastConfirm(latestPub);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>إشعار بأحدث عمل منشور</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDisconnectAdminGmail}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-white/5 hover:bg-red-600/20 border border-white/10 text-slate-300 hover:text-red-300 rounded-lg text-xs cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>فصل</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isConnectingGmail}
                    onClick={handleConnectAdminGmail}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-100 text-[#1F1F1F] rounded-lg text-xs font-semibold border border-slate-300 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                    <span>
                      {isConnectingGmail ? "جاري الربط..." : "ربط Gmail لإرسال الإشعارات"}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
              <div className="relative w-full md:w-80">
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="ابحث بالرقم، العنوان، أو الملاحظة..."
                  className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2 pr-10 text-white text-xs outline-none"
                />
                <Search className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="flex items-center bg-[#07090E] p-1 rounded-lg border border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className={`px-3 py-1 rounded cursor-pointer ${
                      statusFilter === "all" ? "bg-red-600 text-white font-semibold" : "text-slate-400"
                    }`}
                  >
                    الكل ({stats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("published")}
                    className={`px-3 py-1 rounded cursor-pointer ${
                      statusFilter === "published"
                        ? "bg-emerald-600 text-white font-semibold"
                        : "text-slate-400"
                    }`}
                  >
                    منشور ({stats.published})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("draft")}
                    className={`px-3 py-1 rounded cursor-pointer ${
                      statusFilter === "draft"
                        ? "bg-amber-600 text-white font-semibold"
                        : "text-slate-400"
                    }`}
                  >
                    مسودات ({stats.drafts})
                  </button>
                </div>

                <select
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                  className="bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-white text-xs outline-none"
                >
                  <option value="all">الحلقات والأفلام</option>
                  {shows.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="bg-[#0D111A] border border-white/10 rounded-xl p-12 text-center text-slate-400 text-sm">
                <Film className="w-8 h-8 mx-auto mb-2 text-slate-600" />
                <p>لا توجد عناصر مطابقة.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((ep, idx) => {
                  const thumbSrc = resolveImageKey(ep.coverImage, imageLibrary);
                  return (
                    <div
                      key={ep.id}
                      className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                    >
                      <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                        {isAdmin && (
                          <div className="flex flex-col gap-1 bg-[#07090E] p-1 rounded-lg border border-white/10 shrink-0">
                            <button
                              type="button"
                              onClick={() => onReorderEpisodes(ep.showId!, ep.id, "up")}
                              disabled={idx === 0}
                              className="p-1 text-slate-400 hover:text-white disabled:opacity-20 cursor-pointer"
                              title="أعلى"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorderEpisodes(ep.showId!, ep.id, "down")}
                              disabled={idx === filteredItems.length - 1}
                              className="p-1 text-slate-400 hover:text-white disabled:opacity-20 cursor-pointer"
                              title="أسفل"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="w-20 h-12 rounded-lg bg-[#07090E] border border-white/10 overflow-hidden shrink-0 hidden sm:flex items-center justify-center">
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={ep.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-mono text-amber-400 flex items-center gap-1">
                              <KeyRound className="w-3 h-3" />
                              <span>بدون مفتاح</span>
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
                            <span className="text-red-500 font-semibold">
                              {ep.showId === "conan-movies" || ep.type === "movie"
                                ? `فيلم ${ep.episodeNumber}`
                                : `حلقة ${ep.episodeNumber}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{ep.collectionTitle}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={ep.status === "draft" ? "text-amber-400" : "text-emerald-400"}
                            >
                              {ep.status === "draft" ? "مسودة (مخفية)" : "منشورة"}
                            </span>
                          </div>

                          <h3 className="text-sm font-bold text-white truncate mt-1">{ep.title}</h3>

                          {ep.adminNotes && (
                            <p className="text-xs text-amber-400/90 mt-1 truncate">
                              ملاحظة خاصة: {ep.adminNotes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto justify-end">
                        {ep.status !== "draft" && (
                          <button
                            type="button"
                            onClick={() => void handleOpenBroadcastConfirm(ep)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600/15 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                            title="إرسال إشعار Gmail للمشتركين"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>تنبيه Gmail</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            await onToggleStatus(ep.id);
                            showToast(
                              ep.status === "draft"
                                ? "تم نشر العنصر للزوار."
                                : "تم تحويله إلى مسودة مخفية."
                            );
                          }}
                          className="px-3 py-2 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
                        >
                          {ep.status === "draft" ? "نشر" : "إخفاء"}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMoqtadaTargetEpisodeId(ep.id);
                            setActiveTab("moqtada");
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600/15 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          title="رفع أو ربط فيديو لهذه الحلقة في مشغّل moqtada"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>moqtada</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditClick(ep, ep.showId!)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-amber-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          title="تعديل العنوان والمفتاح والرابط"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              kind: "episode",
                              id: ep.id,
                              title: ep.title,
                              detail:
                                ep.showId === "conan-movies" || ep.type === "movie"
                                  ? `فيلم رقم ${ep.episodeNumber}`
                                  : `حلقة رقم ${ep.episodeNumber}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-2 bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          title="حذف الحلقة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "characters" && (
          <div className="space-y-6">
            {/* Add / Edit Character Card */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Users className="w-5 h-5 text-red-500" />
                    <span>
                      {editingCharId
                        ? `تعديل ملف الشخصية (${charNameAr || charNameEn})`
                        : "إضافة شخصية جديدة إلى دليل المحقق كونان"}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    أضف شخصيات جديدة أو عدّل السيرة الذاتية، اللقب، الصورة، وأبرز الحلقات والأفلام المرتبطة لتظهر فوراً في قسم الشخصيات.
                  </p>
                </div>
                {editingCharId && (
                  <button
                    type="button"
                    onClick={resetCharForm}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 text-xs px-3.5 py-2 rounded-lg cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveCharacter} className="space-y-5">
                {/* Names */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      اسم الشخصية (عربي) *
                    </label>
                    <input
                      type="text"
                      required
                      value={charNameAr}
                      onChange={(e) => setCharNameAr(e.target.value)}
                      placeholder="مثال: سونوكو سوزوكي"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Character Name (English)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={charNameEn}
                      onChange={(e) => setCharNameEn(e.target.value)}
                      placeholder="e.g. Sonoko Suzuki"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                </div>

                {/* Aliases & Roles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      اللقب / الاسم الحركي (عربي)
                    </label>
                    <input
                      type="text"
                      value={charAliasAr}
                      onChange={(e) => setCharAliasAr(e.target.value)}
                      placeholder="مثال: ملكة الاستنتاج البديلة"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Alias / Codename (English)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={charAliasEn}
                      onChange={(e) => setCharAliasEn(e.target.value)}
                      placeholder="e.g. Detective Queen"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      الدور / الصفة (عربي)
                    </label>
                    <input
                      type="text"
                      value={charRoleAr}
                      onChange={(e) => setCharRoleAr(e.target.value)}
                      placeholder="مثال: وريثة عائلة سوزوكي · صديقة ران"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Role / Title (English)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={charRoleEn}
                      onChange={(e) => setCharRoleEn(e.target.value)}
                      placeholder="e.g. Suzuki Heiress · Ran's Best Friend"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                </div>

                {/* Affiliation + First Appearance */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      الانتماء / الفئة *
                    </label>
                    <select
                      value={charAffiliation}
                      onChange={(e) => setCharAffiliation(e.target.value as CharacterAffiliation)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2.5 text-white text-sm outline-none"
                    >
                      {CHARACTER_AFFILIATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.labelAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      أول ظهور (عربي)
                    </label>
                    <input
                      type="text"
                      value={charFirstAppAr}
                      onChange={(e) => setCharFirstAppAr(e.target.value)}
                      placeholder="الحلقة 6"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      First Appearance (English)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={charFirstAppEn}
                      onChange={(e) => setCharFirstAppEn(e.target.value)}
                      placeholder="Episode 6"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                </div>

                {/* Bio */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      السيرة والنبذة التعريفية (عربي) *
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={charBioAr}
                      onChange={(e) => setCharBioAr(e.target.value)}
                      placeholder="اكتب نبذة شاملة عن الشخصية وقصتها وعلاقتها بالقضايا..."
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-y"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Biography (English - اختياري)
                    </label>
                    <textarea
                      rows={4}
                      dir="ltr"
                      value={charBioEn}
                      onChange={(e) => setCharBioEn(e.target.value)}
                      placeholder="Optional English biography..."
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-y"
                    />
                  </div>
                </div>

                {/* Traits */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      السمات والقدرات (عربي — افصل بفاصلة أو سطر جديد)
                    </label>
                    <textarea
                      rows={2}
                      value={charTraitsArText}
                      onChange={(e) => setCharTraitsArText(e.target.value)}
                      placeholder="القدرة على الملاحظة، الكاراتيه، استشعار الخطر"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2 text-white text-xs outline-none resize-y"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Traits & Signatures (English - comma or newline separated)
                    </label>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={charTraitsEnText}
                      onChange={(e) => setCharTraitsEnText(e.target.value)}
                      placeholder="Keen observation, Karate skill, Sense of danger"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2 text-white text-xs outline-none resize-y"
                    />
                  </div>
                </div>

                {/* Portrait + Visual Settings */}
                <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300 flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-amber-400" />
                      <span>صورة الشخصية (اختياري — مفتاح مكتبة، Google Drive، رابط، أو رفع ملف)</span>
                    </label>
                    <div className="flex items-center gap-1 p-1 bg-[#0D111A] rounded-lg border border-white/10">
                      <button
                        type="button"
                        onClick={() => setCharPortraitMode("key")}
                        className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${
                          charPortraitMode === "key" ? "bg-red-600 text-white" : "text-slate-400"
                        }`}
                      >
                        مفتاح / رابط
                      </button>
                      <button
                        type="button"
                        onClick={() => setCharPortraitMode("explicit")}
                        className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${
                          charPortraitMode === "explicit" ? "bg-red-600 text-white" : "text-slate-400"
                        }`}
                      >
                        مكتبة الصور ({EXPLICIT_IMAGES.length + imageLibrary.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCharPortraitMode("file")}
                        className={`px-3 py-1 text-xs rounded font-medium cursor-pointer ${
                          charPortraitMode === "file" ? "bg-red-600 text-white" : "text-slate-400"
                        }`}
                      >
                        رفع صورة
                      </button>
                    </div>
                  </div>

                  {charPortraitMode === "key" && (
                    <input
                      type="text"
                      dir="ltr"
                      value={charPortraitImage}
                      onChange={(e) => setCharPortraitImage(e.target.value)}
                      placeholder="conan-portrait أو kaito-kid أو https://... أو Google Drive ID"
                      className="w-full bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-xs font-mono outline-none"
                    />
                  )}

                  {charPortraitMode === "explicit" && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                      {EXPLICIT_IMAGES.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setCharPortraitImage(item.key)}
                          className={`rounded-lg overflow-hidden border text-start transition-colors cursor-pointer ${
                            charPortraitImage === item.url || charPortraitImage === item.key
                              ? "border-red-500 ring-1 ring-red-500"
                              : "border-white/10 hover:border-white/30"
                          }`}
                        >
                          <div className="aspect-video w-full bg-black overflow-hidden">
                            <img
                              src={item.url}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="block p-1.5 text-[11px] text-slate-300 truncate">
                            {item.label}
                          </span>
                        </button>
                      ))}
                      {imageLibrary.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setCharPortraitImage(item.key)}
                          className={`rounded-lg overflow-hidden border text-start transition-colors cursor-pointer ${
                            charPortraitImage === item.key || charPortraitImage === item.url
                              ? "border-red-500 ring-1 ring-red-500"
                              : "border-white/10 hover:border-white/30"
                          }`}
                        >
                          <div className="aspect-video w-full bg-black overflow-hidden">
                            <img
                              src={resolveImageKey(item.url, imageLibrary)}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="block p-1.5 text-[11px] text-amber-300 truncate">
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {charPortraitMode === "file" && (
                    <div className="border border-dashed border-white/20 hover:border-red-500/60 rounded-lg p-4 text-center bg-[#0D111A]">
                      <input
                        type="file"
                        accept="image/*"
                        id="character-portrait-upload"
                        onChange={handleCharPortraitUpload}
                        className="hidden"
                      />
                      <label htmlFor="character-portrait-upload" className="cursor-pointer flex flex-col items-center">
                        <Upload className="w-5 h-5 text-amber-400 mb-1.5" />
                        <span className="text-xs text-slate-300">اختر صورة للشخصية من جهازك</span>
                      </label>
                    </div>
                  )}

                  {charPortraitResolved && (
                    <div className="flex items-center gap-3 p-2.5 bg-[#0D111A] rounded-lg border border-white/10">
                      <img
                        src={charPortraitResolved}
                        alt="معاينة صورة الشخصية"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 object-cover rounded-lg border border-white/10"
                      />
                      <span className="text-xs text-emerald-400 flex-1 truncate font-mono" dir="ltr">
                        {charPortraitImage}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCharPortraitImage("")}
                        className="text-xs text-red-400 hover:text-red-300 px-2 py-1 cursor-pointer"
                      >
                        إزالة
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/10">
                    <div>
                      <label className="text-xs font-medium text-slate-300 block mb-1.5">
                        نمط عرض الصورة
                      </label>
                      <select
                        value={charPortraitVariant}
                        onChange={(e) =>
                          setCharPortraitVariant(e.target.value as "studio" | "cinematic")
                        }
                        className="w-full bg-[#0D111A] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                      >
                        <option value="cinematic">إطار سينمائي كامل</option>
                        <option value="studio">بورتريه معزول (Studio)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-300 block mb-1.5">
                        لون التمييز
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {CHARACTER_COLOR_PRESETS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setCharAccentColor(hex)}
                            aria-label={hex}
                            className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                              charAccentColor === hex
                                ? "border-white scale-110 ring-2 ring-white/40"
                                : "border-white/20"
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-end">
                      <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer select-none bg-[#0D111A] border border-white/15 rounded-lg px-3.5 py-2.5 w-full">
                        <input
                          type="checkbox"
                          checked={charFeatured}
                          onChange={(e) => setCharFeatured(e.target.checked)}
                          className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                        />
                        <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>تثبيت كشخصية رئيسية مميزة</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Notable Episodes & Movies Repeater */}
                <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-white flex items-center gap-2">
                        <Film className="w-4 h-4 text-red-400" />
                        <span>أبرز الحلقات والأفلام المرتبطة بالشخصية ({charNotableEpisodes.length})</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        اربط الشخصية بحلقة أو فيلم من الأرشيف ليتمكن الزوار من مشاهدته مباشرة من ملفها.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCharNotableEpisodes((prev) => [
                          ...prev,
                          {
                            episodeNumber: 1,
                            isMovie: false,
                            titleAr: "",
                            titleEn: "",
                            roleNoteAr: "",
                            roleNoteEn: "",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600/15 hover:bg-red-600 border border-red-500/35 text-red-300 hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة حلقة / فيلم بارز</span>
                    </button>
                  </div>

                  {charNotableEpisodes.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4 border border-dashed border-white/10 rounded-lg">
                      لم تُضف حلقات أو أفلام بارزة بعد. اضغط «إضافة حلقة / فيلم بارز» لإرفاق قضية مهمة.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {charNotableEpisodes.map((ne, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-[#0D111A] border border-white/10 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-mono text-red-400 font-bold">
                              عمل مرتبط #{idx + 1}
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={ne.episodeId || ""}
                                onChange={(e) => {
                                  const selected = allItems.find((ep) => ep.id === e.target.value);
                                  if (!selected) {
                                    setCharNotableEpisodes((prev) =>
                                      prev.map((row, rIdx) =>
                                        rIdx === idx ? { ...row, episodeId: undefined } : row
                                      )
                                    );
                                    return;
                                  }
                                  const isMov =
                                    selected.showId === "conan-movies" || selected.type === "movie";
                                  setCharNotableEpisodes((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            episodeId: selected.id,
                                            episodeNumber: selected.episodeNumber,
                                            isMovie: isMov,
                                            titleAr: selected.title,
                                            titleEn: row.titleEn || selected.title,
                                          }
                                        : row
                                    )
                                  );
                                }}
                                className="bg-[#07090E] border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none max-w-[240px]"
                              >
                                <option value="">اختيار سريع من الأرشيف...</option>
                                {allItems.slice(0, 250).map((ep) => (
                                  <option key={ep.id} value={ep.id}>
                                    {ep.showId === "conan-movies"
                                      ? `فيلم ${ep.episodeNumber}`
                                      : `حلقة ${ep.episodeNumber}`}{" "}
                                    · {ep.title}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() =>
                                  setCharNotableEpisodes((prev) =>
                                    prev.filter((_, rIdx) => rIdx !== idx)
                                  )
                                }
                                className="p-1.5 bg-white/5 hover:bg-red-600 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                                title="إزالة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                            <div className="sm:col-span-3">
                              <label className="text-[11px] text-slate-400 block mb-1">الرقم</label>
                              <input
                                type="number"
                                min="1"
                                value={ne.episodeNumber}
                                onChange={(e) =>
                                  setCharNotableEpisodes((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? { ...row, episodeNumber: Number(e.target.value) || 1 }
                                        : row
                                    )
                                  )
                                }
                                className="w-full bg-[#07090E] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                              />
                            </div>

                            <div className="sm:col-span-3 flex items-end pt-4">
                              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(ne.isMovie)}
                                  onChange={(e) =>
                                    setCharNotableEpisodes((prev) =>
                                      prev.map((row, rIdx) =>
                                        rIdx === idx ? { ...row, isMovie: e.target.checked } : row
                                      )
                                    )
                                  }
                                  className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                                />
                                <span>فيلم سينمائي</span>
                              </label>
                            </div>

                            <div className="sm:col-span-6">
                              <label className="text-[11px] text-slate-400 block mb-1">
                                العنوان (عربي)
                              </label>
                              <input
                                type="text"
                                value={ne.titleAr}
                                onChange={(e) =>
                                  setCharNotableEpisodes((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx ? { ...row, titleAr: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder="عنوان الحلقة أو الفيلم"
                                className="w-full bg-[#07090E] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={ne.roleNoteAr}
                              onChange={(e) =>
                                setCharNotableEpisodes((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, roleNoteAr: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="دور الشخصية في هذه الحلقة (عربي)..."
                              className="w-full bg-[#07090E] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                            />
                            <input
                              type="text"
                              dir="ltr"
                              value={ne.titleEn}
                              onChange={(e) =>
                                setCharNotableEpisodes((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, titleEn: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="English Title (optional)"
                              className="w-full bg-[#07090E] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSavingChar}
                  className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-semibold px-6 py-2.5 rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSavingChar
                      ? "جاري الحفظ..."
                      : editingCharId
                      ? "حفظ تعديلات الشخصية"
                      : "إضافة الشخصية إلى الدليل"}
                  </span>
                </button>
              </form>
            </div>

            {/* Existing Characters Directory List */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-white">
                  الشخصيات المسجلة ({filteredCharactersList.length} / {characters.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      value={charSearch}
                      onChange={(e) => setCharSearch(e.target.value)}
                      placeholder="ابحث عن شخصية..."
                      className="bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white outline-none"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <select
                    value={charAffiliationFilter}
                    onChange={(e) =>
                      setCharAffiliationFilter(e.target.value as "all" | CharacterAffiliation)
                    }
                    className="bg-[#0D111A] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                  >
                    <option value="all">كل الفئات</option>
                    {CHARACTER_AFFILIATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredCharactersList.length === 0 ? (
                <div className="bg-[#0D111A] border border-white/10 rounded-xl p-10 text-center text-xs text-slate-400">
                  لا توجد شخصيات مطابقة لبحثك. أضف شخصية جديدة من النموذج أعلاه.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredCharactersList.map((char) => {
                    const thumbSrc = resolveImageKey(char.portraitImage, imageLibrary);
                    return (
                      <div
                        key={char.id}
                        className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                          <div
                            className="w-14 h-14 rounded-xl border border-white/10 overflow-hidden shrink-0 flex items-center justify-center bg-[#07090E]"
                            style={{
                              boxShadow: `0 6px 18px -10px ${char.accentColor}`,
                            }}
                          >
                            {thumbSrc ? (
                              <img
                                src={thumbSrc}
                                alt={char.nameAr}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-sm font-mono font-bold text-slate-300">
                                {char.nameEn.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                              <span className="text-red-400 font-semibold">
                                {char.affiliationLabelAr}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{char.firstAppearanceAr}</span>
                              {char.featured && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-400">شخصية مميزة</span>
                                </>
                              )}
                            </div>

                            <h4 className="text-sm font-bold text-white truncate mt-0.5">
                              {char.nameAr}{" "}
                              <span className="text-xs font-normal text-slate-400">
                                ({char.nameEn})
                              </span>
                            </h4>

                            <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                              {char.roleAr} · {char.notableEpisodes.length} حلقات/أفلام بارزة
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => {
                              handleEditCharacter(char);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-amber-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: "character",
                                id: char.id,
                                title: char.nameAr,
                              })
                            }
                            className="p-2 bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg transition-colors cursor-pointer"
                            title="حذف الشخصية"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "news" && (
          <div className="space-y-6">
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-red-500" />
                    <span>
                      {editingNewsId ? "تعديل خبر في غرفة الأخبار" : "نشر خبر جديد في غرفة الأخبار"}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    شارك آخر أخبار حلقات وأفلام المحقق كونان وتحديثات الموقع لتظهر للجميع في قسم غرفة الأخبار.
                  </p>
                </div>
                {editingNewsId && (
                  <button
                    type="button"
                    onClick={resetNewsForm}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 text-xs px-3.5 py-2 rounded-lg cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveNews} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-8">
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      عنوان الخبر *
                    </label>
                    <input
                      type="text"
                      required
                      value={newsTitle}
                      onChange={(e) => setNewsTitle(e.target.value)}
                      placeholder="مثال: الإعلان الرسمي عن موعد عرض الفيلم 28..."
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      تاريخ الخبر
                    </label>
                    <input
                      type="date"
                      value={newsDate}
                      onChange={(e) => setNewsDate(e.target.value)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm font-mono outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    نص الخبر والتفاصيل *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={newsContent}
                    onChange={(e) => setNewsContent(e.target.value)}
                    placeholder="اكتب تفاصيل الخبر أو الإعلان الكامل..."
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-y"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-9">
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      صورة الخبر (اختياري — رابط مباشر، مفتاح مكتبة، أو Drive ID)
                    </label>
                    <input
                      type="text"
                      value={newsImage}
                      onChange={(e) => setNewsImage(e.target.value)}
                      placeholder="conan-main أو https://... أو Google Drive ID"
                      dir="ltr"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm font-mono outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="file"
                      accept="image/*"
                      id="news-image-upload"
                      onChange={handleNewsFileUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="news-image-upload"
                      className="w-full inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-medium px-4 py-2.5 rounded-lg text-xs cursor-pointer transition-colors"
                    >
                      <Upload className="w-4 h-4 text-red-400" />
                      <span>رفع صورة</span>
                    </label>
                  </div>
                </div>

                {newsPreviewResolved && (
                  <div className="flex items-center gap-3 p-2.5 bg-[#07090E] rounded-lg border border-white/10">
                    <img
                      src={newsPreviewResolved}
                      alt="معاينة صورة الخبر"
                      referrerPolicy="no-referrer"
                      className="w-24 aspect-video object-cover rounded"
                    />
                    <span className="text-xs text-emerald-400 flex-1 truncate font-mono" dir="ltr">
                      {newsImage}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewsImage("")}
                      className="text-xs text-red-400 hover:text-red-300 px-2 py-1 cursor-pointer"
                    >
                      إزالة
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSavingNews}
                  className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-semibold px-6 py-2.5 rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSavingNews
                      ? "جاري النشر..."
                      : editingNewsId
                      ? "حفظ تعديلات الخبر"
                      : "نشر الخبر الآن"}
                  </span>
                </button>
              </form>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white">الأخبار المنشورة ({news.length})</h3>
              {news.length === 0 ? (
                <div className="bg-[#0D111A] border border-white/10 rounded-xl p-10 text-center text-xs text-slate-400">
                  لا توجد أخبار منشورة حتى الآن. استخدم النموذج أعلاه لإضافة أول خبر إلى غرفة الأخبار.
                </div>
              ) : (
                <div className="space-y-3">
                  {news.map((item) => {
                    const thumb = resolveImageKey(item.image, imageLibrary);
                    return (
                      <div
                        key={item.id}
                        className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-24 aspect-video object-cover rounded-lg border border-white/10 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <span className="text-[11px] font-mono text-red-400 block">
                              {item.date || "—"}
                            </span>
                            <h4 className="text-sm font-bold text-white truncate mt-0.5">
                              {item.title}
                            </h4>
                            <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                              {item.content}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNewsId(item.id);
                              setNewsTitle(item.title);
                              setNewsContent(item.content);
                              setNewsImage(item.image || "");
                              setNewsDate(item.date || new Date().toISOString().split("T")[0]);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-amber-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: "news",
                                id: item.id,
                                title: item.title,
                              })
                            }
                            className="p-2 bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg transition-colors cursor-pointer"
                            title="حذف الخبر"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "trivia" && (
          <div className="space-y-6">
            {/* Add / Edit Trivia Deduction Question Form */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Brain className="w-5 h-5 text-red-500" />
                    <span>
                      {editingTriviaId
                        ? "تعديل سؤال في اختبار المحقق كونان"
                        : "إضافة وتحديد سؤال استنتاج جديد للاختبار"}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    يمكن للمشرفين والإدارة تحديد أسئلة عشوائية أو ربطها بحلقة/فيلم محدد ليختبر المشاهدون مهاراتهم بعد المشاهدة.
                  </p>
                </div>
                {editingTriviaId && (
                  <button
                    type="button"
                    onClick={resetTriviaForm}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 text-xs px-3.5 py-2 rounded-lg cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveTrivia} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      نص السؤال (عربي) *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={triviaQuestionAr}
                      onChange={(e) => setTriviaQuestionAr(e.target.value)}
                      placeholder="مثال: من هو العالِم الذي طوّر عقار APTX 4869؟"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Question (English - اختياري)
                    </label>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={triviaQuestionEn}
                      onChange={(e) => setTriviaQuestionEn(e.target.value)}
                      placeholder="Optional English version..."
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-none"
                    />
                  </div>
                </div>

                {/* 4 Options with Correct Answer Selector */}
                <div className="space-y-2.5 p-4 bg-[#07090E] border border-white/10 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      الخيارات وتحديد الإجابة الصحيحة *
                    </span>
                    <span className="text-[11px] text-emerald-400">
                      اضغط على الدائرة بجانب الإجابة الصحيحة
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {[0, 1, 2, 3].map((idx) => {
                      const isCorrect = triviaCorrectIndex === idx;
                      return (
                        <div
                          key={idx}
                          className={`grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border transition-colors ${
                            isCorrect
                              ? "bg-emerald-950/25 border-emerald-500/45"
                              : "bg-[#0D111A] border-white/10"
                          }`}
                        >
                          <div className="sm:col-span-1 flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => setTriviaCorrectIndex(idx)}
                              title="تحديد كإجابة صحيحة"
                              className={`w-7 h-7 rounded-full border text-xs font-mono font-bold flex items-center justify-center transition-colors cursor-pointer ${
                                isCorrect
                                  ? "bg-emerald-600 border-emerald-400 text-white"
                                  : "bg-white/5 border-white/20 text-slate-400 hover:text-white"
                              }`}
                            >
                              {isCorrect ? "✓" : idx + 1}
                            </button>
                          </div>

                          <div className="sm:col-span-6">
                            <input
                              type="text"
                              value={triviaOptionsAr[idx] || ""}
                              onChange={(e) => {
                                const next = [...triviaOptionsAr];
                                next[idx] = e.target.value;
                                setTriviaOptionsAr(next);
                              }}
                              placeholder={
                                idx < 2
                                  ? `الخيار ${idx + 1} (مطلوب)`
                                  : `الخيار ${idx + 1} (اختياري)`
                              }
                              className="w-full bg-[#07090E] border border-white/10 focus:border-red-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>

                          <div className="sm:col-span-5">
                            <input
                              type="text"
                              dir="ltr"
                              value={triviaOptionsEn[idx] || ""}
                              onChange={(e) => {
                                const next = [...triviaOptionsEn];
                                next[idx] = e.target.value;
                                setTriviaOptionsEn(next);
                              }}
                              placeholder={`Option ${idx + 1} (English optional)`}
                              className="w-full bg-[#07090E] border border-white/10 focus:border-red-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      مستوى الصعوبة
                    </label>
                    <select
                      value={triviaDifficulty}
                      onChange={(e) => setTriviaDifficulty(e.target.value as TriviaDifficulty)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2.5 text-white text-xs outline-none"
                    >
                      <option value="easy">سهل (Easy)</option>
                      <option value="medium">متوسط (Medium)</option>
                      <option value="hard">صعب (Hard)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      ربط بحلقة أو فيلم محدد (اختياري)
                    </label>
                    <select
                      value={triviaEpisodeId}
                      onChange={(e) => setTriviaEpisodeId(e.target.value)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2.5 text-white text-xs outline-none"
                    >
                      <option value="">سؤال عام (يظهر لجميع الحلقات)</option>
                      {allItems.slice(0, 250).map((ep) => (
                        <option key={ep.id} value={ep.id}>
                          {ep.showId === "conan-movies"
                            ? `فيلم ${ep.episodeNumber}`
                            : `حلقة ${ep.episodeNumber}`}{" "}
                          · {ep.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer select-none bg-[#07090E] border border-white/15 rounded-lg px-3.5 py-2.5 w-full">
                      <input
                        type="checkbox"
                        checked={triviaIsActive}
                        onChange={(e) => setTriviaIsActive(e.target.checked)}
                        className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                      />
                      <span>تفعيل السؤال في الاختبار العام</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      تفسير الاستنتاج بعد الإجابة (عربي - اختياري)
                    </label>
                    <textarea
                      rows={2}
                      value={triviaExplanationAr}
                      onChange={(e) => setTriviaExplanationAr(e.target.value)}
                      placeholder="يظهر للمشاهد بعد اختيار الإجابة لتوضيح الدليل..."
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2 text-white text-xs outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Deduction Explanation (English - optional)
                    </label>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={triviaExplanationEn}
                      onChange={(e) => setTriviaExplanationEn(e.target.value)}
                      placeholder="Shown after answering to explain the clue..."
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2 text-white text-xs outline-none resize-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSavingTrivia}
                  className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-semibold px-6 py-2.5 rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSavingTrivia
                      ? "جاري الحفظ..."
                      : editingTriviaId
                      ? "حفظ تعديلات السؤال"
                      : "إضافة السؤال إلى البنك"}
                  </span>
                </button>
              </form>
            </div>

            {/* Existing Trivia Questions Bank */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-white">
                  بنك الأسئلة الحالي ({filteredTriviaQuestions.length} / {triviaQuestions.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      value={triviaSearch}
                      onChange={(e) => setTriviaSearch(e.target.value)}
                      placeholder="ابحث في الأسئلة..."
                      className="bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white outline-none"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <select
                    value={triviaDifficultyFilter}
                    onChange={(e) =>
                      setTriviaDifficultyFilter(e.target.value as "all" | TriviaDifficulty)
                    }
                    className="bg-[#0D111A] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                  >
                    <option value="all">كل المستويات</option>
                    <option value="easy">سهل</option>
                    <option value="medium">متوسط</option>
                    <option value="hard">صعب</option>
                  </select>
                </div>
              </div>

              {filteredTriviaQuestions.length === 0 ? (
                <div className="bg-[#0D111A] border border-white/10 rounded-xl p-10 text-center text-xs text-slate-400">
                  لا توجد أسئلة مطابقة حالياً. أضف سؤالاً جديداً من النموذج أعلاه.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTriviaQuestions.map((q) => {
                    const linkedEp = q.episodeId
                      ? allItems.find((ep) => ep.id === q.episodeId)
                      : null;
                    return (
                      <div
                        key={q.id}
                        className={`bg-[#0D111A] border rounded-xl p-4 flex flex-col sm:flex-row items-start justify-between gap-4 ${
                          q.isActive ? "border-white/10" : "border-amber-500/35 opacity-75"
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                q.difficulty === "easy"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : q.difficulty === "hard"
                                  ? "bg-red-500/15 text-red-300"
                                  : "bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {q.difficulty === "easy"
                                ? "سهل"
                                : q.difficulty === "hard"
                                ? "صعب"
                                : "متوسط"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                q.isActive
                                  ? "bg-emerald-600/15 text-emerald-400"
                                  : "bg-slate-700/40 text-slate-300"
                              }`}
                            >
                              {q.isActive ? "مفعّل" : "مخفي"}
                            </span>
                            {linkedEp && (
                              <span className="px-2 py-0.5 rounded bg-white/5 text-amber-300 font-mono">
                                {linkedEp.showId === "conan-movies"
                                  ? `فيلم ${linkedEp.episodeNumber}`
                                  : `حلقة ${linkedEp.episodeNumber}`}
                              </span>
                            )}
                          </div>

                          <h4 className="text-sm font-bold text-white leading-snug">
                            {q.questionAr}
                          </h4>

                          <div className="flex flex-wrap gap-1.5">
                            {q.optionsAr.map((opt, idx) => (
                              <span
                                key={idx}
                                className={`px-2.5 py-1 rounded-md text-[11px] border ${
                                  idx === q.correctIndex
                                    ? "bg-emerald-600/15 border-emerald-500/45 text-emerald-300 font-semibold"
                                    : "bg-[#07090E] border-white/10 text-slate-400"
                                }`}
                              >
                                {idx === q.correctIndex ? "✓ " : ""}
                                {opt}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onToggleTriviaQuestionActive(q);
                              if (res.ok) {
                                showToast(q.isActive ? "تم إخفاء السؤال مؤقتاً." : "تم تفعيل السؤال في الاختبار.");
                              } else {
                                showToast(res.error || "تعذر تغيير حالة السؤال.", "error");
                              }
                            }}
                            title={q.isActive ? "إخفاء من الاختبار" : "تفعيل في الاختبار"}
                            className="p-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                          >
                            {q.isActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-amber-400" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingTriviaId(q.id);
                              setTriviaQuestionAr(q.questionAr);
                              setTriviaQuestionEn(q.questionEn);
                              const optsAr = [
                                q.optionsAr[0] || "",
                                q.optionsAr[1] || "",
                                q.optionsAr[2] || "",
                                q.optionsAr[3] || "",
                              ];
                              const optsEn = [
                                q.optionsEn[0] || "",
                                q.optionsEn[1] || "",
                                q.optionsEn[2] || "",
                                q.optionsEn[3] || "",
                              ];
                              setTriviaOptionsAr(optsAr);
                              setTriviaOptionsEn(optsEn);
                              setTriviaCorrectIndex(Math.min(3, Math.max(0, q.correctIndex)));
                              setTriviaExplanationAr(q.explanationAr || "");
                              setTriviaExplanationEn(q.explanationEn || "");
                              setTriviaDifficulty(q.difficulty || "medium");
                              setTriviaEpisodeId(q.episodeId || "");
                              setTriviaIsActive(q.isActive);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-amber-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: "trivia",
                                id: q.id,
                                title: q.questionAr,
                              })
                            }
                            className="p-2 bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg transition-colors cursor-pointer"
                            title="حذف السؤال"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "images" && (
          <div className="space-y-6">
            {/* Add / Edit Image Card */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-amber-400" />
                    <span>
                      {editingImageKey
                        ? `تعديل الصورة (${editingImageKey})`
                        : "إضافة صورة جديدة إلى مكتبة المنصة"}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    أضف صوراً بمفاتيح مخصصة (أو رابط Google Drive أو رفع ملف) لاستخدامها في الحلقات والأفلام والواجهة.
                  </p>
                </div>
                {editingImageKey && (
                  <button
                    type="button"
                    onClick={resetImageForm}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 text-xs px-3.5 py-2 rounded-lg cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveLibraryImage} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      مفتاح الصورة الفريد (Key) *
                    </label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingImageKey)}
                      value={libImageKey}
                      onChange={(e) => setLibImageKey(e.target.value)}
                      placeholder="مثال: conan-movie-27"
                      dir="ltr"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 disabled:opacity-60 rounded-lg px-4 py-2.5 text-white text-sm font-mono outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      اسم / وصف الصورة *
                    </label>
                    <input
                      type="text"
                      required
                      value={libImageLabel}
                      onChange={(e) => setLibImageLabel(e.target.value)}
                      placeholder="مثال: ملصق الفيلم السابع والعشرون"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-9">
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      مصدر الصورة (رابط مباشر أو معرف Google Drive) *
                    </label>
                    <input
                      type="text"
                      required
                      value={libImageUrl}
                      onChange={(e) => setLibImageUrl(e.target.value)}
                      placeholder="https://... أو Google Drive ID"
                      dir="ltr"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-4 py-2.5 text-white text-sm font-mono outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <input
                      type="file"
                      accept="image/*"
                      id="library-image-upload"
                      onChange={handleLibraryFileUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="library-image-upload"
                      className="w-full inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-medium px-4 py-2.5 rounded-lg text-xs cursor-pointer transition-colors"
                    >
                      <Upload className="w-4 h-4 text-amber-400" />
                      <span>رفع من الجهاز</span>
                    </label>
                  </div>
                </div>

                {libPreviewResolved && (
                  <div className="flex items-center gap-4 p-3 bg-[#07090E] border border-white/10 rounded-xl">
                    <img
                      src={libPreviewResolved}
                      alt="معاينة الصورة"
                      referrerPolicy="no-referrer"
                      className="w-28 aspect-video object-cover rounded-lg border border-white/10"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <span className="text-emerald-400 font-semibold block">معاينة جاهزة</span>
                      <span className="text-slate-400 font-mono truncate block mt-0.5" dir="ltr">
                        {libImageUrl}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSavingImage}
                  className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-semibold px-6 py-2.5 rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSavingImage
                      ? "جاري الحفظ..."
                      : editingImageKey
                      ? "حفظ تعديلات الصورة"
                      : "إضافة إلى مكتبة الصور"}
                  </span>
                </button>
              </form>
            </div>

            {/* Custom Library Images */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  الصور المضافة عبر غرفة المشرفين والإدارة ({imageLibrary.length})
                </h3>
              </div>

              {imageLibrary.length === 0 ? (
                <div className="bg-[#0D111A] border border-white/10 rounded-xl p-8 text-center text-xs text-slate-400">
                  لم تتم إضافة صور مخصصة بعد. أضف صورة جديدة من النموذج أعلاه ليتم استخدام مفتاحها في أي بطاقة أو حلقة.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {imageLibrary.map((item) => {
                    const resolved = resolveImageKey(item.url, imageLibrary);
                    return (
                      <div
                        key={item.key}
                        className="bg-[#0D111A] border border-white/10 rounded-xl overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="aspect-video w-full bg-[#07090E] overflow-hidden relative">
                            {resolved ? (
                              <img
                                src={resolved}
                                alt={item.label}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 font-mono">
                                {item.key}
                              </div>
                            )}
                          </div>
                          <div className="p-3.5 space-y-1">
                            <span className="inline-block text-[11px] font-mono text-amber-400" dir="ltr">
                              {item.key}
                            </span>
                            <h4 className="text-sm font-bold text-white truncate">{item.label}</h4>
                          </div>
                        </div>

                        <div className="px-3.5 pb-3.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingImageKey(item.key);
                              setLibImageKey(item.key);
                              setLibImageLabel(item.label);
                              setLibImageUrl(item.url);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/5 hover:bg-amber-600 text-slate-200 hover:text-white rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(item.key);
                              showToast(`تم نسخ المفتاح: ${item.key}`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-slate-200 rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>نسخ المفتاح</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              handleResetForm();
                              setCoverType("key");
                              setCoverImageUrl(item.key);
                              setActiveTab("form");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-600/15 hover:bg-red-600 text-red-300 hover:text-white rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <span>استخدام</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: "image",
                                id: item.key,
                                title: `${item.label} (${item.key})`,
                              })
                            }
                            className="p-1.5 bg-white/5 hover:bg-red-600 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer ms-auto"
                            title="حذف الصورة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Built-in User-Provided Assets */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <h3 className="text-sm font-bold text-white">
                الصور المرفقة الأساسية ({EXPLICIT_IMAGES.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {EXPLICIT_IMAGES.map((item) => (
                  <div
                    key={item.key}
                    className="bg-[#0D111A] border border-white/10 rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-video w-full bg-black overflow-hidden">
                        <img
                          src={item.url}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-3.5 space-y-1">
                        <span className="text-[11px] font-mono text-slate-400 block" dir="ltr">
                          {item.key}
                        </span>
                        <h4 className="text-sm font-bold text-white truncate">{item.label}</h4>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(item.key);
                          showToast(`تم نسخ المفتاح: ${item.key}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-slate-200 rounded-lg text-[11px] font-medium cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>نسخ المفتاح</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleResetForm();
                          setCoverType("key");
                          setCoverImageUrl(item.key);
                          setActiveTab("form");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-600/15 hover:bg-red-600 text-red-300 hover:text-white rounded-lg text-[11px] font-medium cursor-pointer"
                      >
                        <span>استخدام في حلقة/فيلم</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "users_stats" && (
          <AdminStatsCenter
            communityStats={communityStats}
            isRefreshing={isRefreshingUsersStats}
            onRefresh={() => {
              setIsRefreshingUsersStats(true);
              void onRefreshCommunityStats()
                .then((res) => {
                  if (res) showToast("تم تحديث إحصائيات المستخدمين بنجاح.");
                })
                .finally(() => setIsRefreshingUsersStats(false));
            }}
            publishedEpisodes={stats.publishedEpisodes}
            publishedMovies={stats.publishedMovies}
            drafts={stats.drafts}
            charactersCount={characters.length}
            triviaCount={triviaQuestions.length}
            newsCount={news.length}
            topCommunityRatedWorks={topCommunityRatedWorks.map((entry) => ({
              id: entry.id,
              title: entry.title,
              label: entry.isMovie
                ? `فيلم ${entry.episodeNumber}`
                : `حلقة ${entry.episodeNumber}`,
              average: entry.average,
              count: entry.count,
            }))}
            showToast={showToast}
          />
        )}

        {activeTab === "comments" && (
          <AdminCommentsTab
            memberUser={memberUser}
            isMemberSigningIn={isMemberSigningIn}
            isStaffAuthorized={Boolean(catalogCloudStatus?.staffStatus?.isStaff)}
            onSignInGoogle={onSignInGoogle}
            showToast={showToast}
            onCountChange={setCommentsCount}
          />
        )}

        {activeTab === "moqtada" && (
          <AdminMoqtadaTab
            shows={shows}
            preselectedEpisodeId={moqtadaTargetEpisodeId}
            onClearPreselected={() => setMoqtadaTargetEpisodeId("")}
            onAddEpisode={onAddEpisode}
            showToast={showToast}
          />
        )}

        {activeTab === "customize" && (
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Top Save & Quick Tools Bar */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-red-400" />
                  <span>تخصيص المنصة وغرفة {isAdmin ? "الإدارة" : "المشرفين"}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  تحكم مباشر في شريط الإعلانات، الهوية والألوان، إظهار الأقسام، ومظهر الغرفة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportConfigBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>نسخة احتياطية</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetCustomizationDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>افتراضي</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePlatformConfig()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${roomAccentClasses.tabActive}`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>حفظ جميع التخصيصات</span>
                </button>
              </div>
            </div>

            {/* 1. Live Announcement Banner */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-amber-400" />
                  <h3 className="font-bold text-sm text-white">شريط الإعلان العلوي المباشر</h3>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={announcementEnabled}
                    onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                    className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                  />
                  <span>{announcementEnabled ? "ظاهر للزوار" : "مخفي"}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">نص الإعلان (عربي)</label>
                  <input
                    type="text"
                    value={announcementTextAr}
                    onChange={(e) => setAnnouncementTextAr(e.target.value)}
                    placeholder="مثال: تم رفع الحلقة الجديدة بجودة 1080p!"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">Announcement (English)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={announcementTextEn}
                    onChange={(e) => setAnnouncementTextEn(e.target.value)}
                    placeholder="e.g., New episode uploaded in 1080p!"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">لون شريط الإعلان</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { key: "crimson", label: "أحمر", cls: "bg-red-600" },
                        { key: "amber", label: "كهرماني", cls: "bg-amber-500" },
                        { key: "emerald", label: "أخضر", cls: "bg-emerald-500" },
                        { key: "slate", label: "داكن", cls: "bg-slate-500" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setAnnouncementTone(opt.key)}
                        className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          announcementTone === opt.key
                            ? "border-white text-white bg-white/10"
                            : "border-white/10 text-slate-400 bg-[#07090E]"
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${opt.cls}`} />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">رابط التفاصيل (اختياري)</label>
                  <input
                    type="url"
                    dir="ltr"
                    value={announcementLink}
                    onChange={(e) => setAnnouncementLink(e.target.value)}
                    placeholder="https://t.me/..."
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs font-mono outline-none"
                  />
                </div>
              </div>

              {(announcementTextAr || announcementTextEn) && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs text-center font-semibold ${
                    announcementTone === "amber"
                      ? "bg-amber-950/70 border-amber-500/35 text-amber-100"
                      : announcementTone === "emerald"
                      ? "bg-emerald-950/70 border-emerald-500/35 text-emerald-100"
                      : announcementTone === "slate"
                      ? "bg-slate-900 border-white/15 text-slate-100"
                      : "bg-red-950/75 border-red-500/35 text-red-100"
                  }`}
                >
                  معاينة: {announcementTextAr || announcementTextEn}
                </div>
              )}
            </div>

            {/* 2. Brand Identity & Site Accent Theme */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
              <h3 className="font-bold text-sm text-white flex items-center gap-2 pb-3 border-b border-white/10">
                <Sparkles className="w-4 h-4 text-red-400" />
                <span>هوية المنصة ولون الواجهة الرئيسي</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">اسم المنصة (عربي)</label>
                  <input
                    type="text"
                    value={brandNameAr}
                    onChange={(e) => setBrandNameAr(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">Brand Name (English)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={brandNameEn}
                    onChange={(e) => setBrandNameEn(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">لون التمييز العام للموقع</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { key: "crimson", label: "قرمزي", swatch: "bg-red-600" },
                        { key: "cobalt", label: "أزرق", swatch: "bg-blue-600" },
                        { key: "amber", label: "ذهبي", swatch: "bg-amber-500" },
                        { key: "emerald", label: "زمردي", swatch: "bg-emerald-500" },
                      ] as const
                    ).map((theme) => (
                      <button
                        key={theme.key}
                        type="button"
                        onClick={() => setAccentTheme(theme.key)}
                        className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          accentTheme === theme.key
                            ? "border-white bg-white/10 text-white"
                            : "border-white/10 bg-[#07090E] text-slate-400"
                        }`}
                      >
                        <span className={`w-5 h-5 rounded-full ${theme.swatch} shadow`} />
                        <span>{theme.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">رابط قناة/حساب التواصل (التذييل)</label>
                  <input
                    type="url"
                    dir="ltr"
                    value={telegramUrl}
                    onChange={(e) => setTelegramUrl(e.target.value)}
                    placeholder="https://t.me/detective1196"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs font-mono outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 2b. Site Images, Movies Backgrounds & Character Portraits Customizer (Moderators & Admins) */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <h3 className="font-bold text-sm text-white flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-amber-400" />
                    <span>تخصيص صور الموقع وصور الشخصيات وخلفية الغرفة</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    اختر أي صورة من جهازك أو من مكتبة الموقع أو من صور الشخصيات لتطبيقها على الواجهة أو قسم الأفلام أو خلفية غرفة المشرفين.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("images")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-semibold cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>إضافة صور للموقع</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("characters")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/35 text-red-200 text-[11px] font-semibold cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>إضافة صور شخصيات</span>
                  </button>
                </div>
              </div>

              {/* 4 Customizable Visual Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(
                  [
                    {
                      key: "heroImage" as const,
                      label: "صورة الواجهة الرئيسية للموقع",
                      value: heroImage,
                      set: setHeroImage,
                      defaultVal: "/assets/aistudio/image_4d22f24a.png",
                      hint: "تظهر في أعلى الصفحة الرئيسية",
                    },
                    {
                      key: "roomBgImage" as const,
                      label: "خلفية غرفة المشرفين",
                      value: roomBgImage,
                      set: setRoomBgImage,
                      defaultVal: "",
                      hint: "صورة خلفية شخصية/موقع داخل الغرفة",
                    },
                    {
                      key: "moviesBgLeft" as const,
                      label: "خلفية قسم الأفلام — الصورة 1",
                      value: moviesBgLeft,
                      set: setMoviesBgLeft,
                      defaultVal: "/assets/aistudio/image_901b8024.png",
                      hint: "الجانب الأول من خلفية تبويب الأفلام",
                    },
                    {
                      key: "moviesBgRight" as const,
                      label: "خلفية قسم الأفلام — الصورة 2",
                      value: moviesBgRight,
                      set: setMoviesBgRight,
                      defaultVal: "/assets/aistudio/image_11a6cccc.png",
                      hint: "الجانب الثاني من خلفية تبويب الأفلام",
                    },
                  ] as const
                ).map((slot) => {
                  const preview = resolveImageKey(slot.value, imageLibrary);
                  const isSelected = visualPickerTarget === slot.key;
                  return (
                    <div
                      key={slot.key}
                      onClick={() => setVisualPickerTarget(slot.key)}
                      className={`rounded-xl border p-3 space-y-2.5 cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-white/[0.06] border-amber-400/70"
                          : "bg-[#07090E] border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block truncate">
                            {slot.label}
                          </span>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {slot.hint}
                          </span>
                        </div>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold shrink-0">
                            محدد
                          </span>
                        )}
                      </div>

                      <div className="aspect-video w-full rounded-lg overflow-hidden border border-white/10 bg-black/60 flex items-center justify-center">
                        {preview ? (
                          <img
                            src={preview}
                            alt={slot.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-500">بدون صورة (خلفية داكنة)</span>
                        )}
                      </div>

                      <input
                        type="text"
                        dir="ltr"
                        value={slot.value}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => slot.set(e.target.value)}
                        placeholder="https://... أو مفتاح صورة"
                        className="w-full bg-[#0B0F17] border border-white/15 focus:border-amber-400 rounded-lg px-2.5 py-1.5 text-[11px] text-white font-mono outline-none"
                      />

                      <div
                        className="flex flex-wrap items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>رفع من جهازك</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = async () => {
                                const raw = String(reader.result || "");
                                if (!raw) return;
                                const compressed = await compressImageDataUrl(raw);
                                slot.set(compressed);
                                showToast(`تم تحديث «${slot.label}» — اضغط حفظ لتطبيقها.`);
                              };
                              reader.readAsDataURL(file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {slot.key === "roomBgImage" && slot.value && (
                          <button
                            type="button"
                            onClick={() => slot.set("")}
                            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-red-600/25 border border-white/10 text-slate-300 hover:text-red-200 text-[11px] font-semibold cursor-pointer"
                          >
                            إزالة
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => slot.set(slot.defaultVal)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-[11px] cursor-pointer ms-auto"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>افتراضي</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Unified Quick Picker from Site Library OR Character Portraits */}
              <div className="pt-3 border-t border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    اختيار سريع للصورة المحددة (
                    {visualPickerTarget === "heroImage"
                      ? "صورة الواجهة الرئيسية"
                      : visualPickerTarget === "roomBgImage"
                      ? "خلفية غرفة المشرفين"
                      : visualPickerTarget === "moviesBgLeft"
                      ? "خلفية الأفلام 1"
                      : "خلفية الأفلام 2"}
                    ):
                  </span>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#07090E] border border-white/10 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setVisualPickerSource("site")}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        visualPickerSource === "site"
                          ? "bg-amber-600 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      صور الموقع والمكتبة ({EXPLICIT_IMAGES.length + imageLibrary.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisualPickerSource("characters")}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        visualPickerSource === "characters"
                          ? "bg-red-600 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      صور الشخصيات (
                      {characters.filter((c) => Boolean(resolveImageKey(c.portraitImage, imageLibrary))).length}
                      )
                    </button>
                  </div>
                </div>

                {visualPickerSource === "site" ? (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto pe-1">
                    {[
                      ...EXPLICIT_IMAGES.map((i) => ({ key: i.key, label: i.label, src: i.url })),
                      ...imageLibrary.map((i) => ({
                        key: i.key,
                        label: i.label,
                        src: resolveImageKey(i.url, imageLibrary),
                      })),
                    ]
                      .filter((i) => Boolean(i.src))
                      .map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            if (visualPickerTarget === "heroImage") setHeroImage(item.key);
                            else if (visualPickerTarget === "roomBgImage") setRoomBgImage(item.key);
                            else if (visualPickerTarget === "moviesBgLeft") setMoviesBgLeft(item.key);
                            else setMoviesBgRight(item.key);
                            showToast(`تم اختيار «${item.label}» — اضغط حفظ لتطبيقها.`);
                          }}
                          className="group relative aspect-video rounded-lg overflow-hidden border border-white/15 hover:border-amber-400 bg-black cursor-pointer"
                          title={item.label}
                        >
                          <img
                            src={item.src}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1.5 py-0.5 text-[9px] text-white truncate text-start">
                            {item.label}
                          </span>
                        </button>
                      ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto pe-1">
                    {characters
                      .map((c) => ({
                        id: c.id,
                        label: c.nameAr || c.nameEn,
                        val: c.portraitImage || "",
                        src: resolveImageKey(c.portraitImage, imageLibrary),
                      }))
                      .filter((c) => Boolean(c.src))
                      .map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            if (visualPickerTarget === "heroImage") setHeroImage(ch.val);
                            else if (visualPickerTarget === "roomBgImage") setRoomBgImage(ch.val);
                            else if (visualPickerTarget === "moviesBgLeft") setMoviesBgLeft(ch.val);
                            else setMoviesBgRight(ch.val);
                            showToast(`تم اختيار صورة الشخصية «${ch.label}» — اضغط حفظ لتطبيقها.`);
                          }}
                          className="group relative aspect-square rounded-lg overflow-hidden border border-white/15 hover:border-red-400 bg-black cursor-pointer"
                          title={ch.label}
                        >
                          <img
                            src={ch.src}
                            alt={ch.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1.5 py-0.5 text-[9px] text-white truncate text-start">
                            {ch.label}
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Homepage Section Visibility Toggles */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
              <h3 className="font-bold text-sm text-white flex items-center gap-2 pb-3 border-b border-white/10">
                <LayoutGrid className="w-4 h-4 text-emerald-400" />
                <span>إظهار أو إخفاء أقسام الصفحة الرئيسية</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { label: "الواجهة الرئيسية (Hero)", checked: showHeroSection, set: setShowHeroSection },
                    { label: "شريط الإحصائيات بالأعلى", checked: showMetricsStrip, set: setShowMetricsStrip },
                    { label: "شريط الشخصيات المميزة", checked: showCharactersShowcase, set: setShowCharactersShowcase },
                    { label: "شريط آخر الأخبار", checked: showNewsStrip, set: setShowNewsStrip },
                    { label: "زر ومساعد الدكتور أغاسا", checked: showAgasaButton, set: setShowAgasaButton },
                    { label: "زر اختبار المحقق", checked: showQuizButton, set: setShowQuizButton },
                    { label: "زر عرض تذييل الموقع", checked: showFooterToggle, set: setShowFooterToggle },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#07090E] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer select-none"
                  >
                    <span className="font-semibold">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* 3b. Conan Works Hub ("الأعمال الكونانية") Customization */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-red-400" />
                  <span>تخصيص قسم الأعمال الكونانية (داخل الحلقات)</span>
                </h3>

                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                  <span className="font-semibold">
                    {showConanWorksHub ? "مفعّل قبل الحلقات" : "مخفي"}
                  </span>
                  <input
                    type="checkbox"
                    checked={showConanWorksHub}
                    onChange={(e) => setShowConanWorksHub(e.target.checked)}
                    className="w-4 h-4 accent-red-600 rounded cursor-pointer shrink-0"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-4 items-start">
                {/* Live Poster Preview */}
                <div className="space-y-2">
                  <div className="aspect-[3/4] w-full max-w-[160px] rounded-xl overflow-hidden border border-white/15 bg-[#07090E]">
                    <img
                      src={
                        resolveImageKey(conanWorkPoster, imageLibrary) ||
                        "/assets/aistudio/image_4d22f24a.png"
                      }
                      alt={conanWorkTitleAr || "أنمي كونان"}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setConanWorkPoster("/assets/aistudio/image_4d22f24a.png")}
                    className="w-full max-w-[160px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استعادة الملصق</span>
                  </button>
                </div>

                {/* Fields */}
                <div className="space-y-3 min-w-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-300 block mb-1.5">
                        اسم العمل (عربي)
                      </label>
                      <input
                        type="text"
                        value={conanWorkTitleAr}
                        onChange={(e) => setConanWorkTitleAr(e.target.value)}
                        placeholder="أنمي كونان"
                        className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-300 block mb-1.5">
                        Work Title (English)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={conanWorkTitleEn}
                        onChange={(e) => setConanWorkTitleEn(e.target.value)}
                        placeholder="Detective Conan Anime"
                        className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-300 block mb-1.5">
                        سنوات العرض / الحالة (عربي)
                      </label>
                      <input
                        type="text"
                        value={conanWorkYearsAr}
                        onChange={(e) => setConanWorkYearsAr(e.target.value)}
                        placeholder="1996 – مستمر"
                        className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-300 block mb-1.5">
                        Years / Status (English)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={conanWorkYearsEn}
                        onChange={(e) => setConanWorkYearsEn(e.target.value)}
                        placeholder="1996 – Ongoing"
                        className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5">
                      صورة الملصق (رابط أو مفتاح من مكتبة الصور أو رفع من جهازك)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={conanWorkPoster}
                        onChange={(e) => setConanWorkPoster(e.target.value)}
                        placeholder="/assets/aistudio/image_4d22f24a.png"
                        className="flex-1 min-w-[200px] bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs font-mono outline-none"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>رفع صورة</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = async () => {
                              const raw = String(reader.result || "");
                              if (!raw) return;
                              const compressed = await compressImageDataUrl(raw);
                              setConanWorkPoster(compressed);
                              showToast("تم تحديث صورة الملصق في النموذج — اضغط حفظ لتطبيقها.");
                            };
                            reader.readAsDataURL(file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-300 block mb-1.5">
                        الوصف (عربي)
                      </label>
                      <textarea
                        rows={3}
                        value={conanWorkDescAr}
                        onChange={(e) => setConanWorkDescAr(e.target.value)}
                        className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none resize-y"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-300 block mb-1.5">
                        Description (English)
                      </label>
                      <textarea
                        rows={3}
                        dir="ltr"
                        value={conanWorkDescEn}
                        onChange={(e) => setConanWorkDescEn(e.target.value)}
                        className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-3.5 py-2 text-white text-xs outline-none resize-y"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Room Workspace & Staff Preferences */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
              <h3 className="font-bold text-sm text-white flex items-center gap-2 pb-3 border-b border-white/10">
                <Sliders className="w-4 h-4 text-blue-400" />
                <span>تخصيص مساحة عمل غرفة الإدارة والمشرفين</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">التبويب الافتراضي عند الفتح</label>
                  <select
                    value={defaultRoomTab}
                    onChange={(e) => setDefaultRoomTab(e.target.value as RoomTabKey)}
                    className="w-full bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="list">إدارة الحلقات والأفلام</option>
                    <option value="form">إضافة حلقة أو فيلم</option>
                    <option value="characters">غرفة الشخصيات</option>
                    <option value="news">غرفة الأخبار</option>
                    <option value="trivia">أسئلة الاختبار</option>
                    <option value="users_stats">إحصائيات المستخدمين</option>
                    <option value="comments">إدارة التعليقات</option>
                    <option value="images">مكتبة الصور</option>
                    <option value="moqtada">مشغّل moqtada</option>
                    <option value="customize">تخصيص المنصة</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">كثافة عرض الغرفة (شخصي)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRoomDensityChange("comfortable")}
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        roomDensity === "comfortable"
                          ? "bg-white/15 border-white/40 text-white"
                          : "bg-[#07090E] border-white/10 text-slate-400"
                      }`}
                    >
                      مريح
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRoomDensityChange("compact")}
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        roomDensity === "compact"
                          ? "bg-white/15 border-white/40 text-white"
                          : "bg-[#07090E] border-white/10 text-slate-400"
                      }`}
                    >
                      مضغوط
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">لون أزرار الغرفة (شخصي)</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { key: "crimson", cls: "bg-red-600" },
                        { key: "amber", cls: "bg-amber-500" },
                        { key: "cobalt", cls: "bg-blue-600" },
                        { key: "emerald", cls: "bg-emerald-500" },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        aria-label={c.key}
                        onClick={() => handleRoomAccentChange(c.key)}
                        className={`h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                          roomAccent === c.key ? "border-white bg-white/10" : "border-white/10 bg-[#07090E]"
                        }`}
                      >
                        <span className={`w-4 h-4 rounded-full ${c.cls}`} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="pt-2">
                  <label className="text-xs text-slate-300 block mb-1.5">
                    ملاحظة داخلية مثبتة أعلى غرفة الإدارة والمشرفين (تظهر للفريق فقط)
                  </label>
                  <textarea
                    rows={2}
                    value={staffNoteAr}
                    onChange={(e) => setStaffNoteAr(e.target.value)}
                    placeholder="مثال: يرجى التأكد من فحص رابط Google Drive قبل نشر أي حلقة جديدة."
                    className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none resize-none"
                  />
                </div>
              )}
            </div>

            {/* 5. Maintenance Mode (Admin editable, Moderator read-only status) */}
            <div className="bg-[#0D111A] border border-amber-500/25 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <h3 className="font-bold text-sm text-white">وضع الصيانة المؤقت</h3>
                </div>
                {isAdmin ? (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={maintenanceMode}
                      onChange={(e) => setMaintenanceMode(e.target.checked)}
                      className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                    />
                    <span className={maintenanceMode ? "text-amber-300" : "text-slate-400"}>
                      {maintenanceMode ? "مفعّل حالياً" : "متوقف (الموقع متاح)"}
                    </span>
                  </label>
                ) : (
                  <span
                    className={`text-xs font-semibold ${
                      maintenanceMode ? "text-amber-300" : "text-emerald-400"
                    }`}
                  >
                    {maintenanceMode ? "مفعّل (تعديل المدير فقط)" : "الموقع متاح للزوار"}
                  </span>
                )}
              </div>

              {isAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5">رسالة الصيانة (عربي)</label>
                    <textarea
                      rows={2}
                      value={maintenanceMessageAr}
                      onChange={(e) => setMaintenanceMessageAr(e.target.value)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5">Maintenance Message (EN)</label>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={maintenanceMessageEn}
                      onChange={(e) => setMaintenanceMessageEn(e.target.value)}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none resize-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleSavePlatformConfig()}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${roomAccentClasses.tabActive}`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>حفظ وتطبيق التخصيصات على المنصة</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === "settings" && isAdmin && (
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Periodic Moderator Access Code Rotation & Email Dispatch */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <h3 className="font-bold text-base text-white flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-amber-400" />
                    <span>التدوير الدوري التلقائي لرمز غرفة المشرف</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    يتم توليد رمز دخول عشوائي جديد دورياً على الخادم وإرساله تلقائياً عبر البريد الإلكتروني.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isRotatingNow}
                  onClick={handleRotateNow}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRotatingNow ? "animate-spin" : ""}`} />
                  <span>{isRotatingNow ? "جاري التدوير..." : "تدوير وإرسال الآن"}</span>
                </button>
              </div>

              {oneTimeRotatedCode && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300">
                      رمز المشرف النشط الحالي (ظاهر لمرة واحدة لعدم تهيئة SMTP بعد)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(oneTimeRotatedCode);
                        showToast("تم نسخ رمز المشرف.");
                      }}
                      className="inline-flex items-center gap-1 text-xs text-white bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>نسخ</span>
                    </button>
                  </div>
                  <div className="font-mono text-2xl tracking-[0.35em] font-bold text-white text-center py-1">
                    {oneTimeRotatedCode}
                  </div>
                  <p className="text-[11px] text-slate-300">
                    لإرسال الرمز المتجدد تلقائياً عبر البريد، أضف متغيرات SMTP (SMTP_HOST و SMTP_USER و SMTP_PASS) في إعدادات Secrets.
                  </p>
                </div>
              )}

              {securityOverview && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
                    <span className="text-slate-400 block">آخر تدوير</span>
                    <span className="text-white font-mono mt-1 block">
                      {formatTimestamp(securityOverview.lastRotatedAt)}
                    </span>
                  </div>
                  <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
                    <span className="text-slate-400 block">التدوير القادم</span>
                    <span className="text-amber-400 font-mono mt-1 block">
                      {securityOverview.autoRotateEnabled
                        ? formatTimestamp(securityOverview.nextRotationAt)
                        : "متوقف"}
                    </span>
                  </div>
                  <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
                    <span className="text-slate-400 block">حالة البريد الإلكتروني (SMTP)</span>
                    <span
                      className={`font-semibold mt-1 block ${
                        securityOverview.lastEmailStatus === "sent"
                          ? "text-emerald-400"
                          : securityOverview.smtpConfigured
                          ? "text-amber-400"
                          : "text-slate-400"
                      }`}
                    >
                      {securityOverview.lastEmailStatus === "sent"
                        ? "تم الإرسال بنجاح"
                        : securityOverview.smtpConfigured
                        ? securityOverview.lastEmailStatus
                        : "بانتظار إعداد SMTP"}
                    </span>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveRotationSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-amber-400" />
                      <span>البريد المستلم للرمز المحدّث</span>
                    </label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="moderator@example.com"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-4 py-2.5 text-white text-xs font-mono outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5">فترة التدوير الدوري</label>
                    <select
                      value={rotationIntervalMinutes}
                      onChange={(e) => setRotationIntervalMinutes(Number(e.target.value))}
                      className="w-full bg-[#07090E] border border-white/15 focus:border-amber-500 rounded-lg px-4 py-2.5 text-white text-xs outline-none"
                    >
                      {INTERVAL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoRotateEnabled}
                    onChange={(e) => setAutoRotateEnabled(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                  />
                  <span>تفعيل التدوير الدوري التلقائي وإرسال البريد عند انتهاء المدة</span>
                </label>

                <button
                  type="submit"
                  className="bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold px-5 py-2.5 rounded-lg text-xs cursor-pointer"
                >
                  حفظ إعدادات التدوير
                </button>
              </form>

              {securityOverview && securityOverview.logs.length > 0 && (
                <div className="pt-4 border-t border-white/10 space-y-2">
                  <span className="text-xs font-semibold text-slate-300 block">
                    سجل عمليات التدوير الأخيرة
                  </span>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {securityOverview.logs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#07090E] border border-white/5 rounded-lg px-3 py-2"
                      >
                        <span className="font-mono text-slate-400">
                          {formatTimestamp(log.rotatedAt)}
                        </span>
                        <span className="text-slate-300">{log.recipientEmail}</span>
                        <span
                          className={`font-mono ${
                            log.emailStatus === "sent" ? "text-emerald-400" : "text-amber-400"
                          }`}
                        >
                          {log.reason} · {log.emailStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Hero Customization */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6">
              <h3 className="font-bold text-base text-white mb-1">تخصيص واجهة المنصة الرئيسية</h3>
              <p className="text-xs text-slate-400 mb-5">
                عدّل العنوان الرئيسي والوصف ومفتاح صورة العرض في الصفحة الرئيسية.
              </p>

              <form onSubmit={handleSavePlatformConfig} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">العنوان الرئيسي (عربي)</label>
                  <input
                    type="text"
                    value={heroTitleAr}
                    onChange={(e) => setHeroTitleAr(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">الوصف (عربي)</label>
                  <textarea
                    rows={2}
                    value={heroDescAr}
                    onChange={(e) => setHeroDescAr(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5">Headline (English)</label>
                    <input
                      type="text"
                      value={heroTitleEn}
                      onChange={(e) => setHeroTitleEn(e.target.value)}
                      dir="ltr"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1.5">Description (English)</label>
                    <input
                      type="text"
                      value={heroDescEn}
                      onChange={(e) => setHeroDescEn(e.target.value)}
                      dir="ltr"
                      className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-xs outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">
                    مفتاح صورة الواجهة الرئيسية (Drive ID، رابط، أو اختيار من صورك المرفقة)
                  </label>
                  <input
                    type="text"
                    value={heroImage}
                    onChange={(e) => setHeroImage(e.target.value)}
                    dir="ltr"
                    placeholder="conan-main أو معرف Google Drive"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2 text-white text-xs font-mono outline-none mb-2.5"
                  />
                  <div className="grid grid-cols-3 gap-2.5">
                    {EXPLICIT_IMAGES.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setHeroImage(item.key)}
                        className={`rounded-lg overflow-hidden border cursor-pointer ${
                          heroImage === item.url || heroImage === item.key
                            ? "border-red-500"
                            : "border-white/10"
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={item.label}
                          className="w-full aspect-video object-cover"
                        />
                      </button>
                    ))}
                    {imageLibrary.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setHeroImage(item.key)}
                        className={`rounded-lg overflow-hidden border cursor-pointer ${
                          heroImage === item.key || heroImage === item.url
                            ? "border-amber-500"
                            : "border-white/10"
                        }`}
                      >
                        <img
                          src={resolveImageKey(item.url, imageLibrary)}
                          alt={item.label}
                          className="w-full aspect-video object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="bg-red-600 hover:bg-red-500 text-white font-semibold px-5 py-2.5 rounded-lg text-xs cursor-pointer"
                >
                  حفظ إعدادات الواجهة
                </button>
              </form>
            </div>

            {/* Admin Password Management */}
            <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-1">
                <Key className="w-4 h-4 text-red-400" />
                <h3 className="font-bold text-base text-white">تغيير كلمة مرور غرفة الإدارة</h3>
              </div>
              {securityOverview?.adminManagedByEnv ? (
                <p className="text-xs text-amber-400 mt-2">
                  كلمة مرور الإدارة مُدارة حالياً عبر متغير البيئة ADMIN_PASSCODE على الخادم.
                </p>
              ) : (
                <form onSubmit={handleSavePassword} className="space-y-4 mt-4">
                  <input
                    type="password"
                    required
                    value={currentAdminPassword}
                    onChange={(e) => setCurrentAdminPassword(e.target.value)}
                    placeholder="كلمة المرور الحالية..."
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none font-mono"
                  />
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة المرور الجديدة (6 خانات على الأقل)..."
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 text-white text-sm outline-none font-mono"
                  />
                  <button
                    type="submit"
                    className="bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold px-5 py-2.5 rounded-lg text-xs cursor-pointer"
                  >
                    حفظ كلمة مرور الإدارة
                  </button>
                </form>
              )}
            </div>

            {catalogCloudStatus?.staffStatus.isPrimaryAdmin && (
              <div className="bg-[#0D111A] border border-emerald-500/25 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-base text-white flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-emerald-400" />
                      <span>صلاحيات مشرفي الكتالوج في Firebase</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      امنح مشرفين آخرين صلاحية إضافة وحذف الحلقات في Firestore عبر معرّف حسابهم (UID).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLoadingStaff}
                    onClick={async () => {
                      setIsLoadingStaff(true);
                      try {
                        const rows = await listCatalogStaffMembers();
                        setStaffRecords(rows);
                      } finally {
                        setIsLoadingStaff(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStaff ? "animate-spin" : ""}`} />
                    <span>تحديث القائمة</span>
                  </button>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const uidTrim = newStaffUid.trim();
                    if (!uidTrim) {
                      showToast("يرجى إدخال معرّف UID الخاص بالمشرف.", "error");
                      return;
                    }
                    setIsSavingStaff(true);
                    try {
                      await grantCatalogStaffMember(
                        uidTrim,
                        newStaffRole,
                        newStaffLabel.trim() || "Moderator"
                      );
                      setNewStaffUid("");
                      setNewStaffLabel("");
                      const rows = await listCatalogStaffMembers();
                      setStaffRecords(rows);
                      showToast("تمت إضافة صلاحية المشرف في Firebase بنجاح.");
                    } catch {
                      showToast("تعذر حفظ الصلاحية. تأكد من صحة المعرّف (UID).", "error");
                    } finally {
                      setIsSavingStaff(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
                >
                  <input
                    type="text"
                    value={newStaffUid}
                    onChange={(e) => setNewStaffUid(e.target.value)}
                    placeholder="Firebase User UID..."
                    dir="ltr"
                    className="sm:col-span-5 bg-[#07090E] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                  />
                  <input
                    type="text"
                    value={newStaffLabel}
                    onChange={(e) => setNewStaffLabel(e.target.value)}
                    placeholder="الاسم أو الوصف (اختياري)"
                    className="sm:col-span-3 bg-[#07090E] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                  <select
                    value={newStaffRole}
                    onChange={(e) =>
                      setNewStaffRole(e.target.value === "admin" ? "admin" : "moderator")
                    }
                    className="sm:col-span-2 bg-[#07090E] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white outline-none"
                  >
                    <option value="moderator">مشرف</option>
                    <option value="admin">مدير</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isSavingStaff}
                    className="sm:col-span-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingStaff ? "حفظ..." : "منح الصلاحية"}
                  </button>
                </form>

                {staffRecords.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    {staffRecords.map((rec) => (
                      <div
                        key={rec.uid}
                        className="flex items-center justify-between gap-3 bg-[#07090E] border border-white/10 rounded-lg px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-white block truncate">
                            {rec.label || "مشرف"} ({rec.role === "admin" ? "مدير" : "مشرف"})
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 truncate block" dir="ltr">
                            {rec.uid}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await revokeCatalogStaffMember(rec.uid);
                              setStaffRecords((prev) => prev.filter((item) => item.uid !== rec.uid));
                              showToast("تم سحب صلاحية المشرف.");
                            } catch {
                              showToast("تعذر سحب الصلاحية.", "error");
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white text-[11px] font-medium cursor-pointer shrink-0"
                        >
                          إزالة
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mandatory Explicit Confirmation Dialog Before Broadcasting Gmail Alerts */}
      {broadcastCandidate && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm modal-fade"
          onClick={() => !isSendingBroadcast && setBroadcastCandidate(null)}
        >
          <div
            className="w-full max-w-md bg-[#0D111A] border border-white/15 rounded-2xl p-6 shadow-2xl relative modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={isSendingBroadcast}
              onClick={() => setBroadcastCandidate(null)}
              aria-label="إغلاق"
              className="absolute top-4 left-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  تأكيد إرسال إشعار عبر Gmail للمشتركين
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  سيتم إرسال رسالة بريد إلكتروني عبر حساب Gmail المتصل إلى المشتركين المطابقين لهذا الإصدار.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-2.5 text-xs mb-5">
              <div>
                <span className="text-slate-400 block">الإصدار المعلن عنه:</span>
                <span className="text-white font-bold mt-0.5 block">
                  {broadcastCandidate.showId === "conan-movies" || broadcastCandidate.type === "movie"
                    ? `فيلم ${broadcastCandidate.episodeNumber}`
                    : `حلقة ${broadcastCandidate.episodeNumber}`}{" "}
                  — {broadcastCandidate.title}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                <span className="text-slate-400">الحساب المرسل:</span>
                <span className="font-mono text-emerald-300 truncate" dir="ltr">
                  {gmailConnectedEmail}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">عدد المشتركين المطابقين:</span>
                {isLoadingBroadcastPreview ? (
                  <span className="text-slate-400">جاري الفحص...</span>
                ) : (
                  <span className="font-mono font-bold text-white tabular-nums">
                    {broadcastPreview?.matchingCount ?? 0} / {broadcastPreview?.totalEnabled ?? 0} مشترك
                  </span>
                )}
              </div>
              {broadcastPreview && broadcastPreview.maskedRecipients.length > 0 && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-slate-400 block mb-1">عينة من المستلمين:</span>
                  <p className="text-[11px] font-mono text-slate-300 leading-relaxed" dir="ltr">
                    {broadcastPreview.maskedRecipients.join(", ")}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isSendingBroadcast}
                onClick={() => setBroadcastCandidate(null)}
                className="flex-1 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={
                  isSendingBroadcast ||
                  isLoadingBroadcastPreview ||
                  (broadcastPreview?.matchingCount ?? 0) === 0
                }
                onClick={handleConfirmSendGmailBroadcast}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 rounded-xl text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isSendingBroadcast ? "جاري الإرسال..." : "تأكيد إرسال الإشعارات"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div
          className="fixed inset-0 z-[150] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md bg-[#0E131D] border border-red-500/35 rounded-2xl p-6 shadow-2xl">
            <button
              type="button"
              disabled={isDeletingConfirm}
              onClick={() => setPendingDelete(null)}
              aria-label="إغلاق"
              className="absolute top-4 left-4 text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/35 text-red-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">تأكيد الحذف النهائي</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  هل أنت متأكد من حذف هذا العنصر؟ لا يمكن التراجع عن هذا الإجراء بعد التنفيذ.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#07090E] border border-white/10 p-3.5 mb-5 text-xs space-y-1">
              {pendingDelete.detail && (
                <span className="text-red-400 font-semibold block">{pendingDelete.detail}</span>
              )}
              <p className="text-white font-bold break-words">{pendingDelete.title}</p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isDeletingConfirm}
                onClick={() => setPendingDelete(null)}
                className="flex-1 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingConfirm}
                onClick={async () => {
                  if (!pendingDelete) return;
                  setIsDeletingConfirm(true);
                  try {
                    if (pendingDelete.kind === "episode") {
                      const res = await onDeleteEpisode(pendingDelete.id);
                      if (res && typeof res === "object" && "ok" in res && !res.ok) {
                        showToast(res.error || "تعذر حذف الحلقة.", "error");
                      } else {
                        if (editingEpisodeId === pendingDelete.id) handleResetForm();
                        showToast("تم حذف الحلقة بنجاح.");
                      }
                    } else if (pendingDelete.kind === "character") {
                      const res = await onDeleteCharacter(pendingDelete.id);
                      if (res.ok) {
                        if (editingCharId === pendingDelete.id) resetCharForm();
                        showToast("تم حذف الشخصية من الدليل.");
                      } else {
                        showToast(res.error || "تعذر حذف الشخصية.", "error");
                      }
                    } else if (pendingDelete.kind === "news") {
                      await onDeleteNews(pendingDelete.id);
                      if (editingNewsId === pendingDelete.id) resetNewsForm();
                      showToast("تم حذف الخبر بنجاح.");
                    } else if (pendingDelete.kind === "trivia") {
                      const res = await onDeleteTriviaQuestion(pendingDelete.id);
                      if (res.ok) {
                        if (editingTriviaId === pendingDelete.id) resetTriviaForm();
                        showToast("تم حذف السؤال بنجاح.");
                      } else {
                        showToast(res.error || "تعذر حذف السؤال.", "error");
                      }
                    } else if (pendingDelete.kind === "image") {
                      const res = await onDeleteLibraryImage(pendingDelete.id);
                      if (res.ok) {
                        if (editingImageKey === pendingDelete.id) resetImageForm();
                        showToast("تم حذف الصورة من المكتبة.");
                      } else {
                        showToast(res.error || "تعذر حذف الصورة.", "error");
                      }
                    }
                    setPendingDelete(null);
                  } finally {
                    setIsDeletingConfirm(false);
                  }
                }}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-semibold py-2.5 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingConfirm ? "جاري الحذف..." : "تأكيد الحذف"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
