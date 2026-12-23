import { useState, useEffect, useCallback, useRef } from "react";
import { User } from "firebase/auth";
import {
  Show,
  Episode,
  NewsItem,
  PlatformConfig,
  Role,
  SecurityPublicStatus,
  AdminSecurityOverview,
  ImageLibraryItem,
  TriviaDifficulty,
  TriviaQuestion,
  EpisodeRatingsMap,
  ConanCharacter,
  CommunityStatsSummary,
} from "./types";
import { fetchShowsAndEpisodes, setCachedSpreadsheetId, syncToGoogleSheets } from "./lib/sheets";
import { setMoqtadaAuthToken } from "./lib/moqtadaStorage";
import { trackSiteEvent } from "./lib/activityTracker";
import { getEffectiveMemberIdentity, sanitizeAvatarUrl } from "./lib/memberProfile";
import {
  auth,
  initAuth,
  memberGoogleSignIn,
  logout as firebaseLogout,
  getAccessToken,
} from "./lib/auth";
import {
  CatalogStaffStatus,
  checkCatalogStaffStatus,
  deleteEpisodeFromFirestore,
  loadCatalogFromFirestore,
  reorderShowEpisodesInFirestore,
  seedInitialCatalogToFirestore,
  subscribeCatalogUpdates,
  toggleEpisodeStatusInFirestore,
  upsertEpisodeInFirestore,
  upsertShowInFirestore,
} from "./lib/firestoreCatalog";
import {
  HERO_FEATURE_IMAGE,
  INITIAL_SHOWS,
  PURGED_DEMO_EPISODE_ID_SET,
} from "./lib/initialData";
import { INITIAL_TRIVIA_QUESTIONS } from "./lib/initialTrivia";
import { CONAN_CHARACTERS } from "./lib/charactersData";
import { sanitizeImageRef } from "./utils";
import {
  safeSessionGet,
  safeSessionSet,
  safeStorageGet,
  safeStorageGetJson,
  safeStorageRemove,
  safeStorageSet,
  safeStorageSetJson,
} from "./lib/storage";

const STORAGE_KEY = "conan_archive_v5";
const DELETED_EPISODES_KEY = "conan_deleted_episode_ids";
const PENDING_CATALOG_OPS_KEY = "conan_pending_catalog_ops_v1";
const CONFIG_STORAGE_KEY = "conan_platform_config";
const NEWS_STORAGE_KEY = "conan_news_cache";
const VOTER_TOKEN_STORAGE_KEY = "conan_voter_token";
const LOCAL_RATINGS_STORAGE_KEY = "conan_user_ratings";
const VISITOR_ID_STORAGE_KEY = "conan_visitor_id";
const ALLOWED_CONAN_IDS = new Set(["conan-episodes", "conan-movies"]);

export interface CatalogCloudStatus {
  firestoreSeeded: boolean;
  staffStatus: CatalogStaffStatus;
  pendingOpsCount: number;
  isSyncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}

interface PendingCatalogOps {
  upserts: Record<string, Episode>;
  deletes: string[];
  showUpserts: Record<string, Show>;
  reorderShowIds: string[];
}

const EMPTY_PENDING_OPS: PendingCatalogOps = {
  upserts: {},
  deletes: [],
  showUpserts: {},
  reorderShowIds: [],
};

function readDeletedIds(): string[] {
  const raw = safeStorageGetJson<string[]>(DELETED_EPISODES_KEY, []);
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((id) => typeof id === "string" && id.trim().length > 0)));
}

function writeDeletedIds(ids: Set<string> | string[]): void {
  const arr = Array.from(new Set(Array.isArray(ids) ? ids : Array.from(ids)));
  safeStorageSetJson(DELETED_EPISODES_KEY, arr);
}

function readPendingCatalogOps(): PendingCatalogOps {
  const raw = safeStorageGetJson<Partial<PendingCatalogOps>>(PENDING_CATALOG_OPS_KEY, {});
  return {
    upserts: raw?.upserts && typeof raw.upserts === "object" ? raw.upserts : {},
    deletes: Array.isArray(raw?.deletes) ? raw.deletes.filter((x) => typeof x === "string") : [],
    showUpserts:
      raw?.showUpserts && typeof raw.showUpserts === "object" ? raw.showUpserts : {},
    reorderShowIds: Array.isArray(raw?.reorderShowIds)
      ? raw.reorderShowIds.filter((x) => typeof x === "string")
      : [],
  };
}

function writePendingCatalogOps(ops: PendingCatalogOps): void {
  safeStorageSetJson(PENDING_CATALOG_OPS_KEY, ops);
}

function countPendingOps(ops: PendingCatalogOps): number {
  return (
    Object.keys(ops.upserts).length +
    ops.deletes.length +
    Object.keys(ops.showUpserts).length +
    ops.reorderShowIds.length
  );
}

function getOrCreateVisitorId(): string {
  const existing = safeStorageGet(VISITOR_ID_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const generated = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  safeStorageSet(VISITOR_ID_STORAGE_KEY, generated);
  return generated;
}

function readLocalRatingsBackup(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LOCAL_RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 5) {
        out[k] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function getInitialEpisodeRatings(): EpisodeRatingsMap {
  const localMap = readLocalRatingsBackup();
  const out: EpisodeRatingsMap = {};
  for (const [epId, rating] of Object.entries(localMap)) {
    out[epId] = { average: rating, count: 1, myRating: rating };
  }
  return out;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  heroTitleAr: "كل قضايا وأفلام المحقق كونان في منصة واحدة",
  heroTitleEn: "Every Detective Conan Case and Film in One Cinema Vault",
  heroDescAr:
    "مشاهدة مباشرة وسريعة لحلقات الأنمي، الحلقات الخاصة، والأفلام السينمائية الكاملة عبر مشغل Google Drive ومشغل MEGA المدمجين.",
  heroDescEn:
    "Stream Detective Conan episodes, multi-hour specials, and theatrical movies directly through our integrated Google Drive and MEGA players.",
  heroImage: HERO_FEATURE_IMAGE,
  brandNameAr: "المتحري الصغير · Mothari",
  brandNameEn: "Little Detective · Mothari",
  accentTheme: "crimson",
  telegramUrl: "https://t.me/detective1196",
  announcementEnabled: false,
  announcementTextAr: "",
  announcementTextEn: "",
  announcementTone: "crimson",
  announcementLink: "",
  showHeroSection: true,
  showMetricsStrip: true,
  showCharactersShowcase: true,
  showNewsStrip: true,
  showAgasaButton: true,
  showQuizButton: true,
  showFooterToggle: true,
  showConanWorksHub: true,
  conanWorkTitleAr: "أنمي كونان",
  conanWorkTitleEn: "Detective Conan Anime",
  conanWorkDescAr:
    "السلسلة الأساسية الكاملة للمحقق كونان — رحلة شينتشي كودو في حل أخطر القضايا ومواجهة المنظمة السوداء. ادخل الآن لتصفح جميع الحلقات، المواسم، والأركات المختارة.",
  conanWorkDescEn:
    "The complete flagship Detective Conan anime series following Shinichi Kudo as he solves intricate mysteries and confronts the Black Organization.",
  conanWorkPoster: "/assets/aistudio/image_4d22f24a.png",
  conanWorkYearsAr: "1996 – مستمر",
  conanWorkYearsEn: "1996 – Ongoing",
  moviesBgLeft: "/assets/aistudio/image_901b8024.png",
  moviesBgRight: "/assets/aistudio/image_11a6cccc.png",
  roomBgImage: "",
  staffNoteAr: "",
  defaultRoomTab: "list",
  maintenanceMode: false,
  maintenanceMessageAr:
    "نجري حالياً تحديثات وصيانة سريعة للمنصة لتحسين تجربة المشاهدة. سنعود للعمل خلال دقائق.",
  maintenanceMessageEn:
    "We are performing a quick update to improve your streaming experience. We will be back shortly.",
};

function isLegacyOrRemovedVideoUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes("commondatastorage.googleapis.com") ||
    lower.includes("oceans.mp4") ||
    lower.startsWith("/assets/videos/") ||
    lower.startsWith("/api/media/") ||
    lower.startsWith("idb-media://")
  );
}

function sanitizeEpisodeVideoUrl(ep: Episode): Episode {
  const cleanWatchLinks = (ep.watchLinks || []).filter(
    (w) => Boolean(w?.url) && !isLegacyOrRemovedVideoUrl(w.url)
  );
  const cleanPrimary = isLegacyOrRemovedVideoUrl(ep.link)
    ? cleanWatchLinks[0]?.url || ""
    : ep.link || "";

  return {
    ...ep,
    link: cleanPrimary,
    watchLinks: cleanWatchLinks,
  };
}

function sanitizeShowImages(show: Show): Show {
  return {
    ...show,
    coverImage: sanitizeImageRef(show.coverImage),
    episodes: (show.episodes || []).map((ep) =>
      sanitizeEpisodeVideoUrl({
        ...ep,
        coverImage: sanitizeImageRef(ep.coverImage),
      })
    ),
  };
}

function getStoredPlatformConfig(): PlatformConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_PLATFORM_CONFIG,
        ...parsed,
        heroImage: sanitizeImageRef(parsed.heroImage ?? DEFAULT_PLATFORM_CONFIG.heroImage),
        conanWorkPoster:
          sanitizeImageRef(parsed.conanWorkPoster ?? DEFAULT_PLATFORM_CONFIG.conanWorkPoster) ||
          DEFAULT_PLATFORM_CONFIG.conanWorkPoster,
        moviesBgLeft:
          sanitizeImageRef(parsed.moviesBgLeft ?? DEFAULT_PLATFORM_CONFIG.moviesBgLeft) ||
          DEFAULT_PLATFORM_CONFIG.moviesBgLeft,
        moviesBgRight:
          sanitizeImageRef(parsed.moviesBgRight ?? DEFAULT_PLATFORM_CONFIG.moviesBgRight) ||
          DEFAULT_PLATFORM_CONFIG.moviesBgRight,
        roomBgImage: sanitizeImageRef(parsed.roomBgImage ?? ""),
      };
    }
  } catch {
    // Fallback to default config
  }
  return DEFAULT_PLATFORM_CONFIG;
}

function isConanShow(show: Show): boolean {
  if (!show || !show.id) return false;
  if (ALLOWED_CONAN_IDS.has(show.id)) return true;
  const text = `${show.id} ${show.title}`.toLowerCase();
  return text.includes("conan") || text.includes("كونان");
}

function isPurgedDemoEpisode(ep: Pick<Episode, "id" | "showId" | "episodeNumber">): boolean {
  if (!ep?.id) return false;
  if (PURGED_DEMO_EPISODE_ID_SET.has(ep.id)) return true;
  return (
    ep.showId === "conan-episodes" &&
    ep.id.startsWith("conan-ep-") &&
    ep.episodeNumber !== 1223 &&
    ep.episodeNumber !== 1224
  );
}

function applyTombstonesAndPendingOps(
  baseShows: Show[],
  deletedIds: Set<string>,
  pending: PendingCatalogOps
): Show[] {
  const combinedDeletes = new Set<string>(deletedIds);
  for (const d of pending.deletes) combinedDeletes.add(d);

  const showMap = new Map<string, Show>();
  for (const show of baseShows) {
    if (!isConanShow(show)) continue;
    const cleaned = sanitizeShowImages(show);
    showMap.set(cleaned.id, {
      ...cleaned,
      episodes: cleaned.episodes.filter(
        (ep) => !combinedDeletes.has(ep.id) && !isPurgedDemoEpisode(ep)
      ),
    });
  }

  for (const [showId, pendingShow] of Object.entries(pending.showUpserts)) {
    if (!showMap.has(showId) && isConanShow(pendingShow)) {
      showMap.set(showId, sanitizeShowImages(pendingShow));
    }
  }

  for (const ep of Object.values(pending.upserts)) {
    if (!ep?.id || combinedDeletes.has(ep.id)) continue;
    const targetShowId = ep.showId || "conan-episodes";
    const existingShow = showMap.get(targetShowId) || Array.from(showMap.values())[0];
    if (!existingShow) continue;

    const cleanEp = sanitizeEpisodeVideoUrl({
      ...ep,
      showId: existingShow.id,
      coverImage: sanitizeImageRef(ep.coverImage),
    });

    const filteredEps = existingShow.episodes.filter((item) => item.id !== cleanEp.id);
    const prevIdx = existingShow.episodes.findIndex((item) => item.id === cleanEp.id);
    if (prevIdx >= 0) {
      filteredEps.splice(prevIdx, 0, cleanEp);
    } else {
      filteredEps.unshift(cleanEp);
    }
    showMap.set(existingShow.id, { ...existingShow, episodes: filteredEps });
  }

  return Array.from(showMap.values());
}

function mergeShowsFromServerAndCloud(
  cloudShows: Show[],
  serverShows: Show[],
  deletedIds: Set<string>,
  pending: PendingCatalogOps
): Show[] {
  const combinedDeletes = new Set<string>(deletedIds);
  for (const d of pending.deletes) combinedDeletes.add(d);

  const mergedBase = applyTombstonesAndPendingOps(cloudShows, deletedIds, pending);
  if (!serverShows || serverShows.length === 0) return mergedBase;

  const showMap = new Map<string, Show>();
  for (const s of mergedBase) {
    showMap.set(s.id, { ...s, episodes: [...s.episodes] });
  }

  for (const srvShow of serverShows) {
    if (!isConanShow(srvShow)) continue;
    const cleanedSrvShow = sanitizeShowImages(srvShow);
    let targetShow = showMap.get(cleanedSrvShow.id);
    if (!targetShow) {
      const filteredEps = cleanedSrvShow.episodes.filter((ep) => ep?.id && !combinedDeletes.has(ep.id));
      showMap.set(cleanedSrvShow.id, { ...cleanedSrvShow, episodes: filteredEps });
      continue;
    }

    const existingIds = new Set(targetShow.episodes.map((e) => e.id));
    const missingFromCloud = cleanedSrvShow.episodes.filter(
      (ep) =>
        ep?.id &&
        !combinedDeletes.has(ep.id) &&
        !isPurgedDemoEpisode(ep) &&
        !existingIds.has(ep.id)
    );
    if (missingFromCloud.length > 0) {
      showMap.set(targetShow.id, {
        ...targetShow,
        episodes: [...missingFromCloud, ...targetShow.episodes],
      });
    }
  }

  return Array.from(showMap.values());
}

function getLocalStoredShows(): Show[] {
  const deletedSet = new Set(readDeletedIds());
  const pending = readPendingCatalogOps();
  try {
    localStorage.removeItem("mothari_shows_cache");
    localStorage.removeItem("conan_archive_v3");
    localStorage.removeItem("conan_archive_v4");
    localStorage.removeItem("clean_role");
    localStorage.removeItem("mothari_admin_password");
    localStorage.removeItem("conan_moderator_code");
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return applyTombstonesAndPendingOps(parsed, deletedSet, pending);
      }
    }
  } catch (e) {
    console.warn("Failed to parse local stored shows:", e);
  }
  return applyTombstonesAndPendingOps(INITIAL_SHOWS, deletedSet, pending);
}

function mapFirebaseAuthError(error: unknown): string | null {
  const code = (error as { code?: string })?.code || "";
  if (code === "auth/cancelled-popup-request") {
    return null;
  }
  if (code === "auth/popup-closed-by-user") {
    return "تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. يمكنك المحاولة مجدداً أو المتابعة كضيف.";
  }
  if (code === "auth/popup-blocked") {
    return "قام المتصفح بحظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً، أو فتح التطبيق في نافذة مستقلة.";
  }
  if (code === "auth/unauthorized-domain") {
    return `نطاق المعاينة الحالي (${window.location.hostname}) غير مضاف ضمن النطاقات المصرح بها في إعدادات Firebase Authentication.`;
  }
  if (code === "auth/network-request-failed") {
    return "تعذر الاتصال بخدمة المصادقة. تحقق من الاتصال بالإنترنت ثم حاول مرة أخرى.";
  }
  return "تعذر إتمام تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.";
}

function getLocalStoredNews(): NewsItem[] {
  try {
    const raw = localStorage.getItem(NEWS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((n: NewsItem) => ({
          ...n,
          image: sanitizeImageRef(n.image),
        }));
      }
    }
  } catch (e) {
    console.warn("Failed to parse local stored news:", e);
  }
  return [];
}

interface BootstrapPayload {
  config?: { spreadsheetId?: string; lastSyncError?: string | null };
  platformConfig?: Partial<PlatformConfig> | null;
  securityStatus?: SecurityPublicStatus;
  images?: ImageLibraryItem[];
  trivia?: TriviaQuestion[];
  characters?: ConanCharacter[];
  voterToken?: string;
  ratings?: EpisodeRatingsMap;
  shows?: Show[];
  news?: NewsItem[];
}

let inflightBootstrapPromise: Promise<BootstrapPayload | null> | null = null;
let inflightBootstrapAt = 0;

function fetchSharedBootstrap(voterToken: string): Promise<BootstrapPayload | null> {
  const now = Date.now();
  if (inflightBootstrapPromise && now - inflightBootstrapAt < 3000) {
    return inflightBootstrapPromise;
  }
  inflightBootstrapAt = now;
  const reqPromise = fetch("/api/bootstrap", {
    headers: voterToken ? { "X-Voter-Token": voterToken } : undefined,
  })
    .then(async (res) => {
      if (!res.ok) return null;
      return (await res.json()) as BootstrapPayload;
    })
    .catch((err) => {
      console.warn("Bootstrap request failed:", err);
      return null;
    })
    .finally(() => {
      window.setTimeout(() => {
        if (inflightBootstrapPromise === reqPromise) {
          inflightBootstrapPromise = null;
        }
      }, 3000);
    });
  inflightBootstrapPromise = reqPromise;
  return reqPromise;
}

export function useStore() {
  const [shows, setShows] = useState<Show[]>(getLocalStoredShows);
  const [news, setNews] = useState<NewsItem[]>(getLocalStoredNews);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(getStoredPlatformConfig);

  const showsRef = useRef<Show[]>(shows);
  useEffect(() => {
    showsRef.current = shows;
  }, [shows]);

  const deletedIdsRef = useRef<Set<string>>(new Set(readDeletedIds()));
  const firestoreSeededRef = useRef<boolean>(false);
  const serverShowsRef = useRef<Show[]>([]);
  const purgingDemoIdsRef = useRef<Set<string>>(new Set());

  const [catalogCloudStatus, setCatalogCloudStatus] = useState<CatalogCloudStatus>(() => ({
    firestoreSeeded: false,
    staffStatus: {
      signedIn: false,
      emailVerified: false,
      isStaff: false,
      isPrimaryAdmin: false,
      uid: null,
      email: null,
    },
    pendingOpsCount: countPendingOps(readPendingCatalogOps()),
    isSyncing: false,
    lastSyncedAt: null,
    lastError: null,
  }));

  // In-memory session token and role (never stored in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [role, setRole] = useState<Role>("guest");

  useEffect(() => {
    setMoqtadaAuthToken(authToken);
  }, [authToken]);
  const [securityStatus, setSecurityStatus] = useState<SecurityPublicStatus | null>(null);

  const [memberUser, setMemberUser] = useState<User | null>(null);
  const [isMemberSigningIn, setIsMemberSigningIn] = useState(false);
  const [memberAuthError, setMemberAuthError] = useState<string | null>(null);

  const [authInitialized, setAuthInitialized] = useState(false);
  const [spreadsheetId, setSpreadsheetId] = useState<string>("");
  const [loadingConfig, setLoadingConfig] = useState<boolean>(false);
  const [spreadsheetError, setSpreadsheetError] = useState<string | null>(null);
  const [imageLibrary, setImageLibrary] = useState<ImageLibraryItem[]>([]);
  const [triviaQuestions, setTriviaQuestions] = useState<TriviaQuestion[]>(INITIAL_TRIVIA_QUESTIONS);
  const [characters, setCharacters] = useState<ConanCharacter[]>(CONAN_CHARACTERS);
  const [episodeRatings, setEpisodeRatings] = useState<EpisodeRatingsMap>(getInitialEpisodeRatings);
  const [communityStats, setCommunityStats] = useState<CommunityStatsSummary | null>(null);

  const commitShows = useCallback((nextShows: Show[]) => {
    const cleaned = nextShows.filter(isConanShow).map(sanitizeShowImages);
    showsRef.current = cleaned;
    setShows(cleaned);
    safeStorageSetJson(STORAGE_KEY, cleaned);
    return cleaned;
  }, []);

  const updatePendingOps = useCallback((mutator: (ops: PendingCatalogOps) => PendingCatalogOps) => {
    const next = mutator(readPendingCatalogOps());
    writePendingCatalogOps(next);
    setCatalogCloudStatus((prev) => ({
      ...prev,
      pendingOpsCount: countPendingOps(next),
    }));
    return next;
  }, []);

  const flushPendingOpsToFirestore = useCallback(
    async (currentShows: Show[]): Promise<boolean> => {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      setCatalogCloudStatus((prev) => ({ ...prev, staffStatus: staff }));
      if (!staff.isStaff) return false;

      setCatalogCloudStatus((prev) => ({ ...prev, isSyncing: true, lastError: null }));
      try {
        // Ensure Firestore is seeded first if not yet seeded
        if (!firestoreSeededRef.current) {
          const check = await loadCatalogFromFirestore(false);
          if (!check.seeded) {
            await seedInitialCatalogToFirestore(
              currentShows,
              Array.from(deletedIdsRef.current)
            );
            firestoreSeededRef.current = true;
            writePendingCatalogOps(EMPTY_PENDING_OPS);
            setCatalogCloudStatus((prev) => ({
              ...prev,
              firestoreSeeded: true,
              pendingOpsCount: 0,
              isSyncing: false,
              lastSyncedAt: Date.now(),
              lastError: null,
            }));
            return true;
          }
          firestoreSeededRef.current = true;
        }

        const pending = readPendingCatalogOps();
        if (countPendingOps(pending) === 0) {
          setCatalogCloudStatus((prev) => ({
            ...prev,
            firestoreSeeded: true,
            isSyncing: false,
          }));
          return true;
        }

        for (const show of Object.values(pending.showUpserts)) {
          await upsertShowInFirestore(show);
        }

        for (const epId of pending.deletes) {
          const parentShow = currentShows.find((s) =>
            s.episodes.some((e) => e.id === epId)
          );
          await deleteEpisodeFromFirestore(parentShow?.id || "conan-episodes", epId);
        }

        for (const ep of Object.values(pending.upserts)) {
          if (pending.deletes.includes(ep.id)) continue;
          const targetShowId = ep.showId || "conan-episodes";
          const parentShow =
            currentShows.find((s) => s.id === targetShowId) ||
            currentShows[0] ||
            INITIAL_SHOWS[0];
          await upsertEpisodeInFirestore(parentShow, ep);
        }

        for (const showId of pending.reorderShowIds) {
          const targetShow = currentShows.find((s) => s.id === showId);
          if (targetShow) {
            await reorderShowEpisodesInFirestore(targetShow, targetShow.episodes);
          }
        }

        writePendingCatalogOps(EMPTY_PENDING_OPS);
        setCatalogCloudStatus((prev) => ({
          ...prev,
          firestoreSeeded: true,
          pendingOpsCount: 0,
          isSyncing: false,
          lastSyncedAt: Date.now(),
          lastError: null,
        }));
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to sync catalog to Firestore";
        setCatalogCloudStatus((prev) => ({
          ...prev,
          isSyncing: false,
          lastError: msg,
        }));
        return false;
      }
    },
    []
  );

  const refreshCatalogFromFirestore = useCallback(
    async (overrideUser?: User | null) => {
      const staff = await checkCatalogStaffStatus(overrideUser);
      setCatalogCloudStatus((prev) => ({ ...prev, staffStatus: staff }));
      try {
        const cloud = await loadCatalogFromFirestore(staff.isStaff);
        const mergedDeleted = new Set(deletedIdsRef.current);
        for (const tid of cloud.tombstones) mergedDeleted.add(tid);
        for (const pid of cloud.purgedDemoEpisodeIds) mergedDeleted.add(pid);
        const pending = readPendingCatalogOps();
        for (const d of pending.deletes) mergedDeleted.add(d);
        deletedIdsRef.current = mergedDeleted;
        writeDeletedIds(mergedDeleted);

        if (cloud.seeded && cloud.shows.length > 0) {
          firestoreSeededRef.current = true;
          const mergedShows = mergeShowsFromServerAndCloud(
            cloud.shows,
            serverShowsRef.current,
            mergedDeleted,
            pending
          );
          commitShows(mergedShows);
          setCatalogCloudStatus((prev) => ({
            ...prev,
            firestoreSeeded: true,
            lastSyncedAt: Date.now(),
            lastError: null,
          }));
          if (staff.isStaff && cloud.purgedDemoEpisodeIds.length > 0) {
            const toDelete = cloud.purgedDemoEpisodeIds.filter(
              (id) => !purgingDemoIdsRef.current.has(id)
            );
            if (toDelete.length > 0) {
              toDelete.forEach((id) => purgingDemoIdsRef.current.add(id));
              void Promise.allSettled(
                toDelete.map((id) => deleteEpisodeFromFirestore("conan-episodes", id))
              );
            }
          }
          if (staff.isStaff && countPendingOps(pending) > 0) {
            void flushPendingOpsToFirestore(mergedShows);
          }
        } else {
          firestoreSeededRef.current = false;
          const prunedLocal = applyTombstonesAndPendingOps(
            showsRef.current,
            mergedDeleted,
            pending
          );
          commitShows(prunedLocal);
          setCatalogCloudStatus((prev) => ({
            ...prev,
            firestoreSeeded: false,
          }));
          if (staff.isStaff) {
            void flushPendingOpsToFirestore(prunedLocal);
          }
        }
      } catch (err) {
        console.warn("Firestore catalog refresh skipped or failed:", err);
      }
    },
    [commitShows, flushPendingOpsToFirestore]
  );

  const syncCatalogNowToFirestore = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    const staff = await checkCatalogStaffStatus(auth.currentUser);
    setCatalogCloudStatus((prev) => ({ ...prev, staffStatus: staff }));
    if (!staff.isStaff) {
      return {
        ok: false,
        error: staff.signedIn
          ? "هذا الحساب غير مخوّل لتعديل كتالوج Firebase. سجّل بحساب الإدارة الرسمي أو أضف UID من الإعدادات."
          : "يرجى تسجيل الدخول بحساب Google المعتمد لتفعيل المزامنة السحابية.",
      };
    }
    const ok = await flushPendingOpsToFirestore(showsRef.current);
    if (!ok) {
      return { ok: false, error: "تعذر إتمام المزامنة مع Firebase Firestore." };
    }
    await refreshCatalogFromFirestore(auth.currentUser);
    return { ok: true };
  }, [flushPendingOpsToFirestore, refreshCatalogFromFirestore]);

  const ensureVoterToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const existing = forceRefresh ? "" : safeStorageGet(VOTER_TOKEN_STORAGE_KEY) || "";
    try {
      const res = await fetch("/api/ratings/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(existing ? { "X-Voter-Token": existing } : {}),
        },
        body: JSON.stringify(existing ? { token: existing } : {}),
      });
      if (!res.ok) return existing || null;
      const data = await res.json();
      if (typeof data?.token === "string" && data.token) {
        safeStorageSet(VOTER_TOKEN_STORAGE_KEY, data.token);
        return data.token;
      }
      return existing || null;
    } catch {
      return safeStorageGet(VOTER_TOKEN_STORAGE_KEY);
    }
  }, []);

  const refreshEpisodeRatings = useCallback(async () => {
    try {
      const token = await ensureVoterToken();
      const res = await fetch("/api/ratings", {
        headers: token ? { "X-Voter-Token": token } : undefined,
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ratings && typeof data.ratings === "object") {
          const serverRatings = data.ratings as EpisodeRatingsMap;
          setEpisodeRatings(serverRatings);
          const myBackup: Record<string, number> = {};
          for (const [epId, summary] of Object.entries(serverRatings)) {
            if (summary && typeof summary.myRating === "number" && summary.myRating >= 1) {
              myBackup[epId] = summary.myRating;
            }
          }
          safeStorageSetJson(LOCAL_RATINGS_STORAGE_KEY, myBackup);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch episode ratings:", err);
    }
  }, [ensureVoterToken]);

  const refreshTriviaQuestions = useCallback(
    async (overrideToken?: string | null, overrideRole?: Role) => {
      const activeToken = overrideToken !== undefined ? overrideToken : authToken;
      const activeRole = overrideRole !== undefined ? overrideRole : role;
      const canManage =
        Boolean(activeToken) && (activeRole === "admin" || activeRole === "moderator");
      try {
        const res = await fetch(canManage ? "/api/trivia/manage" : "/api/trivia", {
          headers: canManage && activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.questions)) {
            setTriviaQuestions(data.questions as TriviaQuestion[]);
          }
        }
      } catch (err) {
        console.warn("Failed to fetch trivia questions:", err);
      }
    },
    [authToken, role]
  );

  const refreshImageLibrary = useCallback(async () => {
    try {
      const res = await fetch("/api/images");
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data?.images) ? data.images : [];
        setImageLibrary(
          items.map((item: ImageLibraryItem) => ({
            ...item,
            url: sanitizeImageRef(item.url),
          }))
        );
      }
    } catch (err) {
      console.warn("Failed to fetch image library:", err);
    }
  }, []);

  const refreshSecurityStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/security/public-status");
      if (res.ok) {
        const data = (await res.json()) as SecurityPublicStatus;
        setSecurityStatus(data);
        return data;
      }
    } catch (err) {
      console.warn("Failed to fetch security status:", err);
    }
    return null;
  }, []);

  const refreshCharacters = useCallback(async () => {
    try {
      const res = await fetch("/api/characters");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.characters)) {
          setCharacters(
            (data.characters as ConanCharacter[]).map((c) => ({
              ...c,
              portraitImage: sanitizeImageRef(c.portraitImage),
            }))
          );
        }
      }
    } catch (err) {
      console.warn("Failed to fetch characters:", err);
    }
  }, []);

  const refreshCommunityStats = useCallback(
    async (overrideToken?: string | null, overrideRole?: Role): Promise<CommunityStatsSummary | null> => {
      const activeToken = overrideToken !== undefined ? overrideToken : authToken;
      const activeRole = overrideRole !== undefined ? overrideRole : role;
      const canView =
        Boolean(activeToken) && (activeRole === "admin" || activeRole === "moderator");
      if (!canView || !activeToken) {
        setCommunityStats(null);
        return null;
      }
      try {
        const res = await fetch("/api/stats/summary", {
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as CommunityStatsSummary;
          setCommunityStats(data);
          return data;
        }
      } catch (err) {
        console.warn("Failed to fetch community stats:", err);
      }
      return null;
    },
    [authToken, role]
  );

  const lastVisitPingAtRef = useRef<number>(0);

  const recordVisitPing = useCallback(
    async (opts?: {
      layoutMode?: "desktop" | "phone";
      accountType?: "google" | "guest";
      countVisit?: boolean;
      user?: User | null;
    }) => {
      try {
        const now = Date.now();
        if (now - lastVisitPingAtRef.current < 3000 && opts?.countVisit !== false) {
          return;
        }
        lastVisitPingAtRef.current = now;
        const visitorId = getOrCreateVisitorId();
        const domPhone =
          typeof document !== "undefined" &&
          document.documentElement.dataset.phoneMode === "true";
        const layoutMode =
          opts?.layoutMode ||
          (domPhone || safeStorageGet("conan_phone_mode") === "true" ? "phone" : "desktop");
        const activeUser = opts?.user ?? auth.currentUser;
        const accountType = opts?.accountType || (activeUser ? "google" : "guest");
        const countVisit = opts?.countVisit ?? true;
        const identity = getEffectiveMemberIdentity(activeUser);
        await fetch("/api/stats/visit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visitorId,
            layoutMode,
            accountType,
            countVisit,
            accountUid: activeUser?.uid || "",
            accountName: identity.displayName,
            accountEmail: activeUser?.email || "",
            accountPhoto: sanitizeAvatarUrl(identity.photoURL),
          }),
        });
      } catch {
        /* non-blocking analytics ping */
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    const alreadyPingedSession = safeSessionGet("conan_visit_pinged") === "1";
    if (!alreadyPingedSession) {
      safeSessionSet("conan_visit_pinged", "1");
    }

    const loadFirestoreFirstTask = refreshCatalogFromFirestore(auth.currentUser);
    const existingVoterToken = safeStorageGet(VOTER_TOKEN_STORAGE_KEY) || "";

    const loadBootstrapTask = fetchSharedBootstrap(existingVoterToken)
      .then(async (boot) => {
        if (!active || !boot) return;

        const sheetId = boot.config?.spreadsheetId || "";
        setSpreadsheetId(sheetId);
        setCachedSpreadsheetId(sheetId);
        if (boot.config?.lastSyncError) {
          setSpreadsheetError(boot.config.lastSyncError);
        }

        if (boot.securityStatus) {
          setSecurityStatus(boot.securityStatus);
        }

        if (Array.isArray(boot.images)) {
          setImageLibrary(
            boot.images.map((item: ImageLibraryItem) => ({
              ...item,
              url: sanitizeImageRef(item.url),
            }))
          );
        }

        if (Array.isArray(boot.trivia)) {
          setTriviaQuestions(boot.trivia as TriviaQuestion[]);
        }

        if (Array.isArray(boot.characters)) {
          setCharacters(
            (boot.characters as ConanCharacter[]).map((c) => ({
              ...c,
              portraitImage: sanitizeImageRef(c.portraitImage),
            }))
          );
        }

        if (typeof boot.voterToken === "string" && boot.voterToken) {
          safeStorageSet(VOTER_TOKEN_STORAGE_KEY, boot.voterToken);
        }

        if (boot.ratings && typeof boot.ratings === "object") {
          const serverRatings = boot.ratings as EpisodeRatingsMap;
          setEpisodeRatings(serverRatings);
          const myBackup: Record<string, number> = {};
          for (const [epId, summary] of Object.entries(serverRatings)) {
            if (summary && typeof summary.myRating === "number" && summary.myRating >= 1) {
              myBackup[epId] = summary.myRating;
            }
          }
          safeStorageSetJson(LOCAL_RATINGS_STORAGE_KEY, myBackup);
        }

        if (boot.platformConfig && typeof boot.platformConfig === "object") {
          const serverCfg = boot.platformConfig as Partial<PlatformConfig>;
          setPlatformConfig((prev) => {
            const merged: PlatformConfig = {
              ...DEFAULT_PLATFORM_CONFIG,
              ...prev,
              ...serverCfg,
              heroTitleAr: serverCfg.heroTitleAr || prev.heroTitleAr,
              heroTitleEn: serverCfg.heroTitleEn || prev.heroTitleEn,
              heroDescAr: serverCfg.heroDescAr || prev.heroDescAr,
              heroDescEn: serverCfg.heroDescEn || prev.heroDescEn,
              heroImage:
                serverCfg.heroImage !== undefined
                  ? sanitizeImageRef(serverCfg.heroImage) || DEFAULT_PLATFORM_CONFIG.heroImage
                  : prev.heroImage,
              brandNameAr: serverCfg.brandNameAr || DEFAULT_PLATFORM_CONFIG.brandNameAr,
              brandNameEn: serverCfg.brandNameEn || DEFAULT_PLATFORM_CONFIG.brandNameEn,
              telegramUrl: serverCfg.telegramUrl || DEFAULT_PLATFORM_CONFIG.telegramUrl,
              showConanWorksHub:
                serverCfg.showConanWorksHub !== undefined
                  ? Boolean(serverCfg.showConanWorksHub)
                  : prev.showConanWorksHub ?? true,
              conanWorkTitleAr:
                serverCfg.conanWorkTitleAr ||
                prev.conanWorkTitleAr ||
                DEFAULT_PLATFORM_CONFIG.conanWorkTitleAr,
              conanWorkTitleEn:
                serverCfg.conanWorkTitleEn ||
                prev.conanWorkTitleEn ||
                DEFAULT_PLATFORM_CONFIG.conanWorkTitleEn,
              conanWorkDescAr:
                serverCfg.conanWorkDescAr ||
                prev.conanWorkDescAr ||
                DEFAULT_PLATFORM_CONFIG.conanWorkDescAr,
              conanWorkDescEn:
                serverCfg.conanWorkDescEn ||
                prev.conanWorkDescEn ||
                DEFAULT_PLATFORM_CONFIG.conanWorkDescEn,
              conanWorkPoster:
                serverCfg.conanWorkPoster
                  ? sanitizeImageRef(serverCfg.conanWorkPoster) ||
                    DEFAULT_PLATFORM_CONFIG.conanWorkPoster
                  : prev.conanWorkPoster || DEFAULT_PLATFORM_CONFIG.conanWorkPoster,
              conanWorkYearsAr:
                serverCfg.conanWorkYearsAr ||
                prev.conanWorkYearsAr ||
                DEFAULT_PLATFORM_CONFIG.conanWorkYearsAr,
              conanWorkYearsEn:
                serverCfg.conanWorkYearsEn ||
                prev.conanWorkYearsEn ||
                DEFAULT_PLATFORM_CONFIG.conanWorkYearsEn,
              moviesBgLeft:
                serverCfg.moviesBgLeft !== undefined
                  ? sanitizeImageRef(serverCfg.moviesBgLeft) || DEFAULT_PLATFORM_CONFIG.moviesBgLeft
                  : prev.moviesBgLeft || DEFAULT_PLATFORM_CONFIG.moviesBgLeft,
              moviesBgRight:
                serverCfg.moviesBgRight !== undefined
                  ? sanitizeImageRef(serverCfg.moviesBgRight) || DEFAULT_PLATFORM_CONFIG.moviesBgRight
                  : prev.moviesBgRight || DEFAULT_PLATFORM_CONFIG.moviesBgRight,
              roomBgImage:
                serverCfg.roomBgImage !== undefined
                  ? sanitizeImageRef(serverCfg.roomBgImage)
                  : prev.roomBgImage || "",
            };
            try {
              localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              /* ignore storage errors */
            }
            return merged;
          });
        }

        let resolvedShows = Array.isArray(boot.shows) ? boot.shows : [];
        let resolvedNews = Array.isArray(boot.news) ? boot.news : [];
        if (resolvedShows.length === 0 && sheetId) {
          const sheetFallback = await fetchShowsAndEpisodes();
          resolvedShows = sheetFallback.shows || [];
          resolvedNews = sheetFallback.news || [];
        }

        await loadFirestoreFirstTask;
        if (!active) return;

        const serverConanShows = resolvedShows
          .filter(isConanShow)
          .map(sanitizeShowImages);
        serverShowsRef.current = serverConanShows;

        const pending = readPendingCatalogOps();
        if (!firestoreSeededRef.current) {
          if (serverConanShows.length > 0) {
            const merged = applyTombstonesAndPendingOps(
              serverConanShows,
              deletedIdsRef.current,
              pending
            );
            commitShows(merged);
          } else {
            const current = getLocalStoredShows();
            commitShows(current);
          }
        } else if (serverConanShows.length > 0) {
          const merged = mergeShowsFromServerAndCloud(
            showsRef.current,
            serverConanShows,
            deletedIdsRef.current,
            pending
          );
          commitShows(merged);
        }

        if (Array.isArray(resolvedNews)) {
          const serverNews = resolvedNews.map((n: NewsItem) => ({
            ...n,
            image: sanitizeImageRef(n.image),
          }));
          if (serverNews.length > 0 || serverConanShows.length > 0) {
            setNews(serverNews);
            safeStorageSetJson(NEWS_STORAGE_KEY, serverNews);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to load configuration or data:", err);
      });

    void Promise.allSettled([
      loadBootstrapTask,
      loadFirestoreFirstTask,
      alreadyPingedSession ? Promise.resolve() : recordVisitPing({ countVisit: true }),
    ]);

    const unsubscribeCatalog = subscribeCatalogUpdates(() => {
      void refreshCatalogFromFirestore(auth.currentUser);
    });

    const unsubscribe = initAuth(
      (user) => {
        setMemberUser(user);
        setAuthInitialized(true);
        if (user) {
          void recordVisitPing({ accountType: "google", countVisit: false, user });
          const loginKey = `conan_login_tracked_${user.uid}`;
          if (safeSessionGet(loginKey) !== "1") {
            safeSessionSet(loginKey, "1");
            const identity = getEffectiveMemberIdentity(user);
            trackSiteEvent("login", {
              targetId: user.uid,
              targetLabel: identity.displayName || user.email || "حساب Google",
              detail: user.email || "تسجيل دخول Google",
              user,
            });
          }
          void refreshCatalogFromFirestore(user);
        }
      },
      () => {
        setMemberUser(null);
        setAuthInitialized(true);
        void checkCatalogStaffStatus(null).then((staffStatus) => {
          setCatalogCloudStatus((prev) => ({ ...prev, staffStatus }));
        });
      }
    );

    return () => {
      active = false;
      unsubscribeCatalog();
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [commitShows, refreshCatalogFromFirestore, recordVisitPing]);

  const claimAdminPassword = async (password: string) => {
    try {
      const res = await fetch("/api/security/claim-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to set admin password." };
      }
      setAuthToken(data.token);
      setRole("admin");
      await refreshSecurityStatus();
      await Promise.all([
        refreshTriviaQuestions(data.token, "admin"),
        refreshCommunityStats(data.token, "admin"),
      ]);
      return {
        ok: true as const,
        initialModeratorCode: (data.initialModeratorCode as string | null) || null,
        emailSent: Boolean(data.emailSent),
        emailStatus: (data.emailStatus as string) || "pending",
      };
    } catch {
      return { ok: false as const, error: "Network error while setting admin password." };
    }
  };

  const loginAdmin = async (password: string) => {
    try {
      const res = await fetch("/api/security/login-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Invalid credentials." };
      }
      setMoqtadaAuthToken(data.token);
      setAuthToken(data.token);
      setRole("admin");
      await refreshSecurityStatus();
      await Promise.all([
        refreshTriviaQuestions(data.token, "admin"),
        refreshCommunityStats(data.token, "admin"),
      ]);
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: "Network error during admin login." };
    }
  };

  const loginModerator = async (code: string) => {
    try {
      const res = await fetch("/api/security/login-moderator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      await refreshSecurityStatus();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Invalid or expired code." };
      }
      setMoqtadaAuthToken(data.token);
      setAuthToken(data.token);
      setRole("moderator");
      await Promise.all([
        refreshTriviaQuestions(data.token, "moderator"),
        refreshCommunityStats(data.token, "moderator"),
      ]);
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: "Network error during moderator verification." };
    }
  };

  const logoutRoom = () => {
    setMoqtadaAuthToken(null);
    setAuthToken(null);
    setRole("guest");
    setCommunityStats(null);
    void refreshTriviaQuestions(null, "guest");
  };

  const fetchAdminSecurityOverview = useCallback(async (): Promise<AdminSecurityOverview | null> => {
    if (!authToken) return null;
    try {
      const res = await fetch("/api/security/admin/overview", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return null;
      return (await res.json()) as AdminSecurityOverview;
    } catch {
      return null;
    }
  }, [authToken]);

  const updateRotationConfig = async (payload: {
    recipientEmail: string;
    rotationIntervalMinutes: number;
    autoRotateEnabled: boolean;
  }) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    const res = await fetch("/api/security/admin/config", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false as const, error: data.error || "Failed to update rotation config." };
    }
    await refreshSecurityStatus();
    return { ok: true as const };
  };

  const triggerCodeRotation = async () => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    const res = await fetch("/api/security/admin/rotate-now", {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    await refreshSecurityStatus();
    if (!res.ok) {
      return { ok: false as const, error: data.error || "Rotation failed." };
    }
    return {
      ok: true as const,
      emailSent: Boolean(data.emailSent),
      emailStatus: data.emailStatus as string,
      emailError: (data.emailError as string | null) || null,
      recipientEmail: data.recipientEmail as string,
      lastRotatedAt: data.lastRotatedAt as number,
      nextRotationAt: data.nextRotationAt as number,
      generatedCodePreview: (data.generatedCodePreview as string | null) || null,
    };
  };

  const changeAdminPassword = async (currentPassword: string, newPassword: string) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    const res = await fetch("/api/security/admin/password", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false as const, error: data.error || "Failed to update password." };
    }
    return { ok: true as const };
  };

  const signInMemberWithGoogle = async (): Promise<boolean> => {
    setMemberAuthError(null);
    setIsMemberSigningIn(true);
    try {
      const user = await memberGoogleSignIn();
      setMemberUser(user);
      void refreshCatalogFromFirestore(user);
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        console.warn("Google sign-in interrupted:", code || err);
      }
      const mapped = mapFirebaseAuthError(err);
      setMemberAuthError(mapped);
      return false;
    } finally {
      setIsMemberSigningIn(false);
    }
  };

  const signOutMember = async () => {
    try {
      await firebaseLogout();
      setMemberUser(null);
    } catch (err) {
      console.error("Sign out error:", err);
    }
  };

  const updatePlatformConfig = (partial: Partial<PlatformConfig>) => {
    setPlatformConfig((prev) => {
      const next = {
        ...prev,
        ...partial,
        heroImage:
          partial.heroImage !== undefined ? sanitizeImageRef(partial.heroImage) : prev.heroImage,
        moviesBgLeft:
          partial.moviesBgLeft !== undefined
            ? sanitizeImageRef(partial.moviesBgLeft)
            : prev.moviesBgLeft,
        moviesBgRight:
          partial.moviesBgRight !== undefined
            ? sanitizeImageRef(partial.moviesBgRight)
            : prev.moviesBgRight,
        roomBgImage:
          partial.roomBgImage !== undefined
            ? sanitizeImageRef(partial.roomBgImage)
            : prev.roomBgImage,
      };
      try {
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage errors */
      }
      if (authToken && (role === "admin" || role === "moderator")) {
        void fetch("/api/platform-config", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(next),
        }).catch((err) => {
          console.warn("Failed to sync platform config to server:", err);
        });
      }
      return next;
    });
  };

  const addLibraryImage = async (payload: { key: string; label: string; url: string }) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch("/api/images", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          key: payload.key,
          label: payload.label,
          url: sanitizeImageRef(payload.url),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to add image." };
      }
      await refreshImageLibrary();
      return { ok: true as const, image: data.image as ImageLibraryItem };
    } catch {
      return { ok: false as const, error: "Network error while saving image." };
    }
  };

  const updateLibraryImage = async (key: string, payload: { label: string; url: string }) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch(`/api/images/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          label: payload.label,
          url: sanitizeImageRef(payload.url),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to update image." };
      }
      await refreshImageLibrary();
      return { ok: true as const, image: data.image as ImageLibraryItem };
    } catch {
      return { ok: false as const, error: "Network error while updating image." };
    }
  };

  const deleteLibraryImage = async (key: string) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch(`/api/images/${encodeURIComponent(key)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to delete image." };
      }
      await refreshImageLibrary();
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: "Network error while deleting image." };
    }
  };

  const addTriviaQuestion = async (payload: {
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
  }) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch("/api/trivia", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to create trivia question." };
      }
      await refreshTriviaQuestions();
      return { ok: true as const, question: data.question as TriviaQuestion };
    } catch {
      return { ok: false as const, error: "Network error while saving question." };
    }
  };

  const updateTriviaQuestion = async (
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
  ) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch(`/api/trivia/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to update trivia question." };
      }
      await refreshTriviaQuestions();
      return { ok: true as const, question: data.question as TriviaQuestion };
    } catch {
      return { ok: false as const, error: "Network error while updating question." };
    }
  };

  const deleteTriviaQuestion = async (id: string) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch(`/api/trivia/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to delete question." };
      }
      await refreshTriviaQuestions();
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: "Network error while deleting question." };
    }
  };

  const toggleTriviaQuestionActive = async (q: TriviaQuestion) => {
    return updateTriviaQuestion(q.id, {
      questionAr: q.questionAr,
      questionEn: q.questionEn,
      optionsAr: q.optionsAr,
      optionsEn: q.optionsEn,
      correctIndex: q.correctIndex,
      explanationAr: q.explanationAr,
      explanationEn: q.explanationEn,
      difficulty: q.difficulty,
      episodeId: q.episodeId,
      isActive: !q.isActive,
    });
  };

  const addCharacter = async (payload: Omit<ConanCharacter, "id">) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch("/api/characters", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...payload,
          portraitImage: sanitizeImageRef(payload.portraitImage),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to create character." };
      }
      await refreshCharacters();
      return { ok: true as const, character: data.character as ConanCharacter };
    } catch {
      return { ok: false as const, error: "Network error while saving character." };
    }
  };

  const updateCharacter = async (id: string, payload: Omit<ConanCharacter, "id">) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...payload,
          portraitImage: sanitizeImageRef(payload.portraitImage),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to update character." };
      }
      await refreshCharacters();
      return { ok: true as const, character: data.character as ConanCharacter };
    } catch {
      return { ok: false as const, error: "Network error while updating character." };
    }
  };

  const deleteCharacter = async (id: string) => {
    if (!authToken) return { ok: false as const, error: "Unauthorized" };
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false as const, error: data.error || "Failed to delete character." };
      }
      await refreshCharacters();
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: "Network error while deleting character." };
    }
  };

  const rateEpisode = useCallback(
    async (episodeId: string, rating: number) => {
      const cleanRating = Number.isInteger(rating) && rating >= 0 && rating <= 5 ? rating : 0;
      const nextMyRating = cleanRating > 0 ? cleanRating : null;

      setEpisodeRatings((prev) => {
        const current = prev[episodeId] || { average: 0, count: 0, myRating: null };
        const prevMy = current.myRating;
        let nextCount = current.count;
        let totalSum = current.average * current.count;

        if (prevMy !== null) {
          totalSum -= prevMy;
          nextCount = Math.max(0, nextCount - 1);
        }
        if (nextMyRating !== null) {
          totalSum += nextMyRating;
          nextCount += 1;
        }
        const nextAverage = nextCount > 0 ? Math.round((totalSum / nextCount) * 100) / 100 : 0;
        return {
          ...prev,
          [episodeId]: {
            average: nextAverage,
            count: nextCount,
            myRating: nextMyRating,
          },
        };
      });

      const backup = readLocalRatingsBackup();
      if (nextMyRating !== null) {
        backup[episodeId] = nextMyRating;
      } else {
        delete backup[episodeId];
      }
      safeStorageSetJson(LOCAL_RATINGS_STORAGE_KEY, backup);
      trackSiteEvent("rate", {
        targetId: episodeId,
        targetLabel: episodeId,
        detail: cleanRating > 0 ? `تقييم ${cleanRating} من 5 نجوم` : "إلغاء التقييم",
        user: auth.currentUser,
      });

      try {
        let token = await ensureVoterToken();
        if (!token) return;

        let res = await fetch(`/api/ratings/${encodeURIComponent(episodeId)}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "X-Voter-Token": token,
          },
          body: JSON.stringify({ rating: cleanRating }),
        });

        if (res.status === 401) {
          token = await ensureVoterToken(true);
          if (!token) return;
          res = await fetch(`/api/ratings/${encodeURIComponent(episodeId)}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              "X-Voter-Token": token,
            },
            body: JSON.stringify({ rating: cleanRating }),
          });
        }

        if (res.ok) {
          const data = await res.json();
          setEpisodeRatings((prev) => ({
            ...prev,
            [episodeId]: {
              average: Number(data.average) || 0,
              count: Number(data.count) || 0,
              myRating: typeof data.myRating === "number" ? data.myRating : null,
            },
          }));
        }
      } catch (err) {
        console.warn("Failed to submit rating to server:", err);
      }
    },
    [ensureVoterToken]
  );

  const saveAndSync = async (newShows: Show[], newNews?: NewsItem[]) => {
    const cleanShows = commitShows(newShows);
    if (newNews) setNews(newNews);

    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        const res = await fetch("/api/shows/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(cleanShows),
        });
        if (!res.ok) {
          console.warn("Server shows sync returned error status:", res.status);
        }
        const token = await getAccessToken();
        if (token && newNews) {
          await syncToGoogleSheets(cleanShows, newNews);
        }
      } catch (err) {
        console.warn("Failed to sync with backend, local storage is updated:", err);
      }
    }
  };

  const addEpisode = async (showId: string, episodeData: Omit<Episode, "id">) => {
    const currentShows = showsRef.current;
    const targetShowId = showId || "conan-episodes";
    const newEpisode: Episode = sanitizeEpisodeVideoUrl({
      ...episodeData,
      coverImage: sanitizeImageRef(episodeData.coverImage),
      id: "conan-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      showId: targetShowId,
      status: episodeData.status || "published",
      orderIndex: episodeData.orderIndex !== undefined ? episodeData.orderIndex : Date.now(),
    });

    if (deletedIdsRef.current.has(newEpisode.id)) {
      deletedIdsRef.current.delete(newEpisode.id);
      writeDeletedIds(deletedIdsRef.current);
    }

    let targetShow: Show | undefined;
    const newShows = currentShows.map((show) => {
      if (show.id === targetShowId) {
        targetShow = { ...show, episodes: [newEpisode, ...show.episodes] };
        return targetShow;
      }
      return show;
    });

    if (!targetShow && newShows.length > 0) {
      targetShow = {
        ...newShows[0],
        episodes: [newEpisode, ...newShows[0].episodes],
      };
      newShows[0] = targetShow;
      newEpisode.showId = targetShow.id;
    }

    const cleanShows = commitShows(newShows);
    serverShowsRef.current = cleanShows;

    // 1. Targeted server SQLite persistence
    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        const res = await fetch("/api/episodes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(newEpisode),
        });
        if (!res.ok) {
          console.warn("POST /api/episodes failed with status:", res.status);
        }
      } catch (err) {
        console.warn("POST /api/episodes network error:", err);
      }
    }

    // 2. Permanent Firebase Firestore persistence
    let syncedToFirestore = false;
    try {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      setCatalogCloudStatus((prev) => ({ ...prev, staffStatus: staff }));
      if (staff.isStaff && targetShow) {
        const freshlySeeded = !firestoreSeededRef.current
          ? await seedInitialCatalogToFirestore(cleanShows, Array.from(deletedIdsRef.current))
          : false;
        firestoreSeededRef.current = true;
        if (!freshlySeeded) {
          await upsertEpisodeInFirestore(targetShow, newEpisode);
        }
        syncedToFirestore = true;
        setCatalogCloudStatus((prev) => ({
          ...prev,
          firestoreSeeded: true,
          lastSyncedAt: Date.now(),
          lastError: null,
        }));
      }
    } catch (err) {
      console.warn("Firestore addEpisode sync failed, queuing locally:", err);
    }

    if (!syncedToFirestore) {
      updatePendingOps((ops) => ({
        ...ops,
        deletes: ops.deletes.filter((id) => id !== newEpisode.id),
        upserts: { ...ops.upserts, [newEpisode.id]: newEpisode },
      }));
    }

    return newEpisode;
  };

  const updateEpisode = async (episodeId: string, updatedData: Partial<Episode>) => {
    const currentShows = showsRef.current;
    let updatedEpisode: Episode | null = null;
    let parentShow: Show | null = null;

    const newShows = currentShows.map((show) => {
      const epIndex = show.episodes.findIndex((e) => e.id === episodeId);
      if (epIndex === -1) return show;
      const updatedEpisodes = [...show.episodes];
      const merged = sanitizeEpisodeVideoUrl({
        ...updatedEpisodes[epIndex],
        ...updatedData,
        showId: show.id,
        coverImage:
          updatedData.coverImage !== undefined
            ? sanitizeImageRef(updatedData.coverImage)
            : updatedEpisodes[epIndex].coverImage,
      });
      updatedEpisodes[epIndex] = merged;
      updatedEpisode = merged;
      const nextShow = { ...show, episodes: updatedEpisodes };
      parentShow = nextShow;
      return nextShow;
    });

    const cleanShows = commitShows(newShows);
    serverShowsRef.current = cleanShows;
    if (!updatedEpisode || !parentShow) return;

    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(updatedEpisode),
        });
        if (!res.ok) {
          console.warn("PUT /api/episodes failed with status:", res.status);
        }
      } catch (err) {
        console.warn("PUT /api/episodes network error:", err);
      }
    }

    let syncedToFirestore = false;
    try {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      setCatalogCloudStatus((prev) => ({ ...prev, staffStatus: staff }));
      if (staff.isStaff) {
        const freshlySeeded = !firestoreSeededRef.current
          ? await seedInitialCatalogToFirestore(cleanShows, Array.from(deletedIdsRef.current))
          : false;
        firestoreSeededRef.current = true;
        if (!freshlySeeded) {
          await upsertEpisodeInFirestore(parentShow, updatedEpisode);
        }
        syncedToFirestore = true;
        setCatalogCloudStatus((prev) => ({
          ...prev,
          firestoreSeeded: true,
          lastSyncedAt: Date.now(),
          lastError: null,
        }));
      }
    } catch (err) {
      console.warn("Firestore updateEpisode sync failed, queuing locally:", err);
    }

    if (!syncedToFirestore && updatedEpisode) {
      const epSnapshot = updatedEpisode;
      updatePendingOps((ops) => ({
        ...ops,
        upserts: { ...ops.upserts, [episodeId]: epSnapshot },
      }));
    }
  };

  const deleteEpisode = async (episodeId: string): Promise<{ ok: boolean; error?: string }> => {
    const currentShows = showsRef.current;
    const parentShow = currentShows.find((s) => s.episodes.some((e) => e.id === episodeId));
    const targetShowId = parentShow?.id || "conan-episodes";

    // Record persistent deletion tombstone immediately so stale server/seed never resurrects it
    deletedIdsRef.current.add(episodeId);
    writeDeletedIds(deletedIdsRef.current);

    const newShows = currentShows.map((show) => ({
      ...show,
      episodes: show.episodes.filter((e) => e.id !== episodeId),
    }));
    const cleanShows = commitShows(newShows);
    serverShowsRef.current = cleanShows;

    // Prune deleted episode from recently-viewed cache if present
    const recent = safeStorageGetJson<Array<{ id?: string }>>("conan_recently_viewed", []);
    if (Array.isArray(recent) && recent.some((item) => item?.id === episodeId)) {
      safeStorageSetJson(
        "conan_recently_viewed",
        recent.filter((item) => item?.id !== episodeId)
      );
    }

    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          console.warn("DELETE /api/episodes returned status:", res.status);
        }
      } catch (err) {
        console.warn("DELETE /api/episodes network error:", err);
      }
    }

    let syncedToFirestore = false;
    try {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      setCatalogCloudStatus((prev) => ({ ...prev, staffStatus: staff }));
      if (staff.isStaff) {
        const freshlySeeded = !firestoreSeededRef.current
          ? await seedInitialCatalogToFirestore(cleanShows, Array.from(deletedIdsRef.current))
          : false;
        firestoreSeededRef.current = true;
        if (!freshlySeeded) {
          await deleteEpisodeFromFirestore(targetShowId, episodeId);
        }
        syncedToFirestore = true;
        setCatalogCloudStatus((prev) => ({
          ...prev,
          firestoreSeeded: true,
          lastSyncedAt: Date.now(),
          lastError: null,
        }));
      }
    } catch (err) {
      console.warn("Firestore deleteEpisode sync failed, queuing locally:", err);
    }

    if (!syncedToFirestore) {
      updatePendingOps((ops) => {
        const nextUpserts = { ...ops.upserts };
        delete nextUpserts[episodeId];
        return {
          ...ops,
          upserts: nextUpserts,
          deletes: Array.from(new Set([...ops.deletes, episodeId])),
        };
      });
    }

    return { ok: true };
  };

  const toggleEpisodeStatus = async (episodeId: string) => {
    const currentShows = showsRef.current;
    let toggledEp: Episode | null = null;
    let parentShow: Show | null = null;

    const newShows: Show[] = currentShows.map((show) => {
      const idx = show.episodes.findIndex((e) => e.id === episodeId);
      if (idx === -1) return show;
      const updatedEps = show.episodes.map((e) => {
        if (e.id === episodeId) {
          const nextStatus: "published" | "draft" = e.status === "draft" ? "published" : "draft";
          const nextEp = { ...e, status: nextStatus };
          toggledEp = nextEp;
          return nextEp;
        }
        return e;
      });
      const nextShow = { ...show, episodes: updatedEps };
      parentShow = nextShow;
      return nextShow;
    });

    const cleanShows = commitShows(newShows);
    serverShowsRef.current = cleanShows;
    if (!toggledEp || !parentShow) return;
    const epSnapshot: Episode = toggledEp;

    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        await fetch(`/api/episodes/${encodeURIComponent(episodeId)}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(epSnapshot),
        });
      } catch (err) {
        console.warn("Toggle status server sync error:", err);
      }
    }

    let syncedToFirestore = false;
    try {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      if (staff.isStaff) {
        const freshlySeeded = !firestoreSeededRef.current
          ? await seedInitialCatalogToFirestore(cleanShows, Array.from(deletedIdsRef.current))
          : false;
        firestoreSeededRef.current = true;
        if (!freshlySeeded) {
          await toggleEpisodeStatusInFirestore(
            parentShow,
            epSnapshot,
            epSnapshot.status === "draft" ? "draft" : "published"
          );
        }
        syncedToFirestore = true;
        setCatalogCloudStatus((prev) => ({
          ...prev,
          firestoreSeeded: true,
          lastSyncedAt: Date.now(),
          lastError: null,
        }));
      }
    } catch (err) {
      console.warn("Firestore toggleEpisodeStatus sync failed, queuing locally:", err);
    }

    if (!syncedToFirestore) {
      updatePendingOps((ops) => ({
        ...ops,
        upserts: { ...ops.upserts, [episodeId]: epSnapshot },
      }));
    }
  };

  const reorderEpisodes = async (showId: string, episodeId: string, direction: "up" | "down") => {
    const currentShows = showsRef.current;
    let reorderedShow: Show | null = null;
    const newShows = currentShows.map((show) => {
      if (show.id !== showId) return show;
      const eps = [...show.episodes];
      const index = eps.findIndex((e) => e.id === episodeId);
      if (index === -1) return show;

      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= eps.length) return show;

      const temp = eps[index];
      eps[index] = eps[targetIndex];
      eps[targetIndex] = temp;

      const normalized = eps.map((ep, idx) => ({ ...ep, orderIndex: idx }));
      const nextShow = { ...show, episodes: normalized };
      reorderedShow = nextShow;
      return nextShow;
    });

    const cleanShows = commitShows(newShows);
    serverShowsRef.current = cleanShows;
    if (!reorderedShow) return;
    const targetShowSnapshot: Show = reorderedShow;

    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        await fetch("/api/shows/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(cleanShows),
        });
      } catch (err) {
        console.warn("Reorder server sync error:", err);
      }
    }

    let syncedToFirestore = false;
    try {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      if (staff.isStaff) {
        const freshlySeeded = !firestoreSeededRef.current
          ? await seedInitialCatalogToFirestore(cleanShows, Array.from(deletedIdsRef.current))
          : false;
        firestoreSeededRef.current = true;
        if (!freshlySeeded) {
          await reorderShowEpisodesInFirestore(
            targetShowSnapshot,
            targetShowSnapshot.episodes
          );
        }
        syncedToFirestore = true;
        setCatalogCloudStatus((prev) => ({
          ...prev,
          firestoreSeeded: true,
          lastSyncedAt: Date.now(),
          lastError: null,
        }));
      }
    } catch (err) {
      console.warn("Firestore reorderEpisodes sync failed, queuing locally:", err);
    }

    if (!syncedToFirestore) {
      updatePendingOps((ops) => ({
        ...ops,
        reorderShowIds: Array.from(new Set([...ops.reorderShowIds, showId])),
      }));
    }
  };

  const addShow = async (showData: Partial<Show>) => {
    const currentShows = showsRef.current;
    const newShow: Show = {
      id: showData.id || "conan-arc-" + Date.now(),
      title: showData.title || "المحقق كونان — مجموعة جديدة",
      description: showData.description || "",
      coverImage: sanitizeImageRef(showData.coverImage) || "",
      releaseYear: showData.releaseYear || new Date().getFullYear().toString(),
      status: showData.status || "ongoing",
      imdbRating: showData.imdbRating || "8.5",
      genres: showData.genres || ["المحقق كونان"],
      episodes: [],
    };
    const newShows = [...currentShows, newShow];
    const cleanShows = commitShows(newShows);

    if (authToken && role === "admin") {
      try {
        await fetch("/api/shows", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(newShow),
        });
      } catch (err) {
        console.warn("POST /api/shows failed:", err);
      }
    }

    let syncedToFirestore = false;
    try {
      const staff = await checkCatalogStaffStatus(auth.currentUser);
      if (staff.isStaff) {
        if (!firestoreSeededRef.current) {
          await seedInitialCatalogToFirestore(cleanShows, Array.from(deletedIdsRef.current));
          firestoreSeededRef.current = true;
        } else {
          await upsertShowInFirestore(newShow);
        }
        syncedToFirestore = true;
      }
    } catch (err) {
      console.warn("Firestore addShow failed:", err);
    }

    if (!syncedToFirestore) {
      updatePendingOps((ops) => ({
        ...ops,
        showUpserts: { ...ops.showUpserts, [newShow.id]: newShow },
      }));
    }

    return newShow;
  };

  const saveNewsAndSync = async (newNews: NewsItem[]) => {
    const cleanNews = newNews.map((n) => ({
      ...n,
      image: sanitizeImageRef(n.image),
    }));
    setNews(cleanNews);
    safeStorageSetJson(NEWS_STORAGE_KEY, cleanNews);

    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        const res = await fetch("/api/news/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(cleanNews),
        });
        if (!res.ok) {
          console.warn("Server news sync returned error status:", res.status);
        }
        const token = await getAccessToken();
        if (token) {
          await syncToGoogleSheets(showsRef.current, cleanNews);
        }
      } catch (err) {
        console.warn("Failed to sync news with backend, local storage is updated:", err);
      }
    }
  };

  const addNews = async (newsData: Omit<NewsItem, "id">) => {
    const newItem: NewsItem = {
      ...newsData,
      id: "news-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      image: sanitizeImageRef(newsData.image),
      date: newsData.date || new Date().toISOString().split("T")[0],
    };
    const nextNews = [newItem, ...news];
    await saveNewsAndSync(nextNews);
    return newItem;
  };

  const updateNews = async (newsId: string, updatedData: Partial<NewsItem>) => {
    const nextNews = news.map((n) =>
      n.id === newsId
        ? {
            ...n,
            ...updatedData,
            image:
              updatedData.image !== undefined ? sanitizeImageRef(updatedData.image) : n.image,
          }
        : n
    );
    await saveNewsAndSync(nextNews);
  };

  const deleteNews = async (newsId: string) => {
    const nextNews = news.filter((n) => n.id !== newsId);
    await saveNewsAndSync(nextNews);
  };

  const logout = () => {
    firebaseLogout();
    safeStorageRemove("user_display_name");
    setMemberUser(null);
    setAuthToken(null);
    setRole("guest");
    setCommunityStats(null);
  };

  return {
    shows,
    news,
    role,
    authToken,
    securityStatus,
    refreshSecurityStatus,
    claimAdminPassword,
    loginAdmin,
    loginModerator,
    logoutRoom,
    fetchAdminSecurityOverview,
    updateRotationConfig,
    triggerCodeRotation,
    changeAdminPassword,
    platformConfig,
    updatePlatformConfig,
    memberUser,
    isMemberSigningIn,
    memberAuthError,
    setMemberAuthError,
    signInMemberWithGoogle,
    signOutMember,
    catalogCloudStatus,
    syncCatalogNowToFirestore,
    spreadsheetId,
    loadingConfig,
    spreadsheetError,
    authInitialized,
    imageLibrary,
    refreshImageLibrary,
    addLibraryImage,
    updateLibraryImage,
    deleteLibraryImage,
    triviaQuestions,
    refreshTriviaQuestions,
    addTriviaQuestion,
    updateTriviaQuestion,
    deleteTriviaQuestion,
    toggleTriviaQuestionActive,
    characters,
    refreshCharacters,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    episodeRatings,
    refreshEpisodeRatings,
    rateEpisode,
    communityStats,
    refreshCommunityStats,
    recordVisitPing,
    addEpisode,
    updateEpisode,
    deleteEpisode,
    toggleEpisodeStatus,
    reorderEpisodes,
    addShow,
    addNews,
    updateNews,
    deleteNews,
    saveAndSync,
    logout,
  };
}
