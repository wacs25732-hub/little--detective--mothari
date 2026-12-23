import { useState, useEffect, useRef, Suspense, useCallback } from "react";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import { MotionConfig, AnimatePresence, motion } from "motion/react";
import { Toaster, toast } from "sonner";
import ScrollUI from "./components/ScrollUI";
import ReactiveBackground from "./components/ReactiveBackground";
import ConanDashboard, { DashboardTab } from "./components/ConanDashboard";
import DetectiveBrandLogo from "./components/DetectiveBrandLogo";
import { useStore } from "./store";
import { useAppContext } from "./AppContext";
import { t } from "./lib/i18n";
import { useLibrary, initCloudLibrarySync } from "./lib/useLibrary";
import { exportUserStatsFile } from "./lib/exportStats";
import { safeStorageGet, safeStorageGetJson, safeStorageSet, safeStorageSetJson } from "./lib/storage";
import { getScreenPrefsSummary } from "./lib/screenPrefs";
import { trackSiteEvent } from "./lib/activityTracker";
import { useMemberIdentity } from "./lib/useMemberIdentity";
import {
  Lock,
  X,
  LogOut,
  Shield,
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
  Globe,
  User as UserIcon,
  Search as SearchIcon,
  Heart,
  Download,
  FileJson,
  FileSpreadsheet,
  Smartphone,
  Volume2,
  VolumeX,
  BarChart3,
  SlidersHorizontal,
  Bell,
  Home,
  Tv,
  Film,
  Users,
  Menu,
  Newspaper,
  MessageSquare,
  Brain,
  Sparkles,
  Monitor,
  ArrowLeft,
  ArrowRight,
  Gamepad2,
  Maximize2,
  Wrench,
  Star,
} from "lucide-react";
import { readLocalNotificationPrefs } from "./components/NotificationSettingsSection";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playShutterClick,
  playSuccessBell,
  playTabChime,
} from "./lib/conanSfx";

import { AGASA_PORTRAIT_IMAGE } from "./lib/initialData";
import SiteIntroSplash from "./components/SiteIntroSplash";

const AdminPanel = lazyWithRetry(() => import("./components/AdminPanel"));
const ProfileStatsChart = lazyWithRetry(() => import("./components/ProfileStatsChart"));
const WelcomeOnboardingModal = lazyWithRetry(() => import("./components/WelcomeOnboardingModal"));
const AgasaAssistantModal = lazyWithRetry(() => import("./components/AgasaAssistantModal"));
const ScreenSizeModal = lazyWithRetry(() => import("./components/ScreenSizeModal"));
const MemberProfileEditor = lazyWithRetry(() => import("./components/MemberProfileEditor"));

const ONBOARDING_STORAGE_KEY = "conan_onboarding_v1";
const SESSION_INTRO_KEY = "conan_session_intro_seen_v1";

function isMovie29DeepLink(): boolean {
  try {
    const hash = window.location.hash.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const ev = (params.get("event") || "").toLowerCase();
    return hash === "#movie29" || ev === "movie29";
  } catch {
    return false;
  }
}

function shouldShowSiteIntro(): boolean {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === "#admin" || hash === "#moderator" || isMovie29DeepLink()) return false;
    return window.sessionStorage.getItem(SESSION_INTRO_KEY) !== "1";
  } catch {
    return true;
  }
}

function shouldShowInitialOnboarding(): boolean {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === "#admin" || hash === "#moderator" || isMovie29DeepLink()) return false;
    return safeStorageGet(ONBOARDING_STORAGE_KEY) !== "done";
  } catch {
    return false;
  }
}

function GoogleGlyph() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
      />
    </svg>
  );
}

export default function App() {
  const {
    shows,
    news,
    role,
    authToken,
    securityStatus,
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
    loadingConfig,
    imageLibrary,
    addLibraryImage,
    updateLibraryImage,
    deleteLibraryImage,
    addEpisode,
    updateEpisode,
    deleteEpisode,
    toggleEpisodeStatus,
    reorderEpisodes,
    addNews,
    updateNews,
    deleteNews,
    triviaQuestions,
    addTriviaQuestion,
    updateTriviaQuestion,
    deleteTriviaQuestion,
    toggleTriviaQuestionActive,
    characters,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    episodeRatings,
    rateEpisode,
    communityStats,
    refreshCommunityStats,
    recordVisitPing,
  } = useStore();

  const {
    language,
    setLanguage,
    phoneMode,
    layoutPreference,
    detectedMobile,
    setLayoutPreference,
    togglePhoneMode,
    soundEnabled,
    toggleSound,
    screenPrefs,
    updateScreenPrefs,
    resetScreenPrefs,
  } = useAppContext();
  const { favorites, watched, watchLog, watchNotes, progressMap } = useLibrary();
  const memberIdentity = useMemberIdentity(memberUser);

  const [activeTab, setActiveTab] = useState<DashboardTab>(() =>
    isMovie29DeepLink() ? "movie29" : "all"
  );
  const [showSiteIntro, setShowSiteIntro] = useState<boolean>(shouldShowSiteIntro);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(shouldShowInitialOnboarding);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [showExportFormats, setShowExportFormats] = useState(false);
  const [agasaOpen, setAgasaOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [screenSettingsOpen, setScreenSettingsOpen] = useState(false);
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);

  useEffect(() => {
    const onOpenScreenSettings = () => setScreenSettingsOpen(true);
    window.addEventListener("open-screen-settings", onOpenScreenSettings);
    return () => window.removeEventListener("open-screen-settings", onOpenScreenSettings);
  }, []);

  useEffect(() => {
    const onQuizVisibility = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      setIsQuizModalOpen(Boolean(detail));
    };
    window.addEventListener("quiz-modal-visibility", onQuizVisibility);
    return () => window.removeEventListener("quiz-modal-visibility", onQuizVisibility);
  }, []);

  // Admin & Moderator Room Access States
  const [authModalMode, setAuthModalMode] = useState<"admin" | "moderator" | null>(null);
  const [activeRoomMode, setActiveRoomMode] = useState<"admin" | "moderator" | null>(null);
  const [secretPassword, setSecretPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [initialOneTimeCode, setInitialOneTimeCode] = useState<string | null>(null);
  const [logoClicks, setLogoClicks] = useState<number[]>([]);

  // Auto-hide Phone Mode floating dock while scrolling down (like a native iOS/Android app)
  useEffect(() => {
    const root = document.documentElement;
    if (!phoneMode || !screenPrefs.autoHideDock || mobileMoreOpen || screenSettingsOpen || isQuizModalOpen || activeRoomMode) {
      root.dataset.dockHidden = "false";
      return;
    }
    let lastY = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        if (y < 60) {
          root.dataset.dockHidden = "false";
        } else if (y > lastY + 12) {
          root.dataset.dockHidden = "true";
        } else if (y < lastY - 8) {
          root.dataset.dockHidden = "false";
        }
        lastY = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
      root.dataset.dockHidden = "false";
    };
  }, [phoneMode, screenPrefs.autoHideDock, mobileMoreOpen, screenSettingsOpen, isQuizModalOpen, activeRoomMode]);

  useEffect(() => {
    initCloudLibrarySync();
  }, []);

  // Detect newly published episodes/movies/specials and trigger browser + toast alerts
  useEffect(() => {
    if (!shows || shows.length === 0) return;
    const allPublished = shows.flatMap((show) =>
      show.episodes
        .filter((ep) => ep.status !== "draft")
        .map((ep) => ({
          ep,
          isMovie: show.id === "conan-movies" || ep.type === "movie",
        }))
    );
    const currentIds = allPublished.map((item) => item.ep.id);

    try {
      const knownList = safeStorageGetJson<string[] | null>("conan_known_episode_ids", null);
      if (!knownList) {
        safeStorageSetJson("conan_known_episode_ids", currentIds);
        return;
      }
      const knownSet = new Set<string>(knownList);
      const newlyPublished = allPublished.filter((item) => !knownSet.has(item.ep.id));

      if (newlyPublished.length > 0) {
        safeStorageSetJson("conan_known_episode_ids", currentIds);
        const prefs = readLocalNotificationPrefs();
        const matching = newlyPublished.filter(({ ep, isMovie }) => {
          if (prefs.notifyCanonOnly && !isMovie && ep.type !== "manga") return false;
          if (isMovie) return prefs.notifyMovies;
          if (ep.type === "special") return prefs.notifySpecials;
          return prefs.notifyEpisodes;
        });

        if (matching.length > 0) {
          const first = matching[0].ep;
          const headline =
            language === "ar"
              ? `جديد في المتحري الصغير: ${first.title}`
              : `New release: ${first.title}`;
          const extra =
            matching.length > 1
              ? language === "ar"
                ? ` (+${matching.length - 1} إصدار جديد)`
                : ` (+${matching.length - 1} more)`
              : "";
          toast.info(`${headline}${extra}`);
          if (soundEnabled) {
            playConanChime();
          }
          if (
            prefs.browserNotifications &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission === "granted"
          ) {
            new window.Notification(
              language === "ar" ? "المتحري الصغير · حلقة جديدة" : "Little Detective · New Release",
              {
                body: `${first.title}${extra}`,
                icon: "/assets/aistudio/image_71736792.png",
              }
            );
          }
        }
      }
    } catch {
      /* ignore localStorage/Notification errors */
    }
  }, [shows, language, soundEnabled]);

  useEffect(() => {
    const handleHashCheck = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === "#admin") {
        if (role === "admin") {
          setActiveRoomMode("admin");
        } else {
          setAuthModalMode("admin");
        }
      } else if (hash === "#moderator") {
        if (role === "moderator" || role === "admin") {
          setActiveRoomMode("moderator");
        } else {
          setAuthModalMode("moderator");
        }
      } else if (isMovie29DeepLink()) {
        setActiveTab("movie29");
        setShowSiteIntro(false);
        setShowOnboarding(false);
      }
    };

    handleHashCheck();
    window.addEventListener("hashchange", handleHashCheck);
    return () => window.removeEventListener("hashchange", handleHashCheck);
  }, [role]);

  // Escape closes the lightweight modals & listen for open-agasa triggers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShowMemberModal(false);
      setMobileMoreOpen(false);
      setMemberAuthError(null);
    };
    const onOpenAgasa = () => setAgasaOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-agasa", onOpenAgasa);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-agasa", onOpenAgasa);
    };
  }, [setMemberAuthError]);

  // Global delegated Detective Conan SFX dispatcher on interactive clicks
  useEffect(() => {
    const handleDelegatedSfx = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest("button, [role='button'], a[href]") as HTMLElement | null;
      if (!interactive) return;
      if ((interactive as HTMLButtonElement).disabled) return;

      const sfxType = interactive.getAttribute("data-sfx");
      if (sfxType === "none") return;
      if (sfxType === "deduction") {
        playDeductionChord();
        return;
      }
      if (sfxType === "chime") {
        playConanChime();
        return;
      }
      if (sfxType === "tab") {
        playTabChime();
        return;
      }
      if (sfxType === "success") {
        playSuccessBell();
        return;
      }
      if (sfxType === "shutter") {
        playShutterClick();
        return;
      }
      playButtonClick();
    };

    document.addEventListener("click", handleDelegatedSfx, true);
    return () => document.removeEventListener("click", handleDelegatedSfx, true);
  }, []);

  const openAdminRoom = () => {
    setPasswordError("");
    setSecretPassword("");
    setConfirmPassword("");
    if (role === "admin") {
      setActiveRoomMode("admin");
    } else {
      setAuthModalMode("admin");
    }
  };

  const openModeratorRoom = () => {
    setPasswordError("");
    setSecretPassword("");
    setConfirmPassword("");
    if (role === "moderator" || role === "admin") {
      setActiveRoomMode("moderator");
    } else {
      setAuthModalMode("moderator");
    }
  };

  const mobileTopNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const navEl = mobileTopNavRef.current;
    if (!navEl) return;
    const activeBtn = navEl.querySelector<HTMLButtonElement>(`[data-nav-tab="${activeTab}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeTab]);

  const handleSelectTab = (tab: DashboardTab) => {
    const isSameTab = tab === activeTab;
    setActiveTab(tab);
    setMobileMoreOpen(false);
    try {
      const url = new URL(window.location.href);
      if (tab === "movie29") {
        url.searchParams.set("event", "movie29");
        if (url.hash.toLowerCase() === "#movie29") url.hash = "";
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      } else if (url.searchParams.get("event")?.toLowerCase() === "movie29" || url.hash.toLowerCase() === "#movie29") {
        url.searchParams.delete("event");
        if (url.hash.toLowerCase() === "#movie29") url.hash = "";
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    } catch {
      /* ignore history errors */
    }
    window.dispatchEvent(new Event("close-player"));
    if (!isSameTab) {
      trackSiteEvent("tab_view", {
        targetId: tab,
        targetLabel:
          tab === "all"
            ? "الرئيسية"
            : tab === "episodes"
            ? "الحلقات (الأعمال الكونانية)"
            : tab === "movies"
            ? "الأفلام"
            : tab === "specials"
            ? "الخاصة والمانغا"
            : tab === "characters"
            ? "الشخصيات"
            : tab === "stats"
            ? "إحصائياتي"
            : tab === "discussions"
            ? "المناقشات"
            : tab === "movie29"
            ? "فعالية تقييم الفيلم 29"
            : "غرفة الأخبار",
        user: memberUser,
      });
    }
    if (isSameTab || window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleCompleteOnboarding = useCallback(
    (accountType: "google" | "guest") => {
      safeStorageSet(ONBOARDING_STORAGE_KEY, "done");
      setShowOnboarding(false);
      void recordVisitPing({
        layoutMode: phoneMode ? "phone" : "desktop",
        accountType,
        countVisit: false,
      });
    },
    [phoneMode, recordVisitPing]
  );

  const handleLogoClick = () => {
    const now = Date.now();
    const recent = [...logoClicks.filter((timestamp) => now - timestamp < 3500), now];
    setLogoClicks(recent);

    if (recent.length >= 5) {
      setLogoClicks([]);
      openAdminRoom();
    } else {
      handleSelectTab("all");
    }
  };

  const closeAuthModal = () => {
    setAuthModalMode(null);
    setPasswordError("");
    setSecretPassword("");
    setConfirmPassword("");
    const hash = window.location.hash.toLowerCase();
    if (hash === "#admin" || hash === "#moderator") {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const isFirstRunAdminClaim = authModalMode === "admin" && securityStatus && !securityStatus.adminConfigured;

  const handleRoomAuth = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const entered = secretPassword.trim();
    if (!entered) return;

    setIsAuthenticating(true);
    setPasswordError("");

    try {
      if (isFirstRunAdminClaim) {
        if (entered.length < 6) {
          setPasswordError(
            language === "ar"
              ? "يجب أن تتكون كلمة المرور من 6 خانات على الأقل."
              : "Password must be at least 6 characters."
          );
          return;
        }
        if (entered !== confirmPassword.trim()) {
          setPasswordError(
            language === "ar" ? "كلمتا المرور غير متطابقتين." : "Passwords do not match."
          );
          return;
        }
        const res = await claimAdminPassword(entered);
        if (!res.ok) {
          setPasswordError(res.error);
          return;
        }
        setInitialOneTimeCode(res.initialModeratorCode || null);
        setAuthModalMode(null);
        setActiveRoomMode("admin");
        setSecretPassword("");
        setConfirmPassword("");
        return;
      }

      if (authModalMode === "moderator") {
        const res = await loginModerator(entered);
        if (!res.ok) {
          setPasswordError(
            language === "ar"
              ? "رمز المشرف غير صحيح أو انتهت صلاحيته بالتدوير الدوري."
              : res.error
          );
          return;
        }
        setAuthModalMode(null);
        setActiveRoomMode("moderator");
        setSecretPassword("");
        return;
      }

      if (authModalMode === "admin") {
        const res = await loginAdmin(entered);
        if (!res.ok) {
          setPasswordError(
            language === "ar" ? "كلمة مرور الإدارة غير صحيحة." : res.error
          );
          return;
        }
        setAuthModalMode(null);
        setActiveRoomMode("admin");
        setSecretPassword("");
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  if (loadingConfig) {
    return (
      <div className="min-h-screen bg-[#07090E] flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div
      className={`relative isolate min-h-screen bg-[#07090E] text-slate-100 flex flex-col font-sans selection:bg-red-600/30 ${
        phoneMode
          ? `phone-shell-sized overflow-x-clip pb-[calc(6rem+var(--safe-bottom-offset,0px))] ${
              screenPrefs.desktopBezelFrame && !screenPrefs.phoneFullWidth && screenPrefs.phoneWidthPreset !== "full"
                ? "md:border-x md:border-white/15 md:shadow-[0_0_80px_rgba(0,0,0,0.88)]"
                : ""
            }`
          : "overflow-x-clip"
      }`}
      data-accent={platformConfig.accentTheme || "crimson"}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <ReactiveBackground activeTab={activeTab === "movie29" ? "movies" : activeTab} phoneMode={phoneMode} />
      {/* Strict 3-Zone Top Bar Contract (Native App Header in Phone Mode) */}
      <header className={`sticky top-0 z-[105] glass-surface border-b border-white/10 ${phoneMode ? "phone-app-chrome phone-header-safe" : "pt-safe"}`}>
        <div
          className={`max-w-6xl mx-auto flex items-center justify-between ${
            phoneMode ? "px-3 h-14 gap-2" : "px-4 sm:px-8 h-16 gap-6"
          }`}
        >
          {/* Zone 1: Dynamic App Bar (Back + Page Title on inner tabs in Phone Mode, Brand Emblem on Home) */}
          {phoneMode && activeTab !== "all" ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("all")}
                aria-label={language === "ar" ? "العودة للرئيسية" : "Back to Home"}
                className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 inline-flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer shrink-0"
              >
                {language === "ar" ? (
                  <ArrowRight className="w-4 h-4" />
                ) : (
                  <ArrowLeft className="w-4 h-4" />
                )}
              </button>
              <span className="font-display text-base font-bold text-white truncate">
                {activeTab === "episodes"
                  ? t(language, "navEpisodes")
                  : activeTab === "movies"
                  ? t(language, "navMovies")
                  : activeTab === "specials"
                  ? t(language, "navSpecials")
                  : activeTab === "characters"
                  ? t(language, "navCharacters")
                  : activeTab === "stats"
                  ? t(language, "navStats")
                  : activeTab === "discussions"
                  ? language === "ar"
                    ? "المناقشات"
                    : "Discussions"
                  : activeTab === "movie29"
                  ? language === "ar"
                    ? "فيلم 29"
                    : "Movie 29"
                  : t(language, "navNews")}
              </span>
            </div>
          ) : (
            <DetectiveBrandLogo
              language={language}
              phoneMode={phoneMode}
              brandNameAr={platformConfig.brandNameAr}
              brandNameEn={platformConfig.brandNameEn}
              onClick={handleLogoClick}
            />
          )}

          {/* Zone 2: Concise Single-line Navigation Links (hidden in Phone Mode) */}
          <nav
            className={`${
              phoneMode ? "hidden" : "hidden md:flex"
            } items-center gap-3 lg:gap-5 text-[14px] lg:text-[15px] font-semibold`}
          >
            {(
              [
                { key: "all", label: t(language, "navHome") },
                { key: "episodes", label: t(language, "navEpisodes") },
                { key: "movies", label: t(language, "navMovies") },
                { key: "specials", label: t(language, "navSpecials") },
                { key: "characters", label: t(language, "navCharacters") },
                { key: "stats", label: t(language, "navStats") },
                { key: "discussions", label: language === "ar" ? "المناقشات" : "Discussions" },
                { key: "movie29", label: language === "ar" ? "فيلم 29" : "Movie 29" },
                { key: "news", label: t(language, "navNews") },
              ] as const
            ).map((navItem) => (
              <button
                key={navItem.key}
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab(navItem.key)}
                className={`py-1.5 px-1 border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === navItem.key
                    ? "border-red-500 text-white drop-shadow-[0_0_8px_rgba(239,68,68,0.45)]"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {navItem.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Desktop Utility Actions OR Decluttered Phone Mode Header */}
          {phoneMode ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-palette"))}
                aria-label={t(language, "quickSearch")}
                title={t(language, "quickSearch")}
                className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 inline-flex items-center justify-center text-slate-200 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <SearchIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => window.dispatchEvent(new Event("open-notifications"))}
                aria-label={t(language, "alertsNavLabel")}
                title={t(language, "alertsNavLabel")}
                className="relative w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 inline-flex items-center justify-center text-slate-200 hover:text-red-400 active:scale-90 transition-all cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => {
                  togglePhoneMode();
                  void recordVisitPing({
                    layoutMode: "desktop",
                    accountType: memberUser ? "google" : "guest",
                    countVisit: false,
                  });
                }}
                aria-label={t(language, "desktopMode")}
                title={t(language, "desktopMode")}
                className="hidden md:inline-flex w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 items-center justify-center text-slate-200 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <Monitor className="w-4 h-4" />
              </button>

              {memberUser ? (
                <button
                  type="button"
                  onClick={() => setShowMemberModal(true)}
                  aria-label={memberIdentity.displayName || t(language, "memberAccount")}
                  className="w-10 h-10 rounded-full border border-white/15 bg-white/[0.06] inline-flex items-center justify-center overflow-hidden active:scale-90 transition-transform cursor-pointer"
                >
                  {memberIdentity.photoURL ? (
                    <img
                      src={memberIdentity.photoURL}
                      alt={memberIdentity.displayName || "Member"}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserIcon className="w-4 h-4 text-red-400" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isMemberSigningIn}
                  onClick={signInMemberWithGoogle}
                  aria-label={t(language, "signInGoogle")}
                  title={t(language, "signInGoogle")}
                  className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 inline-flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer disabled:opacity-60"
                >
                  <GoogleGlyph />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                data-sfx="none"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? t(language, "soundOn") : t(language, "soundOff")}
                title={soundEnabled ? t(language, "soundOn") : t(language, "soundOff")}
                className={`glass-btn p-2 rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                  soundEnabled
                    ? "text-red-400 hover:text-red-300"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => {
                  const nextPhone = !phoneMode;
                  togglePhoneMode();
                  void recordVisitPing({
                    layoutMode: nextPhone ? "phone" : "desktop",
                    accountType: memberUser ? "google" : "guest",
                    countVisit: false,
                  });
                }}
                aria-pressed={phoneMode}
                aria-label={t(language, "phoneMode")}
                title={t(language, "phoneMode")}
                className="glass-btn inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span className="hidden lg:inline">{t(language, "phoneMode")}</span>
              </button>

              <button
                type="button"
                data-sfx="click"
                onClick={() => setScreenSettingsOpen(true)}
                aria-label={language === "ar" ? "تخصيص حجم وأبعاد الشاشة" : "Screen Size Settings"}
                title={language === "ar" ? "تخصيص حجم وأبعاد الشاشة" : "Screen Size Settings"}
                className="glass-btn p-2 rounded-xl text-slate-300 hover:text-amber-300 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("stats")}
                aria-label={t(language, "navStats")}
                title={t(language, "statsCenterTitle")}
                className={`glass-btn p-2 rounded-xl cursor-pointer ${
                  activeTab === "stats"
                    ? "text-emerald-400 border-emerald-500/45 bg-emerald-500/15"
                    : "text-slate-300 hover:text-emerald-400"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-notifications"))}
                aria-label={t(language, "alertsNavLabel")}
                title={t(language, "alertsNavLabel")}
                className="glass-btn p-2 rounded-xl text-slate-300 hover:text-red-400 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                aria-label={t(language, "reopenSetup")}
                title={t(language, "reopenSetup")}
                className="glass-btn p-2 rounded-xl text-slate-300 hover:text-white cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => setShowSiteIntro(true)}
                aria-label={language === "ar" ? "إعادة تشغيل الافتتاحية" : "Replay Opening Intro"}
                title={language === "ar" ? "إعادة تشغيل الافتتاحية" : "Replay Opening Intro"}
                className="glass-btn p-2 rounded-xl text-slate-300 hover:text-amber-300 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-favorites"))}
                aria-label={t(language, "myFavorites")}
                title={t(language, "myFavorites")}
                className="glass-btn relative p-2 rounded-xl text-slate-300 hover:text-red-400 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${favorites.length > 0 ? "text-red-500 fill-current" : ""}`} />
                {favorites.length > 0 && (
                  <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-[10px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                    {favorites.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-palette"))}
                aria-label={t(language, "quickSearch")}
                title={`${t(language, "quickSearch")} (Ctrl + K)`}
                className="glass-btn p-2 rounded-xl text-slate-300 hover:text-white cursor-pointer"
              >
                <SearchIcon className="w-4 h-4" />
              </button>
              {memberUser ? (
                <button
                  type="button"
                  onClick={() => setShowMemberModal(true)}
                  title={memberIdentity.displayName || memberUser.email || t(language, "memberAccount")}
                  className="glass-btn inline-flex items-center gap-2 text-xs font-semibold text-white rounded-xl ps-1.5 pe-3 py-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {memberIdentity.photoURL ? (
                    <img
                      src={memberIdentity.photoURL}
                      alt={memberIdentity.displayName || "Member"}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0 border border-white/15"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-red-600/20 text-red-400 flex items-center justify-center shrink-0">
                      <UserIcon className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <span
                    dir="auto"
                    className="hidden sm:inline-block max-w-[115px] xl:max-w-[165px] truncate leading-tight"
                  >
                    {memberIdentity.displayName || memberUser.email?.split("@")[0]}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isMemberSigningIn}
                  onClick={signInMemberWithGoogle}
                  title={t(language, "signInGoogle")}
                  className="glass-btn inline-flex items-center gap-2 text-xs font-semibold text-white rounded-xl px-4 py-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <GoogleGlyph />
                  <span className="inline">
                    {isMemberSigningIn ? t(language, "signingIn") : t(language, "signInGoogle")}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Mobile Viewport Strip (shown only on mobile browsers when NOT in dedicated Phone Mode bottom-tab shell) */}
        {!phoneMode && (
          <nav
            ref={mobileTopNavRef}
            aria-label={language === "ar" ? "شريط الأقسام" : "Section navigation"}
            className="md:hidden flex h-11 border-t border-white/8 px-3.5 items-center gap-4 overflow-x-auto hide-scrollbar scroll-strip text-xs font-medium"
          >
            {(
              [
                { key: "all", label: t(language, "navHome") },
                { key: "episodes", label: t(language, "navEpisodes") },
                { key: "movies", label: t(language, "navMovies") },
                { key: "specials", label: t(language, "navSpecials") },
                { key: "characters", label: t(language, "navCharacters") },
                { key: "stats", label: t(language, "navStats") },
                { key: "discussions", label: language === "ar" ? "المناقشات" : "Discussions" },
                { key: "movie29", label: language === "ar" ? "فيلم 29" : "Movie 29" },
                { key: "news", label: t(language, "navNews") },
              ] as const
            ).map((navItem) => {
              const isActive = activeTab === navItem.key;
              return (
                <button
                  key={navItem.key}
                  type="button"
                  data-nav-tab={navItem.key}
                  data-sfx="tab"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => handleSelectTab(navItem.key)}
                  className={`relative h-full inline-flex items-center px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 ${
                    isActive ? "text-red-400 font-semibold" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{navItem.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="mobileTopNavIndicator"
                      transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.85)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Live Announcement Banner (Configured in Admin / Moderator Room) */}
      {platformConfig.announcementEnabled &&
        (language === "ar"
          ? platformConfig.announcementTextAr || platformConfig.announcementTextEn
          : platformConfig.announcementTextEn || platformConfig.announcementTextAr) && (
          <div
            role="status"
            className={`relative z-20 border-b text-xs font-semibold ${
              platformConfig.announcementTone === "amber"
                ? "bg-amber-950/70 border-amber-500/35 text-amber-100"
                : platformConfig.announcementTone === "emerald"
                ? "bg-emerald-950/70 border-emerald-500/35 text-emerald-100"
                : platformConfig.announcementTone === "slate"
                ? "bg-slate-900/90 border-white/15 text-slate-100"
                : "bg-red-950/75 border-red-500/35 text-red-100"
            }`}
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-8 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  platformConfig.announcementTone === "amber"
                    ? "bg-amber-400"
                    : platformConfig.announcementTone === "emerald"
                    ? "bg-emerald-400"
                    : platformConfig.announcementTone === "slate"
                    ? "bg-slate-300"
                    : "bg-red-400"
                }`}
                aria-hidden="true"
              />
              <span className="leading-snug">
                {language === "ar"
                  ? platformConfig.announcementTextAr || platformConfig.announcementTextEn
                  : platformConfig.announcementTextEn || platformConfig.announcementTextAr}
              </span>
              {platformConfig.announcementLink && (
                <a
                  href={platformConfig.announcementLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-white transition-colors shrink-0"
                >
                  {language === "ar" ? "التفاصيل" : "Details"}
                </a>
              )}
            </div>
          </div>
        )}

      {/* Staff Maintenance Preview Notice (shown when Maintenance Mode is ON for authenticated staff) */}
      {platformConfig.maintenanceMode && (role === "admin" || role === "moderator") && (
        <div className="relative z-20 bg-amber-600/20 border-b border-amber-500/40 text-amber-100 text-xs font-semibold">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-1.5 flex items-center justify-center gap-2 text-center">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              {language === "ar"
                ? "وضع الصيانة مفعّل حالياً للزوار — يمكنك المتابعة والمعاينة بصلاحيتك كإداري أو مشرف."
                : "Maintenance mode is active for visitors — previewing with staff access."}
            </span>
          </div>
        </div>
      )}

      <main
        className="relative z-10 flex-1"
        style={
          screenPrefs.sidePadding > 0
            ? { paddingInline: "var(--app-side-pad, 0px)" }
            : undefined
        }
      >
        {platformConfig.maintenanceMode && role !== "admin" && role !== "moderator" ? (
          <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              {language === "ar" ? "المنصة تحت الصيانة المؤقتة" : "Temporary Maintenance"}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {language === "ar"
                ? platformConfig.maintenanceMessageAr ||
                  "نجري حالياً تحديثات سريعة للمنصة لتحسين تجربة المشاهدة. سنعود للعمل قريباً."
                : platformConfig.maintenanceMessageEn ||
                  "We are performing a quick update to improve your experience. Back shortly."}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openModeratorRoom}
                className="glass-btn px-4 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                {t(language, "moderatorRoom")}
              </button>
              <button
                type="button"
                onClick={openAdminRoom}
                className="glass-btn px-4 py-2 rounded-xl text-xs font-semibold text-amber-300 hover:text-white cursor-pointer"
              >
                {t(language, "adminRoom")}
              </button>
            </div>
          </div>
        ) : (
        <ConanDashboard
          activeTab={activeTab}
          onChangeTab={handleSelectTab}
          shows={shows}
          news={news}
          role={role}
          staffToken={authToken}
          platformConfig={platformConfig}
          onUpdatePlatformConfig={updatePlatformConfig}
          onUpdateEpisode={updateEpisode}
          imageLibrary={imageLibrary}
          triviaQuestions={triviaQuestions}
          characters={characters}
          episodeRatings={episodeRatings}
          onRateEpisode={rateEpisode}
          memberUser={memberUser}
          isMemberSigningIn={isMemberSigningIn}
          onSignInGoogle={signInMemberWithGoogle}
        />
        )}
      </main>

      {/* Clean Quiet Glass Footer (Home screen only, hidden while an event/quiz modal is open) */}
      {activeTab === "all" && !isQuizModalOpen && platformConfig.showFooterToggle !== false && (
        <footer
          className={`relative z-10 mt-auto border-t border-white/10 glass-surface ${
            phoneMode ? "py-1.5 px-2.5" : "py-1.5 px-3 sm:px-4"
          }`}
        >
            <div
              className={`max-w-6xl mx-auto flex items-center justify-between text-[10px] leading-tight text-slate-500 ${
                phoneMode ? "flex-col text-center gap-1" : "flex-col sm:flex-row gap-1.5"
              }`}
            >
              <div
                className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center ${
                  phoneMode ? "" : "sm:justify-start sm:text-start"
                }`}
              >
                <span>
                  © {new Date().getFullYear()} {t(language, "rights")}
                </span>
                <span className="text-slate-700" aria-hidden="true">·</span>
                <a
                  href={platformConfig.telegramUrl || "https://t.me/detective1196"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-red-400 font-medium transition-colors underline decoration-white/20 hover:decoration-red-400 underline-offset-2"
                >
                  <img
                    src="/assets/aistudio/image_71736792.png"
                    alt="Mothari"
                    referrerPolicy="no-referrer"
                    className="w-3 h-3 rounded-sm object-cover border border-white/15 shrink-0"
                  />
                  <span>{t(language, "developedBy")}</span>
                </a>
              </div>
              <div
                className={`flex flex-wrap items-center justify-center ${
                  phoneMode ? "gap-x-2 gap-y-0.5" : "gap-x-2.5 gap-y-0.5"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectTab("episodes")}
                  className="hover:text-slate-300 transition-colors cursor-pointer"
                >
                  {t(language, "navEpisodes")}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab("movies")}
                  className="hover:text-slate-300 transition-colors cursor-pointer"
                >
                  {t(language, "navMovies")}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab("characters")}
                  className="hover:text-slate-300 transition-colors cursor-pointer"
                >
                  {t(language, "navCharacters")}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab("stats")}
                  className="hover:text-slate-300 transition-colors cursor-pointer"
                >
                  {t(language, "navStats")}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab("news")}
                  className="hover:text-slate-300 transition-colors cursor-pointer"
                >
                  {t(language, "navNews")}
                </button>
                <button
                  type="button"
                  onClick={openModeratorRoom}
                  className="inline-flex items-center gap-0.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-2.5 h-2.5" />
                  <span>{t(language, "moderatorRoom")}</span>
                </button>
                <button
                  type="button"
                  onClick={openAdminRoom}
                  className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <Shield className="w-2.5 h-2.5" />
                  <span>{t(language, "adminRoom")}</span>
                </button>
              </div>
            </div>
        </footer>
      )}

      {/* Google Member Account Modal (Full-bleed Bottom Sheet on Mobile) */}
      {showMemberModal && memberUser && (
        <div
          className={`fixed inset-0 z-[110] flex justify-center bg-black/80 backdrop-blur-md modal-fade ${
            phoneMode ? "items-end p-0" : "items-end sm:items-center p-0 sm:p-4"
          }`}
          onClick={() => setShowMemberModal(false)}
        >
          <div
            className={`w-full max-h-[90vh] overflow-y-auto glass-surface border border-white/15 shadow-2xl relative ${
              phoneMode
                ? "md:max-w-[440px] rounded-t-3xl border-b-0 p-5 pb-7 pb-safe mobile-sheet-up"
                : "sm:max-w-lg rounded-t-3xl sm:rounded-2xl border-b-0 sm:border-b p-5 sm:p-6 pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-4" aria-hidden="true" />
            )}
            <button
              type="button"
              onClick={() => setShowMemberModal(false)}
              className="absolute top-4 end-4 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              aria-label={t(language, "close")}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3.5 mb-4">
              {memberIdentity.photoURL ? (
                <img
                  src={memberIdentity.photoURL}
                  alt={memberIdentity.displayName || "Member"}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-white/15"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-red-600/20 text-red-400 flex items-center justify-center">
                  <UserIcon className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white truncate">
                  {memberIdentity.displayName || t(language, "memberAccount")}
                </h2>
                <p className="text-xs text-slate-400 truncate font-mono">{memberUser.email}</p>
              </div>
            </div>

            <Suspense fallback={null}>
              <MemberProfileEditor
                memberUser={memberUser}
                language={language}
                onSaved={() => {
                  void recordVisitPing({
                    accountType: "google",
                    countVisit: false,
                    user: memberUser,
                  });
                }}
              />
            </Suspense>

            <Suspense fallback={null}>
              <ProfileStatsChart
                shows={shows}
                watched={watched}
                favorites={favorites}
                watchLog={watchLog}
                progressMap={progressMap}
                language={language}
              />
            </Suspense>

            {/* Quick jump to Notifications & Email Alerts */}
            <button
              type="button"
              data-sfx="chime"
              onClick={() => {
                setShowMemberModal(false);
                window.dispatchEvent(new Event("open-notifications"));
              }}
              className="w-full mb-3 min-h-[44px] inline-flex items-center justify-center gap-2 bg-red-600/10 hover:bg-red-600/20 border border-red-500/30 text-red-200 hover:text-white font-semibold py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-red-400" />
              <span>{t(language, "alertsSectionKicker")}</span>
            </button>

            {/* Export Watch Statistics & Favorites */}
            <div className="mb-3">
              {!showExportFormats ? (
                <button
                  type="button"
                  onClick={() => setShowExportFormats(true)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-red-600/15 border border-white/10 hover:border-red-500/40 text-slate-200 hover:text-white font-semibold py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-red-400" />
                  <span>
                    {language === "ar"
                      ? "تصدير الإحصائيات والمفضلة (JSON / CSV)"
                      : "Export Stats & Favorites (JSON / CSV)"}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 p-1.5 bg-[#07090E] border border-white/10 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      exportUserStatsFile("json", {
                        shows,
                        watched,
                        favorites,
                        watchLog,
                        progressMap,
                        watchNotes,
                        userName: memberIdentity.displayName,
                        userEmail: memberUser.email,
                      });
                      setShowExportFormats(false);
                      toast.success(
                        language === "ar"
                          ? "تم تصدير ملف JSON بنجاح"
                          : "Exported stats & favorites as JSON"
                      );
                    }}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      exportUserStatsFile("csv", {
                        shows,
                        watched,
                        favorites,
                        watchLog,
                        progressMap,
                        watchNotes,
                        userName: memberIdentity.displayName,
                        userEmail: memberUser.email,
                      });
                      setShowExportFormats(false);
                      toast.success(
                        language === "ar"
                          ? "تم تصدير ملف CSV بنجاح"
                          : "Exported stats & favorites as CSV"
                      );
                    }}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowExportFormats(false)}
                    aria-label={t(language, "close")}
                    className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t(language, "languageToggle")}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await signOutMember();
                  setShowMemberModal(false);
                }}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 font-semibold py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t(language, "signOut")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Error Notice Modal (shown only when onboarding modal isn't already showing inline notice) */}
      {memberAuthError && !showOnboarding && (
        <div
          className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md modal-fade"
          onClick={() => setMemberAuthError(null)}
        >
          <div
            className="w-full sm:max-w-sm glass-surface border border-red-500/40 p-6 pb-7 sm:pb-6 pb-safe rounded-t-3xl sm:rounded-2xl shadow-2xl relative modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">
                  {language === "ar" ? "تنبيه تسجيل الدخول" : "Sign-In Notice"}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">{memberAuthError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMemberAuthError(null)}
              className="glass-btn mt-5 w-full min-h-[44px] text-white font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
            >
              {t(language, "close")}
            </button>
          </div>
        </div>
      )}

      {/* Server-Verified Auth Modal (First-Run Admin Setup, Admin Login, or Rotated Moderator Code) */}
      {authModalMode && (
        <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md modal-fade">
          <div
            className="w-full sm:max-w-sm glass-surface border border-white/15 p-6 sm:p-7 pb-7 sm:pb-7 pb-safe rounded-t-3xl sm:rounded-2xl shadow-2xl relative modal-pop"
            dir="rtl"
          >
            <button
              type="button"
              onClick={closeAuthModal}
              className="absolute top-4 left-4 text-slate-500 hover:text-white cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>

            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center mx-auto mb-4 ${
                authModalMode === "moderator"
                  ? "bg-red-500/15 border-red-500/30 text-red-400"
                  : "bg-red-600/15 border-red-500/30 text-red-500"
              }`}
            >
              {authModalMode === "moderator" ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>

            <h2 className="text-lg font-bold text-white mb-1 text-center">
              {isFirstRunAdminClaim
                ? "تعيين كلمة مرور الإدارة لأول مرة"
                : authModalMode === "moderator"
                ? "الدخول إلى غرفة المشرف"
                : "الدخول إلى غرفة الإدارة"}
            </h2>
            <p className="text-xs text-slate-400 text-center mb-5 leading-relaxed">
              {isFirstRunAdminClaim
                ? "أنشئ كلمة مرور الإدارة الآن لتفعيل غرفة الإدارة وتوليد أول رمز متجدد للمشرفين."
                : authModalMode === "moderator"
                ? "أدخل رمز الدخول المتجدد المرسل إلى البريد الإلكتروني المعتمد."
                : "أدخل كلمة مرور الإدارة للتحكم الكامل بالمنصة وإعدادات التدوير."}
            </p>

            {authModalMode === "moderator" && securityStatus?.nextRotationAt && (
              <p className="text-[11px] font-mono text-red-400/90 text-center mb-4">
                التدوير القادم: {new Date(securityStatus.nextRotationAt).toLocaleString("ar-EG")}
              </p>
            )}

            <form onSubmit={handleRoomAuth} className="space-y-4">
              <div>
                <input
                  type={authModalMode === "moderator" ? "text" : "password"}
                  value={secretPassword}
                  onChange={(e) => {
                    setSecretPassword(e.target.value);
                    setPasswordError("");
                  }}
                  placeholder={authModalMode === "moderator" ? "XXXXXXXX" : "••••••"}
                  dir="ltr"
                  className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-3 text-center text-white focus:outline-none font-mono tracking-[0.25em] text-base uppercase"
                  autoFocus
                />
              </div>

              {isFirstRunAdminClaim && (
                <div>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordError("");
                    }}
                    placeholder="تأكيد كلمة المرور"
                    dir="ltr"
                    className="w-full bg-[#07090E] border border-white/15 focus:border-red-500 rounded-lg px-4 py-3 text-center text-white focus:outline-none font-mono tracking-[0.25em] text-base"
                  />
                </div>
              )}

              {passwordError && (
                <p className="text-xs text-red-400 text-center">{passwordError}</p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeAuthModal}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-slate-300 font-semibold py-2.5 rounded-lg text-xs cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className={`flex-1 text-white font-semibold py-2.5 rounded-lg text-xs cursor-pointer disabled:opacity-50 ${
                    authModalMode === "moderator"
                      ? "bg-red-600 hover:bg-red-500"
                      : "bg-red-600 hover:bg-red-500"
                  }`}
                >
                  {isAuthenticating
                    ? "جاري التحقق..."
                    : isFirstRunAdminClaim
                    ? "حفظ ودخول"
                    : "دخول"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ScrollUI language={language} phoneMode={phoneMode} />
      <Toaster
        theme="dark"
        position={phoneMode ? "top-center" : language === "ar" ? "bottom-left" : "bottom-right"}
        dir={language === "ar" ? "rtl" : "ltr"}
      />

      {/* Phone Mode Floating Frosted App Dock */}
      {phoneMode && !activeRoomMode && (
        <nav
          aria-label={language === "ar" ? "شريط التنقل السفلي" : "Mobile Bottom Navigation"}
          className="phone-app-chrome phone-dock-sized fixed inset-x-0 mx-auto z-[95] rounded-2xl bg-[#0C111E] border border-white/15 shadow-[0_14px_38px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)]"
        >
          <div className="grid grid-cols-5 h-[62px] items-center px-1.5 gap-0.5">
            {(
              [
                { key: "all", label: t(language, "navHome"), icon: Home },
                { key: "episodes", label: t(language, "navEpisodes"), icon: Tv },
                { key: "movies", label: t(language, "navMovies"), icon: Film },
                { key: "characters", label: t(language, "navCharacters"), icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key && !mobileMoreOpen;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-sfx="tab"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => handleSelectTab(item.key)}
                  className={`relative isolate h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors duration-200 active:scale-90 cursor-pointer ${
                    isActive
                      ? "text-red-400 font-bold"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="phoneBottomNavIndicator"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-red-500/14 border border-red-500/25 -z-10"
                    />
                  )}
                  <Icon className={`w-[20px] h-[20px] transition-transform ${isActive ? "scale-105" : ""}`} />
                  <span className="text-[11px] font-semibold leading-none truncate max-w-[70px]">
                    {item.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              data-sfx="tab"
              onClick={() => setMobileMoreOpen(true)}
              aria-expanded={mobileMoreOpen}
              className={`relative isolate h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors duration-200 active:scale-90 cursor-pointer ${
                mobileMoreOpen ||
                activeTab === "specials" ||
                activeTab === "news" ||
                activeTab === "discussions" ||
                activeTab === "movie29" ||
                activeTab === "stats"
                  ? "text-red-400 font-bold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {(mobileMoreOpen ||
                activeTab === "specials" ||
                activeTab === "news" ||
                activeTab === "discussions" ||
                activeTab === "movie29" ||
                activeTab === "stats") && (
                <motion.span
                  layoutId="phoneBottomNavIndicator"
                  transition={{ type: "spring", stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-red-500/14 border border-red-500/25 -z-10"
                />
              )}
              <Menu className="w-[20px] h-[20px]" />
              <span className="text-[11px] font-semibold leading-none truncate max-w-[70px]">
                {t(language, "alertsMoreLabel")}
              </span>
            </button>
          </div>
        </nav>
      )}

      {/* Phone Mode More Navigation Bottom Sheet Drawer */}
      {phoneMode && mobileMoreOpen && (
        <div
          className="fixed inset-0 z-[108] flex items-end justify-center bg-black/75 backdrop-blur-sm modal-fade"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl glass-surface border-t md:border-x border-white/15 p-4 pb-6 pb-safe max-h-[86vh] overflow-y-auto shadow-2xl mobile-sheet-up"
            style={{ maxWidth: "min(100%, var(--phone-max-width, 430px))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3.5" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <div>
                <h2 className="text-sm font-bold text-white">{t(language, "mobileMenuTitle")}</h2>
                <p className="text-xs text-slate-400 mt-0.5">{t(language, "mobileMenuSubtitle")}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label={t(language, "close")}
                className="w-10 h-10 rounded-full bg-white/[0.06] inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Native App Profile Summary Card */}
            <div className="mb-3 p-3 rounded-2xl bg-[#07090E]/90 border border-white/10 flex items-center justify-between gap-3">
              {memberUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setShowMemberModal(true);
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-start cursor-pointer"
                >
                  {memberIdentity.photoURL ? (
                    <img
                      src={memberIdentity.photoURL}
                      alt={memberIdentity.displayName || "Member"}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-red-600/20 text-red-400 flex items-center justify-center shrink-0">
                      <UserIcon className="w-4 h-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div dir="auto" className="text-xs font-bold text-white truncate">
                      {memberIdentity.displayName || memberUser.email}
                    </div>
                    <div className="text-[11px] text-emerald-400">{t(language, "memberStatus")}</div>
                  </div>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2.5 w-full">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-slate-300 shrink-0">
                      <UserIcon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {language === "ar" ? "وضع الضيف" : "Guest Mode"}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {language === "ar" ? "سجّل لمزامنة تقدمك" : "Sign in to sync"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isMemberSigningIn}
                    onClick={() => {
                      setMobileMoreOpen(false);
                      void signInMemberWithGoogle();
                    }}
                    className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <GoogleGlyph />
                    <span>{language === "ar" ? "دخول" : "Sign in"}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Featured Events Arcade Card (9 Games) */}
            <button
              type="button"
              data-sfx="deduction"
              onClick={() => {
                setMobileMoreOpen(false);
                window.dispatchEvent(new Event("open-quiz"));
              }}
              className="w-full mb-3 p-3.5 rounded-2xl bg-gradient-to-r from-red-600/20 via-amber-500/12 to-red-600/10 border border-red-500/35 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-600/25 border border-red-400/40 text-red-300 flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-5 h-5" />
                </div>
                <div className="text-start min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {language === "ar" ? "صالة الفعاليات والألعاب" : "Events & Games Arcade"}
                  </div>
                  <div className="text-[11px] text-amber-200/90 truncate">
                    {language === "ar" ? "13 لعبة وتحدي · اجمع نقاط XP" : "13 mini-games · Earn XP"}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-red-600 text-white text-[11px] font-mono font-bold shrink-0">
                13
              </span>
            </button>

            <button
              type="button"
              data-sfx="deduction"
              onClick={() => {
                setMobileMoreOpen(false);
                window.dispatchEvent(new Event("open-gadgets"));
              }}
              className="w-full mb-3 p-3 rounded-2xl bg-gradient-to-r from-sky-600/20 via-blue-950/20 to-sky-600/10 border border-sky-400/35 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-600/25 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0">
                  <Wrench className="w-4 h-4" />
                </div>
                <div className="text-start min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {language === "ar" ? "أدوات التحري (مختبر أغاسا)" : "Detective Gadgets Lab"}
                  </div>
                  <div className="text-[11px] text-sky-200/90 truncate">
                    {language === "ar" ? "الكرة الخارقة · الساعة المخدرة · ربطة الصوت" : "Power Soccer · Stun Watch · Voice Bowtie"}
                  </div>
                </div>
              </div>
            </button>

            {/* Quick Layout Mode Switcher (Phone / Auto / Desktop) */}
            <div className="mb-3 p-1 bg-[#07090E]/90 border border-white/10 rounded-xl grid grid-cols-3 gap-1">
              {(
                [
                  { key: "phone", label: t(language, "phoneMode"), icon: Smartphone },
                  { key: "auto", label: t(language, "autoLayoutTitle"), icon: Sparkles },
                  { key: "desktop", label: t(language, "desktopMode"), icon: Monitor },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = layoutPreference === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    data-sfx="tab"
                    onClick={() => {
                      setLayoutPreference(opt.key);
                      if (opt.key === "desktop") {
                        setMobileMoreOpen(false);
                      }
                      void recordVisitPing({
                        layoutMode:
                          opt.key === "desktop"
                            ? "desktop"
                            : opt.key === "phone"
                            ? "phone"
                            : detectedMobile
                            ? "phone"
                            : "desktop",
                        accountType: memberUser ? "google" : "guest",
                        countVisit: false,
                      });
                    }}
                    className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-red-600 text-white"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Screen Size & Dimensions Customizer Button */}
            <button
              type="button"
              data-sfx="click"
              onClick={() => {
                setMobileMoreOpen(false);
                setScreenSettingsOpen(true);
              }}
              className="w-full mb-3 p-3 rounded-2xl bg-[#07090E]/90 hover:bg-white/[0.05] border border-white/12 flex items-center justify-between gap-3 active:scale-[0.98] transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
                  <Maximize2 className="w-4 h-4" />
                </span>
                <div className="text-start min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {language === "ar" ? "تخصيص حجم وأبعاد الشاشة" : "Customize Screen Size"}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {language === "ar" ? "العرض، المقياس، الهوامش والنوتش" : "Width, scale, margins & notch"}
                  </div>
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-amber-500/12 border border-amber-400/25 text-amber-200 text-[10px] font-mono font-bold shrink-0">
                {getScreenPrefsSummary(screenPrefs, language)}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("specials")}
                className={`glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  activeTab === "specials" ? "glass-btn-active text-white" : "text-slate-200"
                }`}
              >
                <Sparkles className="w-4 h-4 text-red-400 shrink-0" />
                <span className="truncate">{t(language, "navSpecials")}</span>
              </button>

              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("discussions")}
                className={`glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  activeTab === "discussions" ? "glass-btn-active text-white" : "text-slate-200"
                }`}
              >
                <MessageSquare className="w-4 h-4 text-red-400 shrink-0" />
                <span className="truncate">{language === "ar" ? "المناقشات" : "Discussions"}</span>
              </button>

              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("movie29")}
                className={`glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  activeTab === "movie29" ? "glass-btn-active text-white" : "text-sky-200"
                }`}
              >
                <Star className="w-4 h-4 text-amber-400 fill-current shrink-0" />
                <span className="truncate">{language === "ar" ? "تقييم فيلم 29" : "Movie 29"}</span>
              </button>

              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("news")}
                className={`glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  activeTab === "news" ? "glass-btn-active text-white" : "text-slate-200"
                }`}
              >
                <Newspaper className="w-4 h-4 text-red-400 shrink-0" />
                <span className="truncate">{t(language, "navNews")}</span>
              </button>

              <button
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab("stats")}
                className={`glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  activeTab === "stats" ? "glass-btn-active text-white" : "text-slate-200"
                }`}
              >
                <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">{t(language, "navStats")}</span>
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => {
                  setMobileMoreOpen(false);
                  window.dispatchEvent(new Event("open-notifications"));
                }}
                className="glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <Bell className="w-4 h-4 text-red-400 shrink-0" />
                <span className="truncate">{t(language, "alertsNavLabel")}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  window.dispatchEvent(new Event("open-favorites"));
                }}
                className="glass-btn min-h-[48px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Heart className={`w-4 h-4 shrink-0 ${favorites.length > 0 ? "text-red-500 fill-current" : "text-slate-300"}`} />
                  <span className="truncate">{t(language, "myFavorites")}</span>
                </span>
                {favorites.length > 0 && (
                  <span className="text-[11px] font-mono text-red-400 tabular-nums">
                    {favorites.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-sfx="click"
                onClick={() => {
                  setMobileMoreOpen(false);
                  window.dispatchEvent(new Event("open-palette"));
                }}
                className="glass-btn min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <SearchIcon className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="truncate">{t(language, "quickSearch")}</span>
              </button>
            </div>

            {platformConfig.showAgasaButton !== false && (
            <button
              type="button"
              data-sfx="chime"
              onClick={() => {
                setMobileMoreOpen(false);
                setAgasaOpen(true);
              }}
              className="w-full min-h-[48px] mb-2.5 flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 text-white text-xs font-bold cursor-pointer"
            >
              <img
                src={AGASA_PORTRAIT_IMAGE}
                alt={t(language, "askAgasa")}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover object-top border border-amber-400/60 shrink-0"
              />
              <span>{t(language, "askAgasa")}</span>
            </button>
            )}

            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                data-sfx="none"
                onClick={toggleSound}
                className="glass-btn min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-red-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <span>{soundEnabled ? t(language, "soundOn") : t(language, "soundOff")}</span>
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
                className="glass-btn min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Globe className="w-4 h-4 text-slate-300" />
                <span>{t(language, "languageToggle")}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setShowOnboarding(true);
                }}
                className="glass-btn min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-slate-300" />
                <span className="truncate">{t(language, "reopenSetup")}</span>
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => {
                  setMobileMoreOpen(false);
                  togglePhoneMode();
                  void recordVisitPing({
                    layoutMode: "desktop",
                    accountType: memberUser ? "google" : "guest",
                    countVisit: false,
                  });
                }}
                className="glass-btn min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Monitor className="w-4 h-4 text-slate-300" />
                <span className="truncate">{t(language, "mobileDesktopSwitch")}</span>
              </button>

              <button
                type="button"
                data-sfx="chime"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setShowSiteIntro(true);
                }}
                className="col-span-2 glass-btn min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-amber-200 hover:text-white cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  {language === "ar" ? "إعادة تشغيل افتتاحية الموقع" : "Replay Opening Intro"}
                </span>
              </button>
            </div>

            <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  openModeratorRoom();
                }}
                className="glass-btn min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-300 hover:text-red-400 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="truncate">{t(language, "moderatorRoom")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  openAdminRoom();
                }}
                className="glass-btn min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="truncate">{t(language, "adminRoom")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Professor Agasa AI Launcher (Desktop only; Phone Mode accesses Agasa via Hero & More drawer) */}
      {platformConfig.showAgasaButton !== false && !phoneMode && !activeRoomMode && !showOnboarding && !showSiteIntro && (
        <button
          type="button"
          data-sfx="chime"
          onClick={() => setAgasaOpen(true)}
          aria-label={t(language, "askAgasa")}
          title={t(language, "agasaTitle")}
          className="fixed bottom-5 start-5 z-[85] glass-surface inline-flex items-center gap-2.5 border border-amber-400/50 hover:border-red-500/75 text-white rounded-2xl shadow-2xl transition-all hover:scale-[1.03] hover:shadow-[0_0_24px_-4px_rgba(220,38,38,0.45)] active:scale-95 cursor-pointer py-1.5 px-2.5 pe-3.5"
        >
          <span className="w-9 h-9 rounded-full bg-[#090D16] border border-amber-400/70 overflow-hidden shrink-0">
            <img
              src={AGASA_PORTRAIT_IMAGE}
              alt={t(language, "askAgasa")}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </span>
          <span className="text-xs font-bold whitespace-nowrap">
            {t(language, "askAgasa")}
          </span>
        </button>
      )}

      {/* Professor Agasa AI Assistant Modal */}
      {agasaOpen && (
        <Suspense fallback={null}>
          <AgasaAssistantModal
            open={agasaOpen}
            onClose={() => setAgasaOpen(false)}
            language={language}
            phoneMode={phoneMode}
          />
        </Suspense>
      )}

      {/* Opening Site Intro Splash (Showcases site image & Detective Conan design once per session or on replay) */}
      <AnimatePresence>
        {showSiteIntro && (
          <SiteIntroSplash
            key="site-intro-splash"
            language={language}
            brandNameAr={platformConfig.brandNameAr}
            brandNameEn={platformConfig.brandNameEn}
            onFinish={() => {
              try {
                window.sessionStorage.setItem(SESSION_INTRO_KEY, "1");
              } catch {
                /* ignore sessionStorage errors */
              }
              setShowSiteIntro(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* First-Visit Brand Welcome, Layout Selector & Google/Guest Entry */}
      {!showSiteIntro && showOnboarding && (
        <Suspense fallback={null}>
          <WelcomeOnboardingModal
            open={showOnboarding}
            language={language}
            onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
            layoutPreference={layoutPreference}
            detectedMobile={detectedMobile}
            onSelectLayoutPreference={setLayoutPreference}
            memberUser={memberUser}
            isMemberSigningIn={isMemberSigningIn}
            memberAuthError={memberAuthError}
            onClearAuthError={() => setMemberAuthError(null)}
            onSignInGoogle={signInMemberWithGoogle}
            onComplete={handleCompleteOnboarding}
          />
        </Suspense>
      )}

      {/* Admin / Moderator Room Overlay (Lazy-loaded only when opened) */}
      {activeRoomMode && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[130] bg-black/90 flex items-center justify-center">
              <div className="w-9 h-9 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <AdminPanel
            mode={activeRoomMode}
            roomToken={authToken}
            shows={shows}
            news={news}
            imageLibrary={imageLibrary}
            platformConfig={platformConfig}
            initialOneTimeCode={initialOneTimeCode}
            onUpdatePlatformConfig={updatePlatformConfig}
            onAddLibraryImage={addLibraryImage}
            onUpdateLibraryImage={updateLibraryImage}
            onDeleteLibraryImage={deleteLibraryImage}
            onFetchSecurityOverview={fetchAdminSecurityOverview}
            onUpdateRotationConfig={updateRotationConfig}
            onTriggerCodeRotation={triggerCodeRotation}
            onChangeAdminPassword={changeAdminPassword}
            onLogoutRoom={logoutRoom}
            onClose={() => {
              setActiveRoomMode(null);
              setInitialOneTimeCode(null);
              const hash = window.location.hash.toLowerCase();
              if (hash === "#admin" || hash === "#moderator") {
                window.history.replaceState(null, "", window.location.pathname);
              }
            }}
            onAddEpisode={addEpisode}
            onUpdateEpisode={updateEpisode}
            onDeleteEpisode={deleteEpisode}
            onToggleStatus={toggleEpisodeStatus}
            onReorderEpisodes={reorderEpisodes}
            onAddNews={addNews}
            onUpdateNews={updateNews}
            onDeleteNews={deleteNews}
            triviaQuestions={triviaQuestions}
            onAddTriviaQuestion={addTriviaQuestion}
            onUpdateTriviaQuestion={updateTriviaQuestion}
            onDeleteTriviaQuestion={deleteTriviaQuestion}
            onToggleTriviaQuestionActive={toggleTriviaQuestionActive}
            characters={characters}
            onAddCharacter={addCharacter}
            onUpdateCharacter={updateCharacter}
            onDeleteCharacter={deleteCharacter}
            communityStats={communityStats}
            onRefreshCommunityStats={refreshCommunityStats}
            episodeRatings={episodeRatings}
            catalogCloudStatus={catalogCloudStatus}
            onSyncCatalogNow={syncCatalogNowToFirestore}
            memberUser={memberUser}
            isMemberSigningIn={isMemberSigningIn}
            onSignInGoogle={signInMemberWithGoogle}
          />
        </Suspense>
      )}

      {screenSettingsOpen && (
        <Suspense fallback={null}>
          <ScreenSizeModal
            open={screenSettingsOpen}
            onClose={() => setScreenSettingsOpen(false)}
            language={language}
            phoneMode={phoneMode}
            onSwitchMode={(mode) => {
              setLayoutPreference(mode);
              void recordVisitPing({
                layoutMode: mode,
                accountType: memberUser ? "google" : "guest",
                countVisit: false,
              });
            }}
            prefs={screenPrefs}
            onUpdate={updateScreenPrefs}
            onReset={resetScreenPrefs}
          />
        </Suspense>
      )}

      {screenPrefs.eyeComfort && (
        <div className="screen-eye-comfort-overlay" aria-hidden="true" />
      )}
      {screenPrefs.screenDimmer < 100 && (
        <div className="screen-dimmer-overlay" aria-hidden="true" />
      )}
    </div>
    </MotionConfig>
  );
}
