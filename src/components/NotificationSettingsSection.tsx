import { useEffect, useState } from "react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Mail,
  MailCheck,
  Send,
  Sparkles,
  Unlink,
  X,
} from "lucide-react";
import { Language, t } from "../lib/i18n";
import {
  AlertFrequency,
  getVerifiedCloudUid,
  NotificationPreferences,
  updateUserPreferencesInCloud,
} from "../lib/firestoreVault";
import { playConanChime, playSuccessBell } from "../lib/conanSfx";
import {
  connectGmailAlerts,
  disconnectGmailAlerts,
  getGmailAccessToken,
} from "../lib/auth";
import { sendTestAlertViaGmail } from "../lib/gmail";

const NOTIF_STORAGE_KEY = "conan_notification_prefs";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULT_PREFS: NotificationPreferences = {
  emailAlertsEnabled: true,
  alertEmail: "",
  browserNotifications: false,
  notifyEpisodes: true,
  notifyMovies: true,
  notifySpecials: true,
  notifyCanonOnly: false,
  alertFrequency: "instant",
};

export function readLocalNotificationPrefs(): NotificationPreferences {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTIF_STORAGE_KEY) || "{}");
    return {
      emailAlertsEnabled:
        typeof raw.emailAlertsEnabled === "boolean"
          ? raw.emailAlertsEnabled
          : DEFAULT_PREFS.emailAlertsEnabled,
      alertEmail: typeof raw.alertEmail === "string" ? raw.alertEmail : "",
      browserNotifications: Boolean(raw.browserNotifications),
      notifyEpisodes:
        typeof raw.notifyEpisodes === "boolean" ? raw.notifyEpisodes : DEFAULT_PREFS.notifyEpisodes,
      notifyMovies:
        typeof raw.notifyMovies === "boolean" ? raw.notifyMovies : DEFAULT_PREFS.notifyMovies,
      notifySpecials:
        typeof raw.notifySpecials === "boolean" ? raw.notifySpecials : DEFAULT_PREFS.notifySpecials,
      notifyCanonOnly: Boolean(raw.notifyCanonOnly),
      alertFrequency:
        raw.alertFrequency === "daily" || raw.alertFrequency === "weekly"
          ? raw.alertFrequency
          : "instant",
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writeLocalNotificationPrefs(prefs: NotificationPreferences) {
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent("conan-notification-prefs-updated", { detail: prefs }));
  } catch {
    /* ignore storage error */
  }
}

interface NotificationSettingsSectionProps {
  language: Language;
  phoneMode?: boolean;
  memberUser?: User | null;
  embedded?: boolean;
}

export default function NotificationSettingsSection({
  language,
  phoneMode = false,
  memberUser,
  embedded = false,
}: NotificationSettingsSectionProps) {
  const [prefs, setPrefs] = useState<NotificationPreferences>(() => {
    const local = readLocalNotificationPrefs();
    if (!local.alertEmail && memberUser?.email) {
      return { ...local, alertEmail: memberUser.email };
    }
    return local;
  });
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [gmailConnectedEmail, setGmailConnectedEmail] = useState<string | null>(
    () => getGmailAccessToken().email
  );
  const [gmailHasToken, setGmailHasToken] = useState<boolean>(
    () => Boolean(getGmailAccessToken().token)
  );
  const [gmailConfirmOpen, setGmailConfirmOpen] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported"
  );

  // Pre-fill signed-in Google email if user hasn't entered one yet
  useEffect(() => {
    if (memberUser?.email && !prefs.alertEmail) {
      setPrefs((prev) => ({ ...prev, alertEmail: memberUser.email || "" }));
    }
  }, [memberUser?.email, prefs.alertEmail]);

  // Listen to cloud profile sync events (on Google sign-in)
  useEffect(() => {
    const onCloudSync = (e: Event) => {
      const detail = (e as CustomEvent<Partial<NotificationPreferences>>).detail;
      if (!detail) return;
      setPrefs((prev) => ({
        emailAlertsEnabled:
          typeof detail.emailAlertsEnabled === "boolean"
            ? detail.emailAlertsEnabled
            : prev.emailAlertsEnabled,
        alertEmail:
          typeof detail.alertEmail === "string" && detail.alertEmail
            ? detail.alertEmail
            : prev.alertEmail,
        browserNotifications:
          typeof detail.browserNotifications === "boolean"
            ? detail.browserNotifications
            : prev.browserNotifications,
        notifyEpisodes:
          typeof detail.notifyEpisodes === "boolean" ? detail.notifyEpisodes : prev.notifyEpisodes,
        notifyMovies:
          typeof detail.notifyMovies === "boolean" ? detail.notifyMovies : prev.notifyMovies,
        notifySpecials:
          typeof detail.notifySpecials === "boolean" ? detail.notifySpecials : prev.notifySpecials,
        notifyCanonOnly:
          typeof detail.notifyCanonOnly === "boolean"
            ? detail.notifyCanonOnly
            : prev.notifyCanonOnly,
        alertFrequency:
          detail.alertFrequency === "daily" ||
          detail.alertFrequency === "weekly" ||
          detail.alertFrequency === "instant"
            ? detail.alertFrequency
            : prev.alertFrequency,
      }));
    };
    window.addEventListener("conan-cloud-profile-sync", onCloudSync);
    return () => window.removeEventListener("conan-cloud-profile-sync", onCloudSync);
  }, []);

  // Load saved server subscription + SMTP capability status
  useEffect(() => {
    let active = true;
    const lookupEmail = (prefs.alertEmail || memberUser?.email || "").trim();
    const query = lookupEmail ? `?email=${encodeURIComponent(lookupEmail)}` : "";

    fetch(`/api/notifications/subscription${query}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (typeof data.smtpConfigured === "boolean") {
          setSmtpConfigured(data.smtpConfigured);
        }
        if (data.subscription) {
          const merged: NotificationPreferences = {
            emailAlertsEnabled: Boolean(data.subscription.emailAlertsEnabled),
            alertEmail: data.subscription.email || lookupEmail,
            browserNotifications: Boolean(data.subscription.browserNotifications),
            notifyEpisodes: Boolean(data.subscription.notifyEpisodes),
            notifyMovies: Boolean(data.subscription.notifyMovies),
            notifySpecials: Boolean(data.subscription.notifySpecials),
            notifyCanonOnly: Boolean(data.subscription.notifyCanonOnly),
            alertFrequency:
              data.subscription.alertFrequency === "daily" ||
              data.subscription.alertFrequency === "weekly"
                ? data.subscription.alertFrequency
                : "instant",
          };
          setPrefs(merged);
          writeLocalNotificationPrefs(merged);
        }
      })
      .catch(() => {
        /* ignore non-critical background fetch */
      });

    return () => {
      active = false;
    };
  }, [memberUser?.email]);

  const handleToggleBrowserAlerts = async () => {
    const nextVal = !prefs.browserNotifications;
    if (nextVal && typeof window !== "undefined" && "Notification" in window) {
      if (window.Notification.permission === "default") {
        try {
          const result = await window.Notification.requestPermission();
          setBrowserPerm(result);
          if (result === "denied") {
            toast.error(t(language, "browserPermissionDenied"));
            return;
          }
        } catch {
          /* fallback to in-app notifications */
        }
      } else {
        setBrowserPerm(window.Notification.permission);
      }
    }

    const updated = { ...prefs, browserNotifications: nextVal };
    setPrefs(updated);
    writeLocalNotificationPrefs(updated);

    const uid = getVerifiedCloudUid();
    if (uid) {
      void updateUserPreferencesInCloud(uid, { browserNotifications: nextVal }).catch(() => {});
    }
    playConanChime();
  };

  const handleTestBrowserAlert = async () => {
    if (typeof window !== "undefined" && "Notification" in window) {
      let perm = window.Notification.permission;
      if (perm === "default") {
        try {
          perm = await window.Notification.requestPermission();
          setBrowserPerm(perm);
        } catch {
          /* ignore */
        }
      }
      if (perm === "granted") {
        try {
          new window.Notification(
            language === "ar"
              ? "المتحري الصغير · حلقة جديدة!"
              : "Detective Conan · New Release!",
            {
              body:
                language === "ar"
                  ? "تنبيهات الحلقات والأفلام الجديدة تعمل بنجاح على جهازك."
                  : "New episode & movie alerts are active on your device.",
              icon: "/assets/aistudio/image_71736792.png",
            }
          );
        } catch {
          /* ignore notification constructor limits in iframes */
        }
      }
    }
    playSuccessBell();
    toast.success(
      language === "ar"
        ? "تنبيه تجريبي: الحلقات الجديدة ستظهر لك فور نشرها!"
        : "Test alert: New releases will appear as soon as they publish!"
    );
  };

  const persistPreferencesEverywhere = async (nextPrefs: NotificationPreferences) => {
    writeLocalNotificationPrefs(nextPrefs);

    if (nextPrefs.alertEmail && EMAIL_REGEX.test(nextPrefs.alertEmail)) {
      const res = await fetch("/api/notifications/subscription", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: nextPrefs.alertEmail,
          uid: memberUser?.uid || "",
          displayName: memberUser?.displayName || "",
          emailAlertsEnabled: nextPrefs.emailAlertsEnabled,
          browserNotifications: nextPrefs.browserNotifications,
          notifyEpisodes: nextPrefs.notifyEpisodes,
          notifyMovies: nextPrefs.notifyMovies,
          notifySpecials: nextPrefs.notifySpecials,
          notifyCanonOnly: nextPrefs.notifyCanonOnly,
          alertFrequency: nextPrefs.alertFrequency,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save alert subscription");
      }
      if (typeof data.smtpConfigured === "boolean") {
        setSmtpConfigured(data.smtpConfigured);
      }
    }

    const uid = getVerifiedCloudUid();
    if (uid) {
      await updateUserPreferencesInCloud(uid, {
        emailAlertsEnabled: nextPrefs.emailAlertsEnabled,
        alertEmail: nextPrefs.alertEmail,
        browserNotifications: nextPrefs.browserNotifications,
        notifyEpisodes: nextPrefs.notifyEpisodes,
        notifyMovies: nextPrefs.notifyMovies,
        notifySpecials: nextPrefs.notifySpecials,
        notifyCanonOnly: nextPrefs.notifyCanonOnly,
        alertFrequency: nextPrefs.alertFrequency,
      });
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = prefs.alertEmail.trim().toLowerCase();
    if (prefs.emailAlertsEnabled && (!cleanEmail || !EMAIL_REGEX.test(cleanEmail))) {
      toast.error(t(language, "alertsInvalidEmail"));
      return;
    }

    const nextPrefs: NotificationPreferences = {
      ...prefs,
      alertEmail: cleanEmail,
    };

    setSaving(true);
    setSavedBanner(false);
    try {
      await persistPreferencesEverywhere(nextPrefs);
      setPrefs(nextPrefs);
      setSavedBanner(true);
      playSuccessBell();
      toast.success(t(language, "alertsSavedToast"));
    } catch (err: any) {
      toast.error(err?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGmail = async () => {
    setConnectingGmail(true);
    try {
      const result = await connectGmailAlerts();
      const connectedEmail = (result.email || prefs.alertEmail).trim().toLowerCase();
      setGmailHasToken(Boolean(result.accessToken));
      setGmailConnectedEmail(connectedEmail);

      const nextPrefs: NotificationPreferences = {
        ...prefs,
        emailAlertsEnabled: true,
        alertEmail: connectedEmail || prefs.alertEmail,
      };
      setPrefs(nextPrefs);
      await persistPreferencesEverywhere(nextPrefs);
      setSavedBanner(true);
      playSuccessBell();
      toast.success(t(language, "gmailConnectedToast"));
    } catch (err: any) {
      toast.error(
        err?.message ||
          (language === "ar"
            ? "تعذر إتمام الربط مع Gmail. يرجى المحاولة مجدداً."
            : "Failed to connect Gmail account.")
      );
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleDisconnectGmail = () => {
    disconnectGmailAlerts();
    setGmailHasToken(false);
    setGmailConnectedEmail(null);
    playConanChime();
  };

  const handleExecuteConfirmedGmailTest = async () => {
    const { token, email } = getGmailAccessToken();
    const targetEmail = (prefs.alertEmail || email || "").trim().toLowerCase();
    if (!token) {
      setGmailConfirmOpen(false);
      setGmailHasToken(false);
      toast.error(
        language === "ar"
          ? "انتهت صلاحية جلسة Gmail المؤقتة. يرجى إعادة ربط حساب Gmail."
          : "Gmail session expired. Please reconnect Gmail."
      );
      return;
    }

    setSendingTest(true);
    try {
      await persistPreferencesEverywhere({
        ...prefs,
        emailAlertsEnabled: true,
        alertEmail: targetEmail,
      });
      await sendTestAlertViaGmail({
        gmailToken: token,
        email: targetEmail,
        language,
      });
      setGmailConfirmOpen(false);
      playSuccessBell();
      toast.success(t(language, "testEmailSentToast"));
    } catch (err: any) {
      toast.error(err?.message || "Failed to send test email via Gmail");
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendTestEmail = async () => {
    const cleanEmail = prefs.alertEmail.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      toast.error(t(language, "alertsInvalidEmail"));
      return;
    }

    // Prefer confirmed Gmail API delivery when connected and server SMTP is standby
    const { token } = getGmailAccessToken();
    if (token && !smtpConfigured) {
      setGmailConfirmOpen(true);
      return;
    }

    setSendingTest(true);
    try {
      await handleSaveSettings();
      const res = await fetch("/api/notifications/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, language }),
      });
      const data = await res.json();
      if (typeof data.smtpConfigured === "boolean") {
        setSmtpConfigured(data.smtpConfigured);
      }
      if (data.sent) {
        toast.success(t(language, "testEmailSentToast"));
      } else if (data.status === "smtp_not_configured") {
        toast.info(
          language === "ar"
            ? "تم حفظ اشتراكك! اربط حساب Gmail أعلاه لتجربة الإرسال المباشر الآن."
            : t(language, "testEmailPendingSmtp")
        );
      } else {
        toast.error(data.error || "Failed to send test email");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to send test email");
    } finally {
      setSendingTest(false);
    }
  };

  const frequencyOptions: Array<{ value: AlertFrequency; label: string }> = [
    { value: "instant", label: t(language, "freqInstant") },
    { value: "daily", label: t(language, "freqDaily") },
    { value: "weekly", label: t(language, "freqWeekly") },
  ];

  const categoryToggles: Array<{
    key: "notifyEpisodes" | "notifyMovies" | "notifySpecials" | "notifyCanonOnly";
    label: string;
  }> = [
    { key: "notifyEpisodes", label: t(language, "catNewEpisodes") },
    { key: "notifyMovies", label: t(language, "catNewMovies") },
    { key: "notifySpecials", label: t(language, "catNewSpecials") },
    { key: "notifyCanonOnly", label: t(language, "catCanonOnly") },
  ];

  const WrapperTag = embedded ? "div" : "section";

  return (
    <WrapperTag
      id={embedded ? undefined : "notification-settings"}
      className={
        embedded
          ? "space-y-4"
          : `glass-surface border border-white/15 rounded-2xl overflow-hidden scroll-mt-24 ${
              phoneMode ? "p-4" : "p-5 sm:p-7"
            }`
      }
    >
      {/* Header */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-white/10">
          <div>
            <p className="text-xs font-mono text-red-400 mb-1 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              <span>{t(language, "alertsSectionKicker")}</span>
            </p>
            <h2 className={`${phoneMode ? "text-lg" : "text-xl sm:text-2xl"} font-bold text-white`}>
              {t(language, "alertsSectionTitle")}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
              {t(language, "alertsSectionSubtitle")}
            </p>
          </div>

          {savedBanner && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t(language, "alertsSavedToast")}</span>
            </span>
          )}
        </div>
      )}

      {embedded && savedBanner && (
        <div className="flex items-center justify-end">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t(language, "alertsSavedToast")}</span>
          </span>
        </div>
      )}

      <form onSubmit={handleSaveSettings} className={`${embedded ? "space-y-4" : "mt-5 space-y-5"}`}>
        {/* Two Primary Channels Grid */}
        <div className={`grid gap-4 ${phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"}`}>
          {/* Channel 1: Browser Notifications */}
          <div className="rounded-xl bg-[#07090E]/80 border border-white/10 p-4 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/35 text-red-400 flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">
                    {t(language, "browserAlertsTitle")}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {t(language, "browserAlertsDesc")}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={prefs.browserNotifications}
                aria-label={t(language, "browserAlertsTitle")}
                onClick={handleToggleBrowserAlerts}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  prefs.browserNotifications
                    ? "bg-red-600 border-red-400"
                    : "bg-white/10 border-white/15"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    prefs.browserNotifications
                      ? "translate-x-6 rtl:-translate-x-6"
                      : "translate-x-1 rtl:-translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/5">
              <span className="text-[11px] text-slate-400">
                {browserPerm === "granted"
                  ? t(language, "browserPermissionGranted")
                  : browserPerm === "denied"
                  ? t(language, "browserPermissionDenied")
                  : browserPerm === "unsupported"
                  ? t(language, "browserUnsupported")
                  : t(language, "browserPermissionDefault")}
              </span>

              <button
                type="button"
                onClick={handleTestBrowserAlert}
                className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-slate-100 hover:text-white cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-red-400" />
                <span>{t(language, "testBrowserAlertBtn")}</span>
              </button>
            </div>
          </div>

          {/* Channel 2: Email Alerts */}
          <div className="rounded-xl bg-[#07090E]/80 border border-white/10 p-4 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">
                    {t(language, "emailAlertsTitle")}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {t(language, "emailAlertsDesc")}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={prefs.emailAlertsEnabled}
                aria-label={t(language, "emailAlertsTitle")}
                onClick={() =>
                  setPrefs((prev) => ({
                    ...prev,
                    emailAlertsEnabled: !prev.emailAlertsEnabled,
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  prefs.emailAlertsEnabled
                    ? "bg-red-600 border-red-400"
                    : "bg-white/10 border-white/15"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    prefs.emailAlertsEnabled
                      ? "translate-x-6 rtl:-translate-x-6"
                      : "translate-x-1 rtl:-translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1.5">
                  {t(language, "alertEmailLabel")}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={prefs.alertEmail}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, alertEmail: e.target.value }))
                  }
                  placeholder={t(language, "alertEmailPlaceholder")}
                  className={`w-full bg-[#0D111A] border border-white/15 focus:border-red-500/75 rounded-xl px-3.5 text-white placeholder:text-slate-500 outline-none font-mono ${
                    phoneMode ? "py-3 text-base" : "py-2.5 text-sm"
                  }`}
                />
              </div>

              {/* Official Google Sign-In / Gmail Connection Box */}
              <div className="rounded-xl bg-[#0D111A]/90 border border-white/10 p-3 space-y-2.5">
                {gmailHasToken && gmailConnectedEmail ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t(language, "gmailConnectedBadge")}</span>
                      </span>
                      <p className="text-xs font-mono text-slate-200 truncate mt-0.5" dir="ltr">
                        {gmailConnectedEmail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDisconnectGmail}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/5 hover:bg-red-600/20 border border-white/10 text-[11px] font-medium text-slate-300 hover:text-red-300 cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" />
                      <span>{t(language, "gmailDisconnectBtn")}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {t(language, "gmailConnectHint")}
                    </p>
                    <button
                      type="button"
                      disabled={connectingGmail}
                      onClick={handleConnectGmail}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#1F1F1F] font-semibold text-xs border border-slate-300 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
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
                        {connectingGmail
                          ? t(language, "connectingGmail")
                          : t(language, "connectGmailBtn")}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {gmailHasToken ? (
                <p className="text-[11px] text-emerald-400/90 leading-relaxed">
                  {t(language, "gmailReadyNote")}
                </p>
              ) : (
                smtpConfigured !== null && (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {smtpConfigured
                      ? t(language, "smtpReadyNote")
                      : t(language, "smtpStandbyNote")}
                  </p>
                )
              )}
            </div>
          </div>
        </div>

        {/* Category Filters & Frequency */}
        <div
          className={`grid gap-4 ${phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-12"}`}
        >
          {/* Alert Categories */}
          <div
            className={`${
              phoneMode ? "" : "lg:col-span-7"
            } rounded-xl bg-[#07090E]/70 border border-white/10 p-4`}
          >
            <span className="block text-xs font-semibold text-slate-200 mb-3">
              {t(language, "alertCategoriesLabel")}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {categoryToggles.map((cat) => {
                const enabled = prefs[cat.key];
                return (
                  <button
                    key={cat.key}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() =>
                      setPrefs((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))
                    }
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      enabled
                        ? "bg-red-600/15 border-red-500/50 text-white"
                        : "bg-white/5 border-white/10 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <span className="truncate">{cat.label}</span>
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                        enabled ? "bg-red-600 text-white" : "bg-white/10 text-transparent"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Delivery Frequency */}
          <div
            className={`${
              phoneMode ? "" : "lg:col-span-5"
            } rounded-xl bg-[#07090E]/70 border border-white/10 p-4`}
          >
            <span className="block text-xs font-semibold text-slate-200 mb-3">
              {t(language, "alertFrequencyLabel")}
            </span>
            <div className="flex flex-col gap-2">
              {frequencyOptions.map((opt) => {
                const selected = prefs.alertFrequency === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setPrefs((prev) => ({ ...prev, alertFrequency: opt.value }))
                    }
                    className={`flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? "bg-red-600/20 border-red-500/60 text-white"
                        : "bg-white/5 border-white/10 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 text-red-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Save & Test Email CTA Row */}
        <div
          className={`flex gap-3 pt-1 ${
            phoneMode ? "flex-col items-stretch" : "flex-col sm:flex-row sm:items-center sm:justify-end"
          }`}
        >
          {gmailHasToken && (
            <button
              type="button"
              disabled={sendingTest || saving}
              onClick={() => setGmailConfirmOpen(true)}
              className="glass-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-emerald-300 hover:text-white border-emerald-500/40 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingTest ? t(language, "sendingTestEmail") : t(language, "gmailTestBtn")}
              </span>
            </button>
          )}

          {(!gmailHasToken || smtpConfigured) && (
            <button
              type="button"
              disabled={sendingTest || saving}
              onClick={handleSendTestEmail}
              className="glass-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-slate-100 hover:text-white cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {sendingTest ? t(language, "sendingTestEmail") : t(language, "sendTestEmail")}
              </span>
            </button>
          )}

          <button
            type="submit"
            disabled={saving}
            data-sfx="success"
            className="glass-btn-active inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            <MailCheck className="w-4 h-4" />
            <span>
              {saving ? t(language, "savingAlertSettings") : t(language, "saveAlertSettings")}
            </span>
          </button>
        </div>
      </form>

      {/* Explicit Confirmation Dialog Before Sending Any Email via Gmail */}
      {gmailConfirmOpen && (
        <div
          className={`fixed inset-0 z-[125] flex justify-center bg-black/80 backdrop-blur-sm modal-fade ${
            phoneMode ? "items-end p-0" : "items-end sm:items-center p-0 sm:p-4"
          }`}
          onClick={() => !sendingTest && setGmailConfirmOpen(false)}
        >
          <div
            className={`w-full glass-surface border border-white/15 shadow-2xl relative ${
              phoneMode
                ? "md:max-w-[440px] rounded-t-3xl border-b-0 p-5 pb-7 pb-safe mobile-sheet-up"
                : "sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-7 sm:pb-6 pb-safe modal-pop"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {phoneMode && (
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3.5" aria-hidden="true" />
            )}
            <button
              type="button"
              disabled={sendingTest}
              onClick={() => setGmailConfirmOpen(false)}
              aria-label={t(language, "close")}
              className="absolute top-4 end-4 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                <MailCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">{t(language, "gmailConfirmTitle")}</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {t(language, "gmailConfirmDesc")}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#07090E]/90 border border-white/10 p-3.5 space-y-2 text-xs mb-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t(language, "gmailConfirmSenderLabel")}:</span>
                <span className="font-mono text-white truncate" dir="ltr">
                  {gmailConnectedEmail}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t(language, "gmailConfirmRecipientLabel")}:</span>
                <span className="font-mono text-emerald-300 truncate" dir="ltr">
                  {(prefs.alertEmail || gmailConnectedEmail || "").trim()}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={sendingTest}
                onClick={() => setGmailConfirmOpen(false)}
                className="flex-1 min-h-[44px] glass-btn rounded-xl text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                {t(language, "gmailConfirmCancel")}
              </button>
              <button
                type="button"
                disabled={sendingTest}
                onClick={handleExecuteConfirmedGmailTest}
                className="flex-1 min-h-[44px] glass-btn-active rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendingTest
                    ? t(language, "sendingTestEmail")
                    : t(language, "gmailConfirmProceed")}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </WrapperTag>
  );
}
