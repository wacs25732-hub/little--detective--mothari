import { useState, useEffect, useCallback } from "react";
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
import {
  initAuth,
  memberGoogleSignIn,
  logout as firebaseLogout,
  getAccessToken,
} from "./lib/auth";
import { HERO_FEATURE_IMAGE, INITIAL_SHOWS } from "./lib/initialData";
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
const CONFIG_STORAGE_KEY = "conan_platform_config";
const NEWS_STORAGE_KEY = "conan_news_cache";
const VOTER_TOKEN_STORAGE_KEY = "conan_voter_token";
const LOCAL_RATINGS_STORAGE_KEY = "conan_user_ratings";
const VISITOR_ID_STORAGE_KEY = "conan_visitor_id";
const ALLOWED_CONAN_IDS = new Set(["conan-episodes", "conan-movies"]);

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

function getLocalStoredShows(): Show[] {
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
        const filtered = parsed.filter(isConanShow).map(sanitizeShowImages);
        if (filtered.length > 0) {
          return filtered;
        }
      }
    }
  } catch (e) {
    console.warn("Failed to parse local stored shows:", e);
  }
  return INITIAL_SHOWS;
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

export function useStore() {
  const [shows, setShows] = useState<Show[]>(getLocalStoredShows);
  const [news, setNews] = useState<NewsItem[]>(getLocalStoredNews);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(getStoredPlatformConfig);

  // In-memory session token and role (never stored in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [role, setRole] = useState<Role>("guest");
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
      const canManage = Boolean(activeToken) && (activeRole === "admin" || activeRole === "moderator");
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

  const recordVisitPing = useCallback(
    async (opts?: {
      layoutMode?: "desktop" | "phone";
      accountType?: "google" | "guest";
      countVisit?: boolean;
    }) => {
      try {
        const visitorId = getOrCreateVisitorId();
        const layoutMode =
          opts?.layoutMode ||
          (safeStorageGet("conan_phone_mode") === "true" ? "phone" : "desktop");
        const accountType = opts?.accountType || "guest";
        const countVisit = opts?.countVisit ?? true;
        await fetch("/api/stats/visit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId, layoutMode, accountType, countVisit }),
        });
      } catch {
        /* non-blocking analytics ping */
      }
    },
    []
  );

  useEffect(() => {
    const alreadyPingedSession = safeSessionGet("conan_visit_pinged") === "1";
    if (!alreadyPingedSession) {
      safeSessionSet("conan_visit_pinged", "1");
    }

    const loadShowsTask = fetch("/api/config")
      .then((res) => res.json())
      .then((data) => {
        const id = data.spreadsheetId || "";
        setSpreadsheetId(id);
        setCachedSpreadsheetId(id);
        if (data.lastSyncError) {
          setSpreadsheetError(data.lastSyncError);
        }
        return fetchShowsAndEpisodes();
      })
      .then((fetchedData) => {
        const serverConanShows = (fetchedData?.shows || [])
          .filter(isConanShow)
          .map(sanitizeShowImages);

        if (serverConanShows.length > 0) {
          setShows(serverConanShows);
          safeStorageSetJson(STORAGE_KEY, serverConanShows);
        } else {
          const current = getLocalStoredShows();
          setShows(current);
          safeStorageSetJson(STORAGE_KEY, current);
        }

        if (Array.isArray(fetchedData?.news)) {
          const serverNews = fetchedData.news.map((n) => ({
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

    const loadPlatformConfigTask = fetch("/api/platform-config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.config && typeof data.config === "object") {
          const serverCfg = data.config as Partial<PlatformConfig>;
          setPlatformConfig((prev) => {
            const merged: PlatformConfig = {
              heroTitleAr: serverCfg.heroTitleAr || prev.heroTitleAr,
              heroTitleEn: serverCfg.heroTitleEn || prev.heroTitleEn,
              heroDescAr: serverCfg.heroDescAr || prev.heroDescAr,
              heroDescEn: serverCfg.heroDescEn || prev.heroDescEn,
              heroImage:
                serverCfg.heroImage !== undefined
                  ? sanitizeImageRef(serverCfg.heroImage) || DEFAULT_PLATFORM_CONFIG.heroImage
                  : prev.heroImage,
            };
            try {
              localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(merged));
            } catch {
              /* ignore storage errors */
            }
            return merged;
          });
        }
      })
      .catch((err) => {
        console.warn("Failed to load platform config:", err);
      });

    void Promise.allSettled([
      refreshSecurityStatus(),
      refreshImageLibrary(),
      refreshTriviaQuestions(null, "guest"),
      refreshCharacters(),
      refreshEpisodeRatings(),
      recordVisitPing({ countVisit: !alreadyPingedSession }),
      loadPlatformConfigTask,
      loadShowsTask,
    ]);

    const unsubscribe = initAuth(
      (user) => {
        setMemberUser(user);
        setAuthInitialized(true);
        if (user) {
          void recordVisitPing({ accountType: "google", countVisit: false });
        }
      },
      () => {
        setMemberUser(null);
        setAuthInitialized(true);
      }
    );

    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [
    refreshSecurityStatus,
    refreshImageLibrary,
    refreshTriviaQuestions,
    refreshCharacters,
    refreshEpisodeRatings,
    recordVisitPing,
  ]);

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
    const cleanShows = newShows.filter(isConanShow).map(sanitizeShowImages);
    setShows(cleanShows);
    safeStorageSetJson(STORAGE_KEY, cleanShows);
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
    const targetShowId = showId || "conan-episodes";
    const newEpisode: Episode = {
      ...episodeData,
      coverImage: sanitizeImageRef(episodeData.coverImage),
      id: "conan-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      showId: targetShowId,
      status: episodeData.status || "published",
      orderIndex: episodeData.orderIndex !== undefined ? episodeData.orderIndex : Date.now(),
    };

    let found = false;
    const newShows = shows.map((show) => {
      if (show.id === targetShowId) {
        found = true;
        return { ...show, episodes: [newEpisode, ...show.episodes] };
      }
      return show;
    });

    if (!found && shows.length > 0) {
      newShows[0] = {
        ...newShows[0],
        episodes: [newEpisode, ...newShows[0].episodes],
      };
    }

    await saveAndSync(newShows);
    return newEpisode;
  };

  const updateEpisode = async (episodeId: string, updatedData: Partial<Episode>) => {
    const newShows = shows.map((show) => {
      const epIndex = show.episodes.findIndex((e) => e.id === episodeId);
      if (epIndex === -1) return show;
      const updatedEpisodes = [...show.episodes];
      updatedEpisodes[epIndex] = {
        ...updatedEpisodes[epIndex],
        ...updatedData,
        coverImage:
          updatedData.coverImage !== undefined
            ? sanitizeImageRef(updatedData.coverImage)
            : updatedEpisodes[epIndex].coverImage,
      };
      return { ...show, episodes: updatedEpisodes };
    });
    await saveAndSync(newShows);
  };

  const deleteEpisode = async (episodeId: string): Promise<{ ok: boolean; error?: string }> => {
    if (authToken && (role === "admin" || role === "moderator")) {
      try {
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return {
            ok: false,
            error: data?.error || "تعذر حذف الحلقة من الخادم.",
          };
        }
      } catch {
        return {
          ok: false,
          error: "تعذر الاتصال بالخادم أثناء حذف الحلقة.",
        };
      }
    }

    const newShows = shows
      .map((show) => ({
        ...show,
        episodes: show.episodes.filter((e) => e.id !== episodeId),
      }))
      .filter(isConanShow)
      .map(sanitizeShowImages);

    setShows(newShows);
    safeStorageSetJson(STORAGE_KEY, newShows);

    // Prune deleted episode from recently-viewed cache if present
    const recent = safeStorageGetJson<Array<{ id?: string }>>("conan_recently_viewed", []);
    if (Array.isArray(recent) && recent.some((item) => item?.id === episodeId)) {
      safeStorageSetJson(
        "conan_recently_viewed",
        recent.filter((item) => item?.id !== episodeId)
      );
    }

    return { ok: true };
  };

  const toggleEpisodeStatus = async (episodeId: string) => {
    const newShows: Show[] = shows.map((show) => ({
      ...show,
      episodes: show.episodes.map((e) => {
        if (e.id === episodeId) {
          const nextStatus: "published" | "draft" = e.status === "draft" ? "published" : "draft";
          return { ...e, status: nextStatus };
        }
        return e;
      }),
    }));
    await saveAndSync(newShows);
  };

  const reorderEpisodes = async (showId: string, episodeId: string, direction: "up" | "down") => {
    const newShows = shows.map((show) => {
      if (show.id !== showId) return show;
      const eps = [...show.episodes];
      const index = eps.findIndex((e) => e.id === episodeId);
      if (index === -1) return show;

      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= eps.length) return show;

      const temp = eps[index];
      eps[index] = eps[targetIndex];
      eps[targetIndex] = temp;

      eps.forEach((ep, idx) => {
        ep.orderIndex = idx;
      });

      return { ...show, episodes: eps };
    });
    await saveAndSync(newShows);
  };

  const addShow = async (showData: Partial<Show>) => {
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
    const newShows = [...shows, newShow];
    await saveAndSync(newShows);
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
          await syncToGoogleSheets(shows, cleanNews);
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
