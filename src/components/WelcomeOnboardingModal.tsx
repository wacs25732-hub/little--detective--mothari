import { useEffect, useRef } from "react";
import { User } from "firebase/auth";
import { Language, t } from "../lib/i18n";
import { LayoutPreference } from "../AppContext";
import { playConanChime, playDeductionChord } from "../lib/conanSfx";
import { useMemberIdentity } from "../lib/useMemberIdentity";
import {
  AlertCircle,
  Check,
  Globe,
  Monitor,
  Smartphone,
  Sparkles,
  UserCheck,
  User as UserIcon,
} from "lucide-react";

interface WelcomeOnboardingModalProps {
  open: boolean;
  language: Language;
  onToggleLanguage: () => void;
  layoutPreference: LayoutPreference;
  detectedMobile: boolean;
  onSelectLayoutPreference: (pref: LayoutPreference) => void;
  memberUser: User | null;
  isMemberSigningIn: boolean;
  memberAuthError: string | null;
  onClearAuthError: () => void;
  onSignInGoogle: () => Promise<boolean | void>;
  onComplete: (accountType: "google" | "guest") => void;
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

export default function WelcomeOnboardingModal({
  open,
  language,
  onToggleLanguage,
  layoutPreference,
  detectedMobile,
  onSelectLayoutPreference,
  memberUser,
  isMemberSigningIn,
  memberAuthError,
  onClearAuthError,
  onSignInGoogle,
  onComplete,
}: WelcomeOnboardingModalProps) {
  const awaitingGoogleRef = useRef(false);
  const memberIdentity = useMemberIdentity(memberUser);

  // Automatically complete onboarding once Google popup sign-in finishes
  useEffect(() => {
    if (!open || !awaitingGoogleRef.current) return;
    if (memberUser) {
      awaitingGoogleRef.current = false;
      playDeductionChord();
      onComplete("google");
    }
  }, [open, memberUser, onComplete]);

  if (!open) return null;

  const handleChooseLayout = (pref: LayoutPreference) => {
    playConanChime();
    onSelectLayoutPreference(pref);
  };

  const handleGoogleAction = async () => {
    if (isMemberSigningIn) return;
    onClearAuthError();
    if (memberUser) {
      playDeductionChord();
      onComplete("google");
      return;
    }
    awaitingGoogleRef.current = true;
    const ok = await onSignInGoogle();
    if (ok === false) {
      awaitingGoogleRef.current = false;
    }
  };

  const handleGuestAction = () => {
    awaitingGoogleRef.current = false;
    onClearAuthError();
    playConanChime();
    onComplete("guest");
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-[#06080D]/95 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-y-auto"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <div className="relative w-full max-w-3xl max-h-[94dvh] sm:max-h-[92vh] overflow-y-auto bg-[#0B0F18] border border-white/15 rounded-t-3xl sm:rounded-2xl border-b-0 sm:border-b pb-safe shadow-2xl sm:my-auto mobile-sheet-up">
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
        </div>
        {/* Top Ambient Banner with Site Image, Emblem & Name */}
        <div className="relative px-4 sm:px-8 pt-4 sm:pt-6 pb-5 sm:pb-6 border-b border-white/10 bg-[radial-gradient(ellipse_at_top_right,rgba(220,38,38,0.22),transparent_60%),radial-gradient(ellipse_at_bottom_left,rgba(15,23,42,0.9),#080B12)] overflow-hidden">
          <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5 relative z-10">
            <span className="text-[11px] font-mono text-red-400 tracking-wide">
              {language === "ar" ? "أرشيف المحقق كونان · 1996" : "DETECTIVE CONAN VAULT · 1996"}
            </span>

            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-semibold text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-red-400" />
              <span>{t(language, "languageToggle")}</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3.5 sm:gap-5 relative z-10">
            {/* Site Emblem + Conan Showcase Visual */}
            <div className="relative flex items-center gap-2.5 sm:gap-3 shrink-0">
              <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-red-500/50 bg-[#07090E] shadow-xl">
                <img
                  src="/assets/aistudio/image_71736792.png"
                  alt={t(language, "welcomeTitle")}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-white/15 bg-gradient-to-b from-[#131928] to-[#07090E] shadow-xl">
                <img
                  src="/assets/aistudio/image_d765ba86.png"
                  alt="Conan Edogawa"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-1"
                />
              </div>
            </div>

            <div className="text-center sm:text-start min-w-0 flex-1">
              <h1 className="text-xl sm:text-3xl font-bold text-white tracking-tight">
                {t(language, "welcomeTitle")}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 sm:mt-1.5 leading-relaxed max-w-xl">
                {t(language, "welcomeSubtitle")}
              </p>
            </div>
          </div>
        </div>

        {/* Configuration Steps */}
        <div className="p-4 sm:p-7 space-y-5 sm:space-y-6">
          {/* Step 1: Layout Choice (Auto / Phone / Desktop) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-red-400 shrink-0" />
                <span>{t(language, "chooseLayoutStep")}</span>
              </h2>
              <span className="text-[11px] font-mono text-emerald-400">
                {detectedMobile
                  ? t(language, "autoDetectedPhone")
                  : t(language, "autoDetectedDesktop")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {/* Auto by Device */}
              <button
                type="button"
                data-sfx="none"
                onClick={() => handleChooseLayout("auto")}
                aria-pressed={layoutPreference === "auto"}
                className={`text-start p-3.5 sm:p-4 min-h-[56px] rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                  layoutPreference === "auto"
                    ? "bg-red-600/15 border-red-500 shadow-lg shadow-red-950/30"
                    : "bg-[#07090E] border-white/10 hover:border-white/25"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    layoutPreference === "auto"
                      ? "bg-red-600 text-white border-red-400"
                      : "bg-white/5 text-slate-300 border-white/10"
                  }`}
                >
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {t(language, "autoLayoutTitle")}
                    </span>
                    {layoutPreference === "auto" && (
                      <span className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {t(language, "autoLayoutDesc")}
                  </p>
                </div>
              </button>

              {/* Phone Mode (Mobile-First Primary) */}
              <button
                type="button"
                data-sfx="none"
                onClick={() => handleChooseLayout("phone")}
                aria-pressed={layoutPreference === "phone"}
                className={`text-start p-3.5 sm:p-4 min-h-[56px] rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                  layoutPreference === "phone"
                    ? "bg-red-600/15 border-red-500 shadow-lg shadow-red-950/30"
                    : "bg-[#07090E] border-white/10 hover:border-white/25"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    layoutPreference === "phone"
                      ? "bg-red-600 text-white border-red-400"
                      : "bg-white/5 text-slate-300 border-white/10"
                  }`}
                >
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {t(language, "phoneLayoutTitle")}
                    </span>
                    {layoutPreference === "phone" && (
                      <span className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {t(language, "phoneLayoutDesc")}
                  </p>
                </div>
              </button>

              {/* Desktop Mode */}
              <button
                type="button"
                data-sfx="none"
                onClick={() => handleChooseLayout("desktop")}
                aria-pressed={layoutPreference === "desktop"}
                className={`text-start p-3.5 sm:p-4 min-h-[56px] rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                  layoutPreference === "desktop"
                    ? "bg-red-600/15 border-red-500 shadow-lg shadow-red-950/30"
                    : "bg-[#07090E] border-white/10 hover:border-white/25"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    layoutPreference === "desktop"
                      ? "bg-red-600 text-white border-red-400"
                      : "bg-white/5 text-slate-300 border-white/10"
                  }`}
                >
                  <Monitor className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {t(language, "desktopLayoutTitle")}
                    </span>
                    {layoutPreference === "desktop" && (
                      <span className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {t(language, "desktopLayoutDesc")}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: Account Entry (Google Sign-In or Guest) */}
          <div className="space-y-3 pt-2 border-t border-white/10">
            <h2 className="text-xs sm:text-sm font-bold text-white">
              {t(language, "chooseAccountStep")}
            </h2>

            {memberAuthError && (
              <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 flex items-start gap-2.5 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{memberAuthError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Google Sign-In Button */}
              <button
                type="button"
                data-sfx="none"
                disabled={isMemberSigningIn}
                onClick={handleGoogleAction}
                className="text-start p-4 rounded-xl bg-red-600 hover:bg-red-500 text-white border border-red-400/50 transition-colors cursor-pointer disabled:opacity-60 flex items-start gap-3.5 shadow-lg shadow-red-950/30"
              >
                <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 overflow-hidden">
                  {memberIdentity.photoURL ? (
                    <img
                      src={memberIdentity.photoURL}
                      alt={memberIdentity.displayName || "Google User"}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <GoogleGlyph />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-bold block truncate">
                    {isMemberSigningIn
                      ? t(language, "signingIn")
                      : memberUser
                      ? `${t(language, "continueAsMember")} (${
                          memberIdentity.displayName || memberUser.email?.split("@")[0]
                        })`
                      : t(language, "continueWithGoogle")}
                  </span>
                  <span className="text-[11px] text-red-100/90 block mt-1 leading-relaxed">
                    {t(language, "googleAccountDesc")}
                  </span>
                </div>
              </button>

              {/* Guest Entry Button */}
              <button
                type="button"
                data-sfx="none"
                onClick={handleGuestAction}
                className="text-start p-4 rounded-xl bg-[#07090E] hover:bg-white/[0.06] text-white border border-white/15 hover:border-white/30 transition-colors cursor-pointer flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 text-slate-200 flex items-center justify-center shrink-0">
                  {memberUser ? <UserCheck className="w-5 h-5" /> : <UserIcon className="w-5 h-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-bold block">
                    {t(language, "continueAsGuest")}
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-1 leading-relaxed">
                    {t(language, "guestAccountDesc")}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
