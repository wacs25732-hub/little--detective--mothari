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
} from "./types";
import { fetchShowsAndEpisodes, setCachedSpreadsheetId, syncToGoogleSheets } from "./lib/sheets";
import {
  initAuth,
  memberGoogleSignIn,
  logout as firebaseLogout,
  getAccessToken,
} from "./lib/auth";
import { HERO_FEATURE_IMAGE, INITIAL_SHOWS } from "./lib/initialData";
import { sanitizeImageRef } from "./utils";

const STORAGE_KEY = "conan_archive_v5";
const CONFIG_STORAGE_KEY = "conan_platform_config";
const ALLOWED_CONAN_IDS = new Set(["conan-episodes", "conan-movies"]);

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  heroTitleAr: "كل قضايا وأفلام المحقق كونان في منصة واحدة",
  heroTitleEn: "Every Detective Conan Case and Film in One Cinema Vault",
  heroDescAr:
    "مشاهدة مباشرة وسريعة لحلقات الأنمي، الحلقات الخاصة، والأفلام السينمائية الكاملة عبر مشغل Google Drive المدمج بجودات متعددة.",
  heroDescEn:
    "Stream Detective Conan episodes, multi-hour specials, and theatrical movies directly through our integrated Google Drive video player.",
  heroImage: HERO_FEATURE_IMAGE,
};

function sanitizeShowImages(show: Show): Show {
  return {
    ...show,
    coverImage: sanitizeImageRef(show.coverImage),
    episodes: (show.episodes || []).map((ep) => ({
      ...ep,
      coverImage: sanitizeImageRef(ep.coverImage),
    })),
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

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  if (code === "auth/popup-closed-by-user") {
    return "تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.";
  }
  if (code === "auth/popup-blocked") {
    return "قام المتصفح بحظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً.";
  }
  if (code === "auth/unauthorized-domain") {
    return `نطاق المعاينة الحالي (${window.location.hostname}) غير مضاف ضمن النطاقات المصرح بها في إعدادات Firebase Authentication.`;
  }
  return "تعذر إتمام تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.";
}

export function useStore() {
  const [shows, setShows] = useState<Show[]>(getLocalStoredShows);
  const [news, setNews] = useState<NewsItem[]>([]);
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

  useEffect(() => {
    void refreshSecurityStatus();
    void refreshImageLibrary();

    fetch("/api/config")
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
          const localShows = getLocalStoredShows();
          const mergedShows = serverConanShows.map((serverShow) => {
            const localShow = localShows.find((ls) => ls.id === serverShow.id);
            if (!localShow) return serverShow;
            const epMap = new Map<string, Episode>();
            for (const ep of serverShow.episodes) epMap.set(ep.id, ep);
            for (const ep of localShow.episodes) epMap.set(ep.id, ep);
            return {
              ...serverShow,
              episodes: Array.from(epMap.values()),
            };
          });

          for (const ls of localShows) {
            if (!mergedShows.some((ms) => ms.id === ls.id)) {
              mergedShows.push(ls);
            }
          }

          setShows(mergedShows);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedShows));
        } else {
          const current = getLocalStoredShows();
          setShows(current);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
        }

        if (fetchedData?.news) {
          setNews(fetchedData.news);
        }
      })
      .catch((err) => {
        console.error("Failed to load configuration or data:", err);
      });

    const unsubscribe = initAuth(
      (user) => {
        setMemberUser(user);
        setAuthInitialized(true);
      },
      () => {
        setMemberUser(null);
        setAuthInitialized(true);
      }
    );

    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [refreshSecurityStatus, refreshImageLibrary]);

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
      return { ok: true as const };
    } catch {
      return { ok: false as const, error: "Network error during moderator verification." };
    }
  };

  const logoutRoom = () => {
    setAuthToken(null);
    setRole("guest");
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

  const signInMemberWithGoogle = async () => {
    setMemberAuthError(null);
    setIsMemberSigningIn(true);
    try {
      const user = await memberGoogleSignIn();
      setMemberUser(user);
    } catch (err) {
      console.error("Google sign-in failed:", err);
      setMemberAuthError(mapFirebaseAuthError(err));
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
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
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

  const saveAndSync = async (newShows: Show[], newNews?: NewsItem[]) => {
    const cleanShows = newShows.filter(isConanShow).map(sanitizeShowImages);
    setShows(cleanShows);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanShows));
    if (newNews) setNews(newNews);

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

  const deleteEpisode = async (episodeId: string) => {
    const newShows = shows.map((show) => ({
      ...show,
      episodes: show.episodes.filter((e) => e.id !== episodeId),
    }));
    await saveAndSync(newShows);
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

  const logout = () => {
    firebaseLogout();
    localStorage.removeItem("user_display_name");
    setMemberUser(null);
    setAuthToken(null);
    setRole("guest");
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
    addEpisode,
    updateEpisode,
    deleteEpisode,
    toggleEpisodeStatus,
    reorderEpisodes,
    addShow,
    saveAndSync,
    logout,
  };
}
