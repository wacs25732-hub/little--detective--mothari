import { useState, useMemo, useEffect, useCallback } from "react";
import {
  Show,
  Episode,
  MediaLink,
  PlatformConfig,
  AdminSecurityOverview,
  ImageLibraryItem,
} from "../types";
import { extractDriveFileId, resolveImageKey } from "../utils";
import { EXPLICIT_IMAGES } from "../lib/initialData";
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
} from "lucide-react";

interface AdminPanelProps {
  mode: "admin" | "moderator";
  shows: Show[];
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
  onDeleteEpisode: (episodeId: string) => Promise<void>;
  onToggleStatus: (episodeId: string) => Promise<void>;
  onReorderEpisodes: (showId: string, episodeId: string, direction: "up" | "down") => Promise<void>;
}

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
  shows,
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
}: AdminPanelProps) {
  const isAdmin = mode === "admin";
  const [activeTab, setActiveTab] = useState<"list" | "form" | "images" | "settings">(
    initialOneTimeCode && isAdmin ? "settings" : "list"
  );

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
  const [videoUrl, setVideoUrl] = useState<string>("");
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

  // Platform Settings & Periodic Rotation States
  const [heroTitleAr, setHeroTitleAr] = useState(platformConfig.heroTitleAr);
  const [heroTitleEn, setHeroTitleEn] = useState(platformConfig.heroTitleEn);
  const [heroDescAr, setHeroDescAr] = useState(platformConfig.heroDescAr);
  const [heroDescEn, setHeroDescEn] = useState(platformConfig.heroDescEn);
  const [heroImage, setHeroImage] = useState(platformConfig.heroImage);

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

  // Moderator & Admin Image Library States
  const [editingImageKey, setEditingImageKey] = useState<string | null>(null);
  const [libImageKey, setLibImageKey] = useState("");
  const [libImageLabel, setLibImageLabel] = useState("");
  const [libImageUrl, setLibImageUrl] = useState("");
  const [isSavingImage, setIsSavingImage] = useState(false);

  const detectedDriveId = useMemo(() => extractDriveFileId(videoUrl), [videoUrl]);
  const libPreviewResolved = useMemo(
    () => resolveImageKey(libImageUrl, imageLibrary),
    [libImageUrl, imageLibrary]
  );

  const showToast = (message: string, toastType: "success" | "error" = "success") => {
    setFeedback({ message, type: toastType });
    setTimeout(() => setFeedback(null), 4000);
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

    const primaryUrl = ep.link || ep.watchLinks?.[0]?.url || "";
    setVideoUrl(primaryUrl);

    const additionalWatch = (ep.watchLinks || []).filter((w, idx) => {
      if (idx === 0 && w.url === primaryUrl) return false;
      return Boolean(w.url);
    });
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
    setVideoUrl("");
    setExtraWatchLinks([]);
    setDownloadLinks([]);
    setDuration(selectedShowId === "conan-movies" ? "110:00" : "24:00");
    setReleaseDate(new Date().toISOString().split("T")[0]);
    setStatus("published");
    setAdminNotes("");
    setStaff("ترجمة: فريق موثاري");
    setType(selectedShowId === "conan-movies" ? "movie" : "manga");
  };

  const handleCoverFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === "string") {
        setCoverImageUrl(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLibraryFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === "string") {
        setLibImageUrl(event.target.result);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShowId) {
      showToast("يرجى اختيار القسم (الحلقات أو الأفلام) أولاً.", "error");
      return;
    }
    if (episodeNumber === "" || isNaN(Number(episodeNumber))) {
      showToast("يرجى إدخال رقم الحلقة أو الفيلم بشكل صحيح.", "error");
      return;
    }

    const isMovie = selectedShowId === "conan-movies" || type === "movie";
    setIsSubmitting(true);
    try {
      const cleanUrl = videoUrl.trim();
      const cleanedExtraWatch = extraWatchLinks
        .filter((w) => w.url.trim())
        .map((w) => ({
          quality: w.quality.trim() || "سيرفر إضافي",
          url: w.url.trim(),
        }));

      const combinedWatchLinks: MediaLink[] = cleanUrl
        ? [
            { quality: detectedDriveId ? "Google Drive" : "HD Stream", url: cleanUrl },
            ...cleanedExtraWatch,
          ]
        : cleanedExtraWatch;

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
        link: cleanUrl || combinedWatchLinks[0]?.url || "",
        watchLinks: combinedWatchLinks,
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

      if (editingEpisodeId) {
        await onUpdateEpisode(editingEpisodeId, episodeData);
        showToast("تم تعديل البيانات وحفظها بنجاح.");
      } else {
        await onAddEpisode(selectedShowId, episodeData);
        showToast(isMovie ? "تمت إضافة الفيلم بنجاح." : "تمت إضافة الحلقة بنجاح.");
      }

      handleResetForm();
      setActiveTab("list");
    } catch (err) {
      console.error(err);
      showToast("حدث خطأ أثناء الحفظ، يرجى المحاولة مجدداً.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSavePlatformConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePlatformConfig({
      heroTitleAr: heroTitleAr.trim(),
      heroTitleEn: heroTitleEn.trim(),
      heroDescAr: heroDescAr.trim(),
      heroDescEn: heroDescEn.trim(),
      heroImage: heroImage.trim(),
    });
    showToast("تم حفظ إعدادات الواجهة الرئيسية بنجاح.");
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
    return { total, published, drafts };
  }, [allItems]);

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

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#06080D]/95 backdrop-blur-xl flex flex-col overflow-hidden text-white font-sans"
      dir="rtl"
    >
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
      <header className="h-20 bg-[#0B0F17] border-b border-white/10 px-4 sm:px-8 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
              isAdmin
                ? "bg-red-600/15 border-red-500/30 text-red-500"
                : "bg-amber-500/15 border-amber-500/30 text-amber-400"
            }`}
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
                : "تعديل العناوين، إدخال مفاتيح الصور، تحديث روابط Google Drive، ومراجعة المسودات"}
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
      <div className="bg-[#0D111A] border-b border-white/10 px-4 sm:px-8 py-3 flex items-center gap-2 overflow-x-auto shrink-0">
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

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === "settings"
                ? "bg-red-600 text-white"
                : "bg-white/5 text-slate-300 hover:text-white"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>الأمان والتدوير التلقائي والواجهة</span>
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 max-w-5xl w-full mx-auto">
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

              {/* Google Drive Video Links Section */}
              <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-white flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-amber-400" />
                      <span>رابط الفيديو الرئيسي (Google Drive أو رابط بث مباشر) *</span>
                    </label>
                    {detectedDriveId && (
                      <span className="text-xs font-mono text-emerald-400">
                        تم رصد Google Drive ID: {detectedDriveId.slice(0, 12)}...
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/FILE_ID/view أو معرف الملف"
                      className="w-full bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-lg px-4 py-2.5 pl-10 text-white text-sm outline-none font-mono"
                      dir="ltr"
                      required
                    />
                    <LinkIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    تأكد أن مشاركة الملف في Google Drive مضبوطة على «أي شخص لديه الرابط يمكنه العرض».
                  </p>
                </div>

                {/* Additional Watch Qualities */}
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">
                      روابط وسيرفرات مشاهدة إضافية (اختياري)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExtraWatchLinks((prev) => [...prev, { quality: "720p HD", url: "" }])
                      }
                      className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة سيرفر</span>
                    </button>
                  </div>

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
                        placeholder="الجودة (مثال: 720p)"
                        className="sm:w-36 bg-[#0D111A] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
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
                        placeholder="https://drive.google.com/file/d/..."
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

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-red-600 hover:bg-red-500 text-white font-semibold text-sm py-3.5 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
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
            </form>
          </div>
        )}

        {activeTab === "list" && (
          <div className="space-y-5">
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

                      <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end">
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
                          onClick={() => handleEditClick(ep, ep.showId!)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-amber-600 text-slate-200 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                          title="تعديل العنوان والمفتاح والرابط"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (confirm(`هل أنت متأكد من حذف "${ep.title}"؟`)) {
                                await onDeleteEpisode(ep.id);
                                showToast("تم الحذف بنجاح.");
                              }
                            }}
                            className="p-2 bg-white/5 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg transition-colors cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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
                            onClick={async () => {
                              if (confirm(`حذف الصورة "${item.label}" (${item.key}) من المكتبة؟`)) {
                                const res = await onDeleteLibraryImage(item.key);
                                if (res.ok) {
                                  if (editingImageKey === item.key) resetImageForm();
                                  showToast("تم حذف الصورة من المكتبة.");
                                } else {
                                  showToast(res.error || "تعذر حذف الصورة.", "error");
                                }
                              }
                            }}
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
          </div>
        )}
      </div>
    </div>
  );
}
