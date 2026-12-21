import { ChangeEvent, useEffect, useRef, useState } from "react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Link2,
  RotateCcw,
  Sparkles,
  Upload,
  User as UserIcon,
  UserPen,
} from "lucide-react";
import { Language } from "../lib/i18n";
import {
  BUILTIN_AVATARS,
  compressAvatarFile,
  getEffectiveMemberIdentity,
  isValidAvatarUrl,
  MEMBER_DISPLAY_NAME_MAX,
  MEMBER_PHOTO_URL_MAX,
  resetMemberProfileToGoogle,
  saveMemberProfileCustomization,
} from "../lib/memberProfile";

interface MemberProfileEditorProps {
  memberUser: User;
  language: Language;
  onSaved?: () => void;
}

type AvatarMode = "upload" | "builtin" | "url";

export default function MemberProfileEditor({
  memberUser,
  language,
  onSaved,
}: MemberProfileEditorProps) {
  const isAr = language === "ar";
  const current = getEffectiveMemberIdentity(memberUser);

  const [expanded, setExpanded] = useState(false);
  const [nameInput, setNameInput] = useState(current.displayName);
  const [avatarMode, setAvatarMode] = useState<AvatarMode>("builtin");
  const [selectedUrl, setSelectedUrl] = useState(current.photoURL);
  const [urlDraft, setUrlDraft] = useState(
    current.photoURL && !current.photoURL.startsWith("/api/account/avatar/")
      ? current.photoURL
      : ""
  );
  const [pendingDataUrl, setPendingDataUrl] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (expanded) {
      const latest = getEffectiveMemberIdentity(memberUser);
      setNameInput(latest.displayName);
      setSelectedUrl(latest.photoURL);
      setPendingDataUrl(null);
      setPreviewFailed(false);
      setUrlDraft(
        latest.photoURL && !latest.photoURL.startsWith("/api/account/avatar/")
          ? latest.photoURL
          : ""
      );
    }
  }, [expanded, memberUser]);

  const effectivePreview = pendingDataUrl || selectedUrl;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsCompressing(true);
    try {
      const dataUrl = await compressAvatarFile(file);
      setPendingDataUrl(dataUrl);
      setPreviewFailed(false);
      toast.success(
        isAr ? "تم تجهيز الصورة للمعاينة — اضغط حفظ لتطبيقها." : "Image ready — click Save to apply."
      );
    } catch {
      toast.error(
        isAr
          ? "تعذّر قراءة الصورة. اختر صورة PNG أو JPG أو WebP."
          : "Could not read image. Pick PNG, JPG, or WebP."
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSave = async () => {
    const trimmedName = nameInput.trim();
    if (trimmedName.length < 2) {
      toast.error(
        isAr ? "يرجى إدخال اسم من حرفين على الأقل." : "Please enter at least 2 characters."
      );
      return;
    }

    if (!pendingDataUrl && avatarMode === "url" && urlDraft.trim()) {
      if (!isValidAvatarUrl(urlDraft.trim())) {
        toast.error(
          isAr
            ? "رابط الصورة غير صالح. استخدم رابط https:// أو اختر صورة من الجهاز."
            : "Invalid image URL. Use https:// or upload a file."
        );
        return;
      }
    }

    const nextPhotoUrl =
      avatarMode === "url" && urlDraft.trim() ? urlDraft.trim() : selectedUrl;

    setIsSaving(true);
    try {
      const saved = await saveMemberProfileCustomization(memberUser, {
        displayName: trimmedName,
        photoURL: nextPhotoUrl,
        uploadedAvatarDataUrl: pendingDataUrl,
      });
      setPendingDataUrl(null);
      setSelectedUrl(saved.photoURL);
      setExpanded(false);
      onSaved?.();
      toast.success(
        isAr ? "تم تحديث اسمك وصورتك داخل الموقع بنجاح!" : "Your profile has been updated!"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(
        msg && /large|format|signature|url/i.test(msg)
          ? msg
          : isAr
          ? "تعذّر حفظ التخصيص حالياً. حاول مجدداً."
          : "Could not save profile right now."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    setIsResetting(true);
    try {
      const restored = await resetMemberProfileToGoogle(memberUser);
      setNameInput(restored.displayName);
      setSelectedUrl(restored.photoURL);
      setPendingDataUrl(null);
      setUrlDraft(restored.photoURL);
      setPreviewFailed(false);
      onSaved?.();
      toast.success(
        isAr ? "تمت استعادة اسم وصورة حساب Google." : "Restored Google name and photo."
      );
    } catch {
      toast.error(
        isAr ? "تعذّرت استعادة بيانات Google الآن." : "Could not restore Google profile."
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-white/10 bg-[#07090E]/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-start hover:bg-white/[0.04] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-red-600/15 border border-red-500/30 text-red-300 flex items-center justify-center shrink-0">
            <UserPen className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <span className="text-xs font-bold text-white block truncate">
              {isAr ? "تخصيص حسابك (الاسم والصورة)" : "Customize Profile (Name & Photo)"}
            </span>
            <span className="text-[11px] text-slate-400 block truncate">
              {isAr
                ? "غيّر اسمك وصورتك داخل التعليقات والمناقشات والموقع"
                : "Change how you appear across comments & discussions"}
            </span>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-white/[0.08] space-y-4">
          {/* Live Preview + Display Name */}
          <div className="flex items-center gap-3.5">
            <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-red-500/50 bg-[#0D111A] shrink-0 flex items-center justify-center">
              {effectivePreview && !previewFailed ? (
                <img
                  src={effectivePreview}
                  alt={nameInput || "Preview"}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-7 h-7 text-red-400" />
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 block">
                {isAr ? "الاسم داخل الموقع" : "In-site display name"}
              </label>
              <input
                type="text"
                dir="auto"
                value={nameInput}
                maxLength={MEMBER_DISPLAY_NAME_MAX}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={isAr ? "اكتب اسمك المستعار أو الحقيقي" : "Enter display name"}
                className="w-full bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-xl px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none"
              />
              <span className="text-[10px] font-mono text-slate-500 block text-end">
                {nameInput.length}/{MEMBER_DISPLAY_NAME_MAX}
              </span>
            </div>
          </div>

          {/* Avatar Mode Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 bg-[#0D111A] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setAvatarMode("builtin")}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  avatarMode === "builtin"
                    ? "bg-red-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAr ? "شخصيات كونان" : "Characters"}</span>
              </button>
              <button
                type="button"
                onClick={() => setAvatarMode("upload")}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  avatarMode === "upload"
                    ? "bg-red-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isAr ? "رفع صورة" : "Upload"}</span>
              </button>
              <button
                type="button"
                onClick={() => setAvatarMode("url")}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  avatarMode === "url"
                    ? "bg-red-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{isAr ? "رابط صورة" : "Image URL"}</span>
              </button>
            </div>

            {avatarMode === "builtin" && (
              <div className="grid grid-cols-5 gap-2">
                {BUILTIN_AVATARS.map((av) => {
                  const isActive = !pendingDataUrl && selectedUrl === av.url;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setPendingDataUrl(null);
                        setSelectedUrl(av.url);
                        setPreviewFailed(false);
                      }}
                      title={isAr ? av.labelAr : av.labelEn}
                      className={`group relative flex flex-col items-center gap-1 p-1 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? "border-red-500 bg-red-600/15"
                          : "border-white/10 bg-[#0D111A] hover:border-white/30"
                      }`}
                    >
                      <div className="relative w-11 h-11 rounded-full overflow-hidden border border-white/10 bg-black/40">
                        <img
                          src={av.url}
                          alt={isAr ? av.labelAr : av.labelEn}
                          className="w-full h-full object-cover"
                        />
                        {isActive && (
                          <span className="absolute inset-0 bg-red-600/40 flex items-center justify-center">
                            <Check className="w-4 h-4 text-white" />
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-300 truncate max-w-full">
                        {isAr ? av.labelAr : av.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {avatarMode === "upload" && (
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isCompressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3.5 px-4 rounded-xl border border-dashed border-white/20 hover:border-red-500/60 bg-[#0D111A] hover:bg-red-600/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ImageIcon className="w-4 h-4 text-red-400" />
                  <span>
                    {isCompressing
                      ? isAr
                        ? "جاري تجهيز وضغط الصورة..."
                        : "Optimizing image..."
                      : isAr
                      ? "اختر صورة من جهازك (PNG / JPG / WebP)"
                      : "Choose image from device (PNG / JPG / WebP)"}
                  </span>
                </button>
                <p className="text-[10px] text-slate-500 text-center">
                  {isAr
                    ? "يتم قصّ الصورة تلقائياً بشكل دائري وضغطها لحجم خفيف داخل الخادم."
                    : "Images are auto-cropped square and compressed cleanly."}
                </p>
              </div>
            )}

            {avatarMode === "url" && (
              <div className="space-y-1.5">
                <input
                  type="url"
                  dir="ltr"
                  value={urlDraft}
                  maxLength={MEMBER_PHOTO_URL_MAX}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUrlDraft(val);
                    setPendingDataUrl(null);
                    setPreviewFailed(false);
                    if (isValidAvatarUrl(val.trim())) {
                      setSelectedUrl(val.trim());
                    }
                  }}
                  placeholder="https://example.com/avatar.jpg"
                  className="w-full bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 font-mono outline-none"
                />
                <p className="text-[10px] text-slate-500">
                  {isAr
                    ? "ألصق رابط صورة مباشر يبدأ بـ https://"
                    : "Paste a direct image link starting with https://"}
                </p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={isSaving || isCompressing}
              onClick={() => void handleSave()}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {isSaving
                  ? isAr
                    ? "جاري الحفظ..."
                    : "Saving..."
                  : isAr
                  ? "حفظ التخصيص"
                  : "Save Changes"}
              </span>
            </button>

            <button
              type="button"
              disabled={isResetting || isSaving}
              onClick={() => void handleReset()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              title={isAr ? "استعادة بيانات Google" : "Restore Google defaults"}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? "استعادة Google" : "Reset"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
