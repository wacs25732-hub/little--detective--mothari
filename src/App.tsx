import { useState, useEffect, lazy, Suspense, useCallback } from "react";
import { Toaster, toast } from "sonner";
import ScrollUI from "./components/ScrollUI";
import ReactiveBackground from "./components/ReactiveBackground";
import ConanDashboard, { DashboardTab } from "./components/ConanDashboard";
import { useStore } from "./store";
import { useAppContext } from "./AppContext";
import { t } from "./lib/i18n";
import { useLibrary } from "./lib/useLibrary";
import { exportUserStatsFile } from "./lib/exportStats";
import {
  Lock,
  X,
  LogOut,
  Shield,
  ShieldCheck,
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
} from "lucide-react";
import {
  playButtonClick,
  playConanChime,
  playDeductionChord,
  playShutterClick,
  playSuccessBell,
  playTabChime,
} from "./lib/conanSfx";

import { AGASA_PORTRAIT_IMAGE } from "./lib/initialData";

const AdminPanel = lazy(() => import("./components/AdminPanel"));
const ProfileStatsChart = lazy(() => import("./components/ProfileStatsChart"));
const WelcomeOnboardingModal = lazy(() => import("./components/WelcomeOnboardingModal"));
const AgasaAssistantModal = lazy(() => import("./components/AgasaAssistantModal"));

const ONBOARDING_STORAGE_KEY = "conan_onboarding_v1";

function shouldShowInitialOnboarding(): boolean {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === "#admin" || hash === "#moderator") return false;
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== "done";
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
    uploadVideoFile,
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
    setPhoneMode,
    togglePhoneMode,
    soundEnabled,
    toggleSound,
  } = useAppContext();
  const { favorites, watched, watchLog } = useLibrary();

  const [activeTab, setActiveTab] = useState<DashboardTab>("all");
  const [showOnboarding, setShowOnboarding] = useState<boolean>(shouldShowInitialOnboarding);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [showExportFormats, setShowExportFormats] = useState(false);
  const [agasaOpen, setAgasaOpen] = useState(false);

  // Admin & Moderator Room Access States
  const [authModalMode, setAuthModalMode] = useState<"admin" | "moderator" | null>(null);
  const [activeRoomMode, setActiveRoomMode] = useState<"admin" | "moderator" | null>(null);
  const [secretPassword, setSecretPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [initialOneTimeCode, setInitialOneTimeCode] = useState<string | null>(null);
  const [logoClicks, setLogoClicks] = useState<number[]>([]);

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

  const handleSelectTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    window.dispatchEvent(new Event("close-player"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCompleteOnboarding = useCallback(
    (accountType: "google" | "guest") => {
      try {
        localStorage.setItem(ONBOARDING_STORAGE_KEY, "done");
      } catch {
        /* ignore storage error */
      }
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
    <div
      className={`relative min-h-screen bg-[#07090E] text-slate-100 flex flex-col font-sans selection:bg-red-600/30 ${
        phoneMode ? "max-w-[430px] mx-auto border-x border-white/10 shadow-2xl overflow-x-hidden" : ""
      }`}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <ReactiveBackground activeTab={activeTab} phoneMode={phoneMode} />
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-[105] bg-[#07090E]/90 backdrop-blur-md border-b border-white/10">
        <div
          className={`max-w-6xl mx-auto flex items-center justify-between ${
            phoneMode ? "px-3 h-14 gap-2" : "px-4 sm:px-8 h-16 gap-6"
          }`}
        >
          {/* Zone 1: Single-line Brand Wordmark + Site Emblem */}
          <button
            type="button"
            onClick={handleLogoClick}
            className={`inline-flex items-center font-bold tracking-tight text-white hover:text-red-400 transition-colors whitespace-nowrap cursor-pointer min-w-0 ${
              phoneMode ? "gap-2 text-sm" : "gap-2.5 text-lg shrink-0"
            }`}
          >
            <img
              src="/assets/aistudio/image_71736792.png"
              alt={language === "ar" ? "المتحري الصغير · Mothari" : "Little Detective · Mothari"}
              referrerPolicy="no-referrer"
              className={`rounded-lg object-cover border border-red-500/45 shadow-md shrink-0 ${
                phoneMode ? "w-8 h-8" : "w-9 h-9"
              }`}
            />
            <span className="truncate">
              {phoneMode
                ? language === "ar"
                  ? "المتحري الصغير"
                  : "Mothari"
                : language === "ar"
                ? "المتحري الصغير · Mothari"
                : "Little Detective · Mothari"}
            </span>
          </button>

          {/* Zone 2: Concise Single-line Navigation Links (hidden in Phone Mode) */}
          <nav
            className={`${
              phoneMode ? "hidden" : "hidden md:flex"
            } items-center gap-4 lg:gap-6 text-sm font-medium`}
          >
            {(
              [
                { key: "all", label: t(language, "navHome") },
                { key: "episodes", label: t(language, "navEpisodes") },
                { key: "movies", label: t(language, "navMovies") },
                { key: "specials", label: t(language, "navSpecials") },
                { key: "characters", label: t(language, "navCharacters") },
                { key: "stats", label: t(language, "navStats") },
                { key: "news", label: t(language, "navNews") },
              ] as const
            ).map((navItem) => (
              <button
                key={navItem.key}
                type="button"
                data-sfx="tab"
                onClick={() => handleSelectTab(navItem.key)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === navItem.key
                    ? "border-red-600 text-white"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {navItem.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Quick Actions + Sound FX + Phone Mode + Stats + Setup + Google Sign-In */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-sfx="none"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t(language, "soundOn") : t(language, "soundOff")}
              title={soundEnabled ? t(language, "soundOn") : t(language, "soundOff")}
              className={`p-2 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                soundEnabled
                  ? "border-transparent text-red-400 hover:text-red-300 hover:bg-white/10"
                  : "border-white/10 text-slate-500 hover:text-slate-300 hover:bg-white/10"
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
              title={phoneMode ? t(language, "desktopMode") : t(language, "phoneMode")}
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                phoneMode
                  ? "bg-red-600/20 border-red-500/50 text-red-400"
                  : "border-transparent text-slate-400 hover:text-white hover:bg-white/10"
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span className={phoneMode ? "inline text-[11px]" : "hidden lg:inline"}>
                {t(language, "phoneMode")}
              </span>
            </button>

            <button
              type="button"
              data-sfx="tab"
              onClick={() => handleSelectTab("stats")}
              aria-label={t(language, "navStats")}
              title={t(language, "statsCenterTitle")}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                activeTab === "stats"
                  ? "text-emerald-400 bg-emerald-500/15"
                  : "text-slate-400 hover:text-emerald-400 hover:bg-white/10"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowOnboarding(true)}
              aria-label={t(language, "reopenSetup")}
              title={t(language, "reopenSetup")}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("open-favorites"))}
              aria-label={t(language, "myFavorites")}
              title={t(language, "myFavorites")}
              className="relative p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-white/10 transition-colors cursor-pointer"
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
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <SearchIcon className="w-4 h-4" />
            </button>
            {memberUser ? (
              <button
                type="button"
                onClick={() => setShowMemberModal(true)}
                className={`inline-flex items-center gap-2 text-xs font-semibold text-white bg-[#0D111A] hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  phoneMode ? "px-2 py-1" : "px-3 py-1.5 gap-2.5"
                }`}
              >
                {memberUser.photoURL ? (
                  <img
                    src={memberUser.photoURL}
                    alt={memberUser.displayName || "Member"}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-red-600/20 text-red-400 flex items-center justify-center">
                    <UserIcon className="w-3.5 h-3.5" />
                  </span>
                )}
                {!phoneMode && (
                  <span className="max-w-[120px] truncate">
                    {memberUser.displayName || memberUser.email?.split("@")[0]}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={isMemberSigningIn}
                onClick={signInMemberWithGoogle}
                title={t(language, "signInGoogle")}
                className={`inline-flex items-center gap-2 text-xs font-semibold text-white bg-[#0D111A] hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                  phoneMode ? "px-2.5 py-1.5" : "px-4 py-2"
                }`}
              >
                <GoogleGlyph />
                <span className={phoneMode ? "hidden" : "inline"}>
                  {isMemberSigningIn ? t(language, "signingIn") : t(language, "signInGoogle")}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Mobile Navigation Row (Always visible on mobile viewports OR when Phone Mode is active) */}
        <nav
          className={`${
            phoneMode ? "flex" : "md:hidden flex"
          } h-10 border-t border-white/5 px-4 items-center gap-5 overflow-x-auto hide-scrollbar text-xs font-medium`}
        >
          {(
            [
              { key: "all", label: t(language, "navHome") },
              { key: "episodes", label: t(language, "navEpisodes") },
              { key: "movies", label: t(language, "navMovies") },
              { key: "specials", label: t(language, "navSpecials") },
              { key: "characters", label: t(language, "navCharacters") },
              { key: "stats", label: t(language, "navStats") },
              { key: "news", label: t(language, "navNews") },
            ] as const
          ).map((navItem) => (
            <button
              key={navItem.key}
              type="button"
              data-sfx="tab"
              onClick={() => handleSelectTab(navItem.key)}
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === navItem.key ? "text-red-500 font-semibold" : "text-slate-400"
              }`}
            >
              {navItem.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="relative z-10 flex-1">
        <ConanDashboard
          activeTab={activeTab}
          onChangeTab={handleSelectTab}
          shows={shows}
          news={news}
          role={role}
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
      </main>

      {/* Clean Quiet Footer */}
      <footer
        className={`relative z-10 border-t border-white/10 bg-[#07090E]/80 backdrop-blur-md mt-auto ${
          phoneMode ? "py-6 px-4" : "py-8 px-4 sm:px-8"
        }`}
      >
        <div
          className={`max-w-6xl mx-auto flex items-center justify-between gap-4 text-xs text-slate-500 ${
            phoneMode ? "flex-col text-center" : "flex-col sm:flex-row"
          }`}
        >
          <div
            className={`flex items-center gap-2 text-center ${
              phoneMode ? "flex-col" : "flex-col sm:flex-row sm:gap-3 sm:text-start"
            }`}
          >
            <span>
              © {new Date().getFullYear()} {t(language, "rights")}
            </span>
            {!phoneMode && (
              <span className="hidden sm:inline text-slate-700" aria-hidden="true">·</span>
            )}
            <a
              href="https://t.me/detective1196"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-slate-300 hover:text-red-400 font-medium transition-colors underline decoration-white/20 hover:decoration-red-400 underline-offset-4"
            >
              <img
                src="/assets/aistudio/image_71736792.png"
                alt="Mothari"
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded object-cover border border-white/15 shrink-0"
              />
              <span>{t(language, "developedBy")}</span>
            </a>
          </div>
          <div
            className={`flex flex-wrap items-center justify-center ${
              phoneMode ? "gap-4" : "gap-6"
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
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t(language, "moderatorRoom")}</span>
            </button>
            <button
              type="button"
              onClick={openAdminRoom}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{t(language, "adminRoom")}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Google Member Account Modal */}
      {showMemberModal && memberUser && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setShowMemberModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#0D111A] border border-white/15 p-6 rounded-xl shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowMemberModal(false)}
              className="absolute top-4 end-4 text-slate-400 hover:text-white cursor-pointer"
              aria-label={t(language, "close")}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3.5 mb-5">
              {memberUser.photoURL ? (
                <img
                  src={memberUser.photoURL}
                  alt={memberUser.displayName || "Member"}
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
                  {memberUser.displayName || t(language, "memberAccount")}
                </h2>
                <p className="text-xs text-slate-400 truncate font-mono">{memberUser.email}</p>
              </div>
            </div>

            <Suspense fallback={null}>
              <ProfileStatsChart
                shows={shows}
                watched={watched}
                favorites={favorites}
                watchLog={watchLog}
                language={language}
              />
            </Suspense>

            {/* Export Watch Statistics & Favorites */}
            <div className="mb-3">
              {!showExportFormats ? (
                <button
                  type="button"
                  onClick={() => setShowExportFormats(true)}
                  className="w-full inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-red-600/15 border border-white/10 hover:border-red-500/40 text-slate-200 hover:text-white font-semibold py-2.5 rounded-lg text-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-red-400" />
                  <span>
                    {language === "ar"
                      ? "تصدير الإحصائيات والمفضلة (JSON / CSV)"
                      : "Export Stats & Favorites (JSON / CSV)"}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 p-1.5 bg-[#07090E] border border-white/10 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      exportUserStatsFile("json", {
                        shows,
                        watched,
                        favorites,
                        watchLog,
                        userName: memberUser.displayName,
                        userEmail: memberUser.email,
                      });
                      setShowExportFormats(false);
                      toast.success(
                        language === "ar"
                          ? "تم تصدير ملف JSON بنجاح"
                          : "Exported stats & favorites as JSON"
                      );
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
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
                        userName: memberUser.displayName,
                        userEmail: memberUser.email,
                      });
                      setShowExportFormats(false);
                      toast.success(
                        language === "ar"
                          ? "تم تصدير ملف CSV بنجاح"
                          : "Exported stats & favorites as CSV"
                      );
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowExportFormats(false)}
                    aria-label={t(language, "close")}
                    className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/10 cursor-pointer"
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
                className="flex-1 inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold py-2.5 rounded-lg text-xs cursor-pointer"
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
                className="flex-1 inline-flex items-center justify-center gap-2 bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 font-semibold py-2.5 rounded-lg text-xs transition-colors cursor-pointer"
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
          className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setMemberAuthError(null)}
        >
          <div
            className="w-full max-w-sm bg-[#0D111A] border border-red-500/40 p-6 rounded-xl shadow-2xl relative"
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
              className="mt-5 w-full bg-white/10 hover:bg-white/15 text-white font-semibold py-2 rounded-lg text-xs cursor-pointer"
            >
              {t(language, "close")}
            </button>
          </div>
        </div>
      )}

      {/* Server-Verified Auth Modal (First-Run Admin Setup, Admin Login, or Rotated Moderator Code) */}
      {authModalMode && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div
            className="w-full max-w-sm bg-[#0D111A] border border-white/15 p-7 rounded-xl shadow-2xl relative"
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

      <ScrollUI language={language} />
      <Toaster theme="dark" position={language === "ar" ? "bottom-left" : "bottom-right"} dir={language === "ar" ? "rtl" : "ltr"} />

      {/* Floating Professor Agasa AI Launcher */}
      {!activeRoomMode && !showOnboarding && (
        <button
          type="button"
          data-sfx="chime"
          onClick={() => setAgasaOpen(true)}
          aria-label={t(language, "askAgasa")}
          title={t(language, "agasaTitle")}
          className={`fixed bottom-5 start-5 z-[85] inline-flex items-center gap-2.5 bg-[#0D111A]/95 hover:bg-[#141A28] border border-amber-400/50 hover:border-red-500/70 text-white rounded-xl shadow-2xl transition-transform hover:scale-[1.03] active:scale-95 cursor-pointer ${
            phoneMode ? "p-1.5 pe-3" : "py-1.5 px-2.5 pe-3.5"
          }`}
        >
          <span className="w-9 h-9 rounded-full bg-white border border-amber-400/70 overflow-hidden shrink-0">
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

      {/* First-Visit Brand Welcome, Layout Selector & Google/Guest Entry */}
      {showOnboarding && (
        <Suspense fallback={null}>
          <WelcomeOnboardingModal
            open={showOnboarding}
            language={language}
            onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
            phoneMode={phoneMode}
            onSelectPhoneMode={(enabled) => setPhoneMode(enabled)}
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
            onUploadVideoFile={uploadVideoFile}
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
          />
        </Suspense>
      )}
    </div>
  );
}
