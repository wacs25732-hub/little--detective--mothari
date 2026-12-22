import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Film,
  Upload,
  Link2,
  FileJson,
  HardDrive,
  Search,
  RefreshCw,
  Trash2,
  Edit3,
  Play,
  X,
  Check,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Database,
  Server,
} from "lucide-react";
import { Episode, Show } from "../types";
import {
  MoqtadaVideoItem,
  deleteMoqtadaItem,
  formatBytes,
  getLocalMoqtadaBlobUrl,
  hasMoqtadaServerWriteAccess,
  importUrlToMoqtadaServer,
  loadAllMoqtadaItems,
  parseBatchImportText,
  saveLocalMoqtadaFile,
  updateLocalMoqtadaItem,
  updateServerMoqtadaItem,
  uploadFileToMoqtadaServer,
} from "../lib/moqtadaStorage";

interface AdminMoqtadaTabProps {
  shows: Show[];
  preselectedEpisodeId?: string;
  onClearPreselected?: () => void;
  onAddEpisode: (showId: string, episodeData: Omit<Episode, "id">) => Promise<Episode | void> | void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

type FilterMode = "all" | "linked" | "unlinked" | "server" | "local" | "url";

export default function AdminMoqtadaTab({
  shows,
  preselectedEpisodeId = "",
  onClearPreselected,
  onAddEpisode,
  showToast,
}: AdminMoqtadaTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchFileRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<MoqtadaVideoItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadLabel, setUploadLabel] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [importMode, setImportMode] = useState<"file" | "url" | "batch">("file");
  const hasServerAccess = hasMoqtadaServerWriteAccess();
  const [deviceStorageTarget, setDeviceStorageTarget] = useState<"server" | "local">(() =>
    hasServerAccess ? "server" : "local"
  );
  useEffect(() => {
    if (hasMoqtadaServerWriteAccess()) {
      setDeviceStorageTarget("server");
    }
  }, [hasServerAccess]);
  const [deviceAutoMatch, setDeviceAutoMatch] = useState(true);
  const [deviceAutoCreate, setDeviceAutoCreate] = useState(true);
  const [targetMode, setTargetMode] = useState<"existing" | "new">("existing");
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string>(preselectedEpisodeId);
  const [epPickerSearch, setEpPickerSearch] = useState("");
  const [customTitle, setCustomTitle] = useState("");

  // Quick new episode creation fields (for adding an episode straight to the library + moqtada)
  const defaultShowId =
    shows.find((s) => s.id === "conan-episodes")?.id || shows[0]?.id || "conan-episodes";
  const [newShowId, setNewShowId] = useState(defaultShowId);
  const [newEpNumber, setNewEpNumber] = useState("");
  const [newSeasonNumber, setNewSeasonNumber] = useState("1");
  const [newEpTitle, setNewEpTitle] = useState("");
  const [newEpStatus, setNewEpStatus] = useState<"published" | "draft">("published");

  // URL & Batch inputs
  const [urlInput, setUrlInput] = useState("");
  const [batchText, setBatchText] = useState("");
  const [batchAutoMatch, setBatchAutoMatch] = useState(true);
  const [batchAutoCreate, setBatchAutoCreate] = useState(true);

  // Library list filters & inline editing
  const [listSearch, setListSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [previewItem, setPreviewItem] = useState<MoqtadaVideoItem | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string>("");
  const [previewError, setPreviewError] = useState<string>("");
  const previewMp4RetriedRef = useRef<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editEpisodeId, setEditEpisodeId] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const allEpisodes = useMemo(() => {
    const rows: Array<Episode & { showTitle: string }> = [];
    for (const s of shows) {
      for (const ep of s.episodes) {
        rows.push({ ...ep, showId: s.id, showTitle: s.title });
      }
    }
    return rows.sort((a, b) => (b.episodeNumber || 0) - (a.episodeNumber || 0));
  }, [shows]);

  const episodesById = useMemo(() => {
    const map = new Map<string, Episode & { showTitle: string }>();
    for (const ep of allEpisodes) map.set(ep.id, ep);
    return map;
  }, [allEpisodes]);

  const filteredPickerEpisodes = useMemo(() => {
    const q = epPickerSearch.trim().toLowerCase();
    const list = q
      ? allEpisodes.filter(
          (ep) =>
            ep.title.toLowerCase().includes(q) ||
            String(ep.episodeNumber).includes(q) ||
            ep.id.toLowerCase().includes(q)
        )
      : allEpisodes;
    return list.slice(0, 150);
  }, [allEpisodes, epPickerSearch]);

  useEffect(() => {
    if (preselectedEpisodeId) {
      setTargetMode("existing");
      setSelectedEpisodeId(preselectedEpisodeId);
      const matched = episodesById.get(preselectedEpisodeId);
      if (matched) {
        setCustomTitle(matched.title);
      }
    }
  }, [preselectedEpisodeId, episodesById]);

  const notifyPlayerUpdated = useCallback(() => {
    window.dispatchEvent(new Event("moqtada-library-updated"));
  }, []);

  const loadFiles = useCallback(async () => {
    setIsLoading(true);
    try {
      const allItems = await loadAllMoqtadaItems();
      setItems(allItems);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  // Resolve blob URL if previewing a local IndexedDB / session video
  useEffect(() => {
    let cancelled = false;
    let createdBlob: string | null = null;
    previewMp4RetriedRef.current = false;
    setPreviewError("");
    if (!previewItem) {
      setPreviewSrc("");
      return;
    }
    if (previewItem.streamUrl.startsWith("moqtada-idb://")) {
      void getLocalMoqtadaBlobUrl(previewItem.id).then((url) => {
        if (cancelled) {
          if (url && url.startsWith("blob:")) URL.revokeObjectURL(url);
          return;
        }
        if (url) {
          createdBlob = url.startsWith("blob:") ? url : null;
          setPreviewSrc(url);
        } else {
          setPreviewSrc("");
          setPreviewError("تعذر قراءة الملف المحلي من ذاكرة المتصفح. أعد اختيار الفيديو من جهازك.");
        }
      });
    } else {
      setPreviewSrc(previewItem.streamUrl);
    }
    return () => {
      cancelled = true;
      if (createdBlob) URL.revokeObjectURL(createdBlob);
    };
  }, [previewItem]);

  const stats = useMemo(() => {
    const total = items.length;
    const totalBytes = items.reduce((sum, x) => sum + (x.sizeBytes || 0), 0);
    const linked = items.filter((x) => Boolean(x.episodeId && episodesById.has(x.episodeId))).length;
    const unlinked = total - linked;
    return { total, totalBytes, linked, unlinked };
  }, [items, episodesById]);

  const displayedItems = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (filterMode === "linked" && !(item.episodeId && episodesById.has(item.episodeId))) {
        return false;
      }
      if (filterMode === "unlinked" && item.episodeId && episodesById.has(item.episodeId)) {
        return false;
      }
      if (filterMode === "server" && item.sourceType !== "server") return false;
      if (filterMode === "local" && item.sourceType !== "local") return false;
      if (filterMode === "url" && item.sourceType !== "url") return false;
      if (!q) return true;
      const linkedEp = item.episodeId ? episodesById.get(item.episodeId) : undefined;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.originalName || "").toLowerCase().includes(q) ||
        (linkedEp?.title || "").toLowerCase().includes(q) ||
        (linkedEp ? String(linkedEp.episodeNumber) : "").includes(q)
      );
    });
  }, [items, filterMode, listSearch, episodesById]);

  const ensureTargetEpisodeId = async (fallbackTitle: string): Promise<string | null> => {
    if (targetMode === "existing") {
      return selectedEpisodeId || "";
    }
    const num = Number(newEpNumber);
    if (!Number.isFinite(num) || num <= 0) {
      showToast("يرجى إدخال رقم الحلقة الجديدة (أكبر من 0).", "error");
      return null;
    }
    const isMovie = newShowId === "conan-movies";
    const resolvedTitle =
      newEpTitle.trim() || fallbackTitle.trim() || (isMovie ? `الفيلم ${num}` : `الحلقة ${num}`);
    try {
      const created = await onAddEpisode(newShowId, {
        showId: newShowId,
        seasonNumber: Number(newSeasonNumber) || 1,
        episodeNumber: num,
        title: resolvedTitle,
        link: "",
        watchLinks: [],
        downloadLinks: [],
        description: "",
        arc: "",
        coverImage: "",
        duration: "",
        releaseDate: new Date().toISOString().slice(0, 10),
        status: newEpStatus,
        adminNotes: "مرتبط بمشغّل moqtada",
        staff: "",
        type: isMovie ? "movie" : "episode",
      });
      if (created && created.id) {
        setSelectedEpisodeId(created.id);
        setTargetMode("existing");
        setNewEpNumber("");
        setNewEpTitle("");
        showToast(`تم إنشاء ${isMovie ? "الفيلم" : "الحلقة"} رقم ${num} في المكتبة!`);
        return created.id;
      }
      showToast("تعذر إنشاء الحلقة الجديدة في المكتبة.", "error");
      return null;
    } catch {
      showToast("حدث خطأ أثناء إنشاء الحلقة الجديدة.", "error");
      return null;
    }
  };

  const extractFileEpNum = (name: string): number | null => {
    const base = name.replace(/\.[^.]+$/, "");
    const match =
      base.match(/(?:ep|episode|حلقة|الحلقة|رقم|#)\s*0*(\d{1,4})/i) ||
      base.match(/(?:^|[\s_\-.])0*(\d{1,4})(?:$|[\s_\-.])/);
    if (!match) return null;
    const epNum = Number(match[1]);
    return Number.isFinite(epNum) && epNum > 0 && epNum <= 3000 ? epNum : null;
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList).filter(
      (f) =>
        f.type.startsWith("video/") ||
        /\.(mp4|webm|mkv|mov|m4v|ogg|ogv|3gp|3gpp|mpeg|mpg|avi)$/i.test(f.name)
    );
    if (files.length === 0) {
      showToast("يرجى اختيار ملف فيديو صالح من جهازك (MP4, WebM, MOV, MKV...).", "error");
      return;
    }

    const useServer = deviceStorageTarget === "server";
    if (useServer && !hasMoqtadaServerWriteAccess()) {
      showToast(
        "جلسة السيرفر غير متصلة — يرجى إعادة تسجيل الدخول لغرفة المشرفين/الإدارة حتى تظهر الحلقة للمتابعين.",
        "error"
      );
      return;
    }

    setIsUploading(true);
    setUploadPct(0);
    let serverSuccessCount = 0;
    let localSuccessCount = 0;

    try {
      const manualTargetId = await ensureTargetEpisodeId(
        customTitle.trim() || files[0].name.replace(/\.[^.]+$/, "")
      );
      if (manualTargetId === null) return;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        let targetEpId = manualTargetId;

        // If importing from device without manually picking a single episode, auto-match/create from filename
        if (!targetEpId && targetMode === "existing" && deviceAutoMatch) {
          const detectedNum = extractFileEpNum(file.name);
          if (detectedNum) {
            const hit = allEpisodes.find(
              (ep) => ep.episodeNumber === detectedNum && ep.showId !== "conan-movies"
            );
            if (hit) {
              targetEpId = hit.id;
            } else if (deviceAutoCreate) {
              try {
                const cleanFileTitle = file.name.replace(/\.[^.]+$/, "").trim();
                const created = await onAddEpisode("conan-episodes", {
                  showId: "conan-episodes",
                  seasonNumber: 1,
                  episodeNumber: detectedNum,
                  title: cleanFileTitle || `الحلقة ${detectedNum}`,
                  link: "",
                  watchLinks: [],
                  downloadLinks: [],
                  description: "",
                  arc: "",
                  coverImage: "",
                  duration: "",
                  releaseDate: new Date().toISOString().slice(0, 10),
                  status: "published",
                  adminNotes: "أضيفت تلقائياً عند استيراد الفيديو من الجهاز",
                  staff: "",
                  type: "episode",
                });
                if (created && created.id) targetEpId = created.id;
              } catch {
                /* proceed with unlinked import if catalog creation fails */
              }
            }
          }
        }

        const titleForFile =
          files.length === 1 && customTitle.trim()
            ? customTitle.trim()
            : targetEpId && episodesById.get(targetEpId)?.title && files.length === 1
            ? episodesById.get(targetEpId)!.title
            : file.name.replace(/\.[^.]+$/, "") || "moqtada video";

        setUploadLabel(
          files.length > 1 ? `(${i + 1}/${files.length}) ${file.name}` : file.name
        );
        setUploadPct(0);

        if (useServer) {
          const res = await uploadFileToMoqtadaServer(
            file,
            { title: titleForFile, episodeId: targetEpId },
            (pct) => setUploadPct(pct)
          );
          if (res.ok) {
            serverSuccessCount += 1;
            continue;
          }
          if ("status" in res && (res.status === 401 || res.status === 403)) {
            showToast(
              "انتهت صلاحية جلسة المشرف — أعد تسجيل الدخول لغرفة المشرفين ثم أعد الرفع لتظهر الحلقة للمتابعين.",
              "error"
            );
            break;
          }
          showToast(
            "error" in res ? res.error : `تعذر رفع الملف ${file.name} إلى السيرفر.`,
            "error"
          );
        } else {
          setUploadPct(45);
          await saveLocalMoqtadaFile(file, { title: titleForFile, episodeId: targetEpId });
          setUploadPct(100);
          localSuccessCount += 1;
        }
      }

      if (serverSuccessCount > 0) {
        showToast(
          serverSuccessCount === 1
            ? "تم رفع الحلقة إلى السيرفر وربطها بمشغّل moqtada — متاحة الآن لجميع المتابعين!"
            : `تم رفع ${serverSuccessCount} حلقات إلى السيرفر — متاحة الآن لجميع المتابعين!`
        );
      } else if (localSuccessCount > 0) {
        showToast(
          localSuccessCount === 1
            ? "تم الحفظ على هذا الجهاز فقط (لن يظهر للمتابعين إلا بعد الرفع لتخزين السيرفر)."
            : `تم حفظ ${localSuccessCount} ملفات على هذا الجهاز فقط.`
        );
      }

      if (serverSuccessCount > 0 || localSuccessCount > 0) {
        setCustomTitle("");
        onClearPreselected?.();
        await loadFiles();
        notifyPlayerUpdated();
      }
    } finally {
      setIsUploading(false);
      setUploadPct(0);
      setUploadLabel("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(raw)) {
      showToast("يرجى إدخال رابط فيديو مباشر صحيح يبدأ بـ http:// أو https://", "error");
      return;
    }
    if (!hasMoqtadaServerWriteAccess()) {
      showToast("يرجى إعادة تسجيل الدخول بحساب الإدارة/الإشراف.", "error");
      return;
    }

    setIsUploading(true);
    setUploadLabel("جاري استيراد الرابط...");
    try {
      let linkedEpId = await ensureTargetEpisodeId(customTitle.trim() || "حلقة moqtada");
      if (linkedEpId === null) return;

      const guessSource = customTitle.trim() || raw.split("?")[0].split("/").pop() || "";
      if (!linkedEpId && targetMode === "existing" && deviceAutoMatch && guessSource) {
        const detectedNum = extractFileEpNum(guessSource);
        if (detectedNum) {
          const hit = allEpisodes.find(
            (ep) => ep.episodeNumber === detectedNum && ep.showId !== "conan-movies"
          );
          if (hit) {
            linkedEpId = hit.id;
          } else if (deviceAutoCreate) {
            try {
              const created = await onAddEpisode("conan-episodes", {
                showId: "conan-episodes",
                seasonNumber: 1,
                episodeNumber: detectedNum,
                title: customTitle.trim() || `الحلقة ${detectedNum}`,
                link: "",
                watchLinks: [],
                downloadLinks: [],
                description: "",
                arc: "",
                coverImage: "",
                duration: "",
                releaseDate: new Date().toISOString().slice(0, 10),
                status: "published",
                adminNotes: "أضيفت تلقائياً عند استيراد رابط في مشغّل moqtada",
                staff: "",
                type: "episode",
              });
              if (created && created.id) linkedEpId = created.id;
            } catch {
              /* proceed unlinked if creation fails */
            }
          }
        }
      }

      const finalTitle =
        customTitle.trim() ||
        (linkedEpId ? episodesById.get(linkedEpId)?.title : "") ||
        raw.split("?")[0].split("/").pop() ||
        "حلقة moqtada";

      const res = await importUrlToMoqtadaServer(raw, {
        title: finalTitle,
        episodeId: linkedEpId,
      });

      if (res.ok) {
        showToast("تمت إضافة الرابط إلى مشغّل moqtada بنجاح.");
        setUrlInput("");
        setCustomTitle("");
        onClearPreselected?.();
        await loadFiles();
        notifyPlayerUpdated();
      } else {
        showToast("error" in res ? res.error : "تعذر استيراد الرابط.", "error");
      }
    } finally {
      setIsUploading(false);
      setUploadLabel("");
    }
  };

  const extractEpNum = (title: string): number | null => {
    const match =
      title.match(/(?:ep|episode|حلقة|الحلقة|رقم|#)\s*0*(\d{1,4})/i) || title.match(/\b(\d{1,4})\b/);
    if (!match) return null;
    const epNum = Number(match[1]);
    return Number.isFinite(epNum) && epNum > 0 ? epNum : null;
  };

  const handleBatchImport = async () => {
    const entries = parseBatchImportText(batchText);
    if (entries.length === 0) {
      showToast("لم يُعثر على روابط صالحة. استخدم صيغة JSON أو M3U أو: العنوان | الرابط", "error");
      return;
    }
    if (!hasMoqtadaServerWriteAccess()) {
      showToast("يرجى إعادة تسجيل الدخول بحساب الإدارة/الإشراف.", "error");
      return;
    }

    const slice = entries.slice(0, 50);
    setIsUploading(true);
    let okCount = 0;

    try {
      for (let i = 0; i < slice.length; i++) {
        const entry = slice[i];
        setUploadPct(Math.round(((i + 1) / slice.length) * 100));
        setUploadLabel(`(${i + 1}/${slice.length}) ${entry.title}`);
        let autoEpId = "";
        const epNum = extractEpNum(entry.title);
        if (batchAutoMatch && epNum) {
          const hit = allEpisodes.find((ep) => ep.episodeNumber === epNum && ep.showId !== "conan-movies");
          if (hit) {
            autoEpId = hit.id;
          } else if (batchAutoCreate) {
            try {
              const created = await onAddEpisode("conan-episodes", {
                showId: "conan-episodes",
                seasonNumber: 1,
                episodeNumber: epNum,
                title: entry.title || `الحلقة ${epNum}`,
                link: "",
                watchLinks: [],
                downloadLinks: [],
                description: "",
                arc: "",
                coverImage: "",
                duration: "",
                releaseDate: new Date().toISOString().slice(0, 10),
                status: "published",
                adminNotes: "أضيفت تلقائياً عبر استيراد مشغّل moqtada",
                staff: "",
                type: "episode",
              });
              if (created && created.id) autoEpId = created.id;
            } catch {
              /* continue importing even if catalog episode creation fails */
            }
          }
        }
        const res = await importUrlToMoqtadaServer(entry.url, {
          title: entry.title,
          episodeId: autoEpId,
        });
        if (res.ok) okCount += 1;
      }
      if (okCount > 0) {
        showToast(`تم استيراد ${okCount} من ${slice.length} حلقة إلى مشغّل moqtada.`);
        setBatchText("");
        await loadFiles();
        notifyPlayerUpdated();
      } else {
        showToast("تعذر استيراد الروابط، تحقق من صلاحياتك أو صيغة الروابط.", "error");
      }
    } finally {
      setIsUploading(false);
      setUploadPct(0);
      setUploadLabel("");
    }
  };

  const handleStartEdit = (item: MoqtadaVideoItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditEpisodeId(item.episodeId || "");
  };

  const handleSaveEdit = async (itemId: string) => {
    setIsSavingEdit(true);
    try {
      const targetItem = items.find((i) => i.id === itemId);
      const isLocal =
        targetItem?.sourceType === "local" ||
        itemId.startsWith("mq_local_") ||
        itemId.startsWith("mq_lurl_");
      const res = isLocal
        ? await updateLocalMoqtadaItem(itemId, {
            title: editTitle.trim(),
            episodeId: editEpisodeId,
          })
        : await updateServerMoqtadaItem(itemId, {
            title: editTitle.trim(),
            episodeId: editEpisodeId,
          });
      if (res.ok) {
        showToast("تم تحديث بيانات الحلقة في مشغّل moqtada.");
        setEditingId(null);
        await loadFiles();
        notifyPlayerUpdated();
      } else {
        showToast("error" in res ? res.error : "تعذر تحديث البيانات.", "error");
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = async (item: MoqtadaVideoItem) => {
    const res = await deleteMoqtadaItem(item);
    if (res.ok) {
      showToast("تم حذف الفيديو من تخزين moqtada.");
      if (previewItem?.id === item.id) setPreviewItem(null);
      setPendingDeleteId(null);
      await loadFiles();
      notifyPlayerUpdated();
    } else {
      showToast(res.error || "تعذر حذف الفيديو.", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Storage Overview */}
      <div className="bg-[#0B0F18] border border-emerald-500/25 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white flex flex-wrap items-center gap-2">
                <span>إدارة حلقات مشغّل moqtada</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  Chunked Upload · Range Stream
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                    hasServerAccess
                      ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                      : "bg-red-500/15 border-red-400/40 text-red-300"
                  }`}
                >
                  {hasServerAccess ? "متصل بالسيرفر — يظهر للمتابعين" : "جلسة السيرفر غير متصلة"}
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                ارفع ملفات الفيديو مباشرة إلى تخزين السيرفر (مُقسّمة تلقائياً لتنجح حتى 500 ميجابايت) أو استورد روابط/قوائم M3U/JSON واربطها بأي حلقة أو فيلم لتظهر وتعمل تلقائياً لجميع المتابعين عبر مشغّل <strong className="text-emerald-300">moqtada</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadFiles()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>تحديث القائمة</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#07090E] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              <span>إجمالي الحلقات</span>
            </div>
            <div className="text-xl font-black text-white mt-1 tabular-nums">{stats.total}</div>
          </div>

          <div className="rounded-xl bg-[#07090E] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-amber-400" />
              <span>المساحة المستخدمة</span>
            </div>
            <div className="text-xl font-black text-amber-300 mt-1 tabular-nums">
              {stats.totalBytes > 0 ? formatBytes(stats.totalBytes) : "0 KB"}
            </div>
          </div>

          <div className="rounded-xl bg-[#07090E] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>مرتبطة بحلقات</span>
            </div>
            <div className="text-xl font-black text-emerald-400 mt-1 tabular-nums">{stats.linked}</div>
          </div>

          <div className="rounded-xl bg-[#07090E] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-slate-400" />
              <span>غير مرتبطة (مكتبة عامة)</span>
            </div>
            <div className="text-xl font-black text-slate-200 mt-1 tabular-nums">{stats.unlinked}</div>
          </div>
        </div>
      </div>

      {/* Importer Panel */}
      <div className="bg-[#0B0F18] border border-white/10 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>إضافة / استيراد حلقة جديدة إلى مشغّل moqtada</span>
          </h3>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10">
            {(
              [
                { id: "file", label: "استيراد من الجهاز", icon: Upload },
                { id: "url", label: "رابط مباشر", icon: Link2 },
                { id: "batch", label: "استيراد قائمة", icon: FileJson },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setImportMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    importMode === tab.id
                      ? "bg-emerald-600 text-white"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Episode Link Target (for file & url modes) */}
        {importMode !== "batch" && (
          <div className="space-y-3 bg-[#07090E] border border-white/10 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">ربط الفيديو بحلقة في المكتبة:</span>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0F18] border border-white/10">
                <button
                  type="button"
                  onClick={() => setTargetMode("existing")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    targetMode === "existing"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  حلقة أو فيلم موجود
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode("new")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    targetMode === "new"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  + إنشاء حلقة جديدة
                </button>
              </div>
            </div>

            {targetMode === "existing" ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">بحث برقم الحلقة أو العنوان</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={epPickerSearch}
                      onChange={(e) => setEpPickerSearch(e.target.value)}
                      placeholder="مثال: 100 أو قمر..."
                      className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg ps-8 pe-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">الحلقة / الفيلم المرتبط</label>
                  <select
                    value={selectedEpisodeId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedEpisodeId(val);
                      const ep = episodesById.get(val);
                      if (ep && !customTitle.trim()) setCustomTitle(ep.title);
                    }}
                    className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="">بدون ربط (مكتبة moqtada العامة)</option>
                    {filteredPickerEpisodes.map((ep) => (
                      <option key={ep.id} value={ep.id}>
                        {ep.showId === "conan-movies" ? "فيلم" : "حلقة"} {ep.episodeNumber} — {ep.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">اسم العرض داخل المشغّل (اختياري)</label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="يُؤخذ تلقائياً من الحلقة أو الملف"
                    className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">القسم</label>
                  <select
                    value={newShowId}
                    onChange={(e) => setNewShowId(e.target.value)}
                    className="w-full bg-[#0B0F18] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {shows.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">رقم الحلقة / الفيلم *</label>
                  <input
                    type="number"
                    min={1}
                    value={newEpNumber}
                    onChange={(e) => setNewEpNumber(e.target.value)}
                    placeholder="مثال: 1150"
                    className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">الموسم</label>
                  <input
                    type="number"
                    min={1}
                    value={newSeasonNumber}
                    onChange={(e) => setNewSeasonNumber(e.target.value)}
                    className="w-full bg-[#0B0F18] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">عنوان الحلقة</label>
                  <input
                    type="text"
                    value={newEpTitle}
                    onChange={(e) => setNewEpTitle(e.target.value)}
                    placeholder="اسم الحلقة الجديدة"
                    className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">الحالة</label>
                  <select
                    value={newEpStatus}
                    onChange={(e) => setNewEpStatus(e.target.value === "draft" ? "draft" : "published")}
                    className="w-full bg-[#0B0F18] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="published">منشورة للزوار</option>
                    <option value="draft">مسودة مخفية</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mode 1: Device Video Import */}
        {importMode === "file" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#07090E] border border-white/10 rounded-xl px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-300">مكان الحفظ بعد الاستيراد:</span>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0F18] border border-white/10 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setDeviceStorageTarget("server")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md cursor-pointer ${
                      deviceStorageTarget === "server"
                        ? "bg-emerald-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Server className="w-3 h-3" />
                    <span>تخزين السيرفر (لجميع الزوار)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceStorageTarget("local")}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md cursor-pointer ${
                      deviceStorageTarget === "local"
                        ? "bg-sky-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Database className="w-3 h-3" />
                    <span>تخزين هذا الجهاز (فوري)</span>
                  </button>
                </div>
              </div>

              {targetMode === "existing" && !selectedEpisodeId && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deviceAutoMatch}
                      onChange={(e) => setDeviceAutoMatch(e.target.checked)}
                      className="accent-emerald-500 rounded"
                    />
                    <span>ربط تلقائي برقم الحلقة من اسم الملف</span>
                  </label>
                  {deviceAutoMatch && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deviceAutoCreate}
                        onChange={(e) => setDeviceAutoCreate(e.target.checked)}
                        className="accent-emerald-500 rounded"
                      />
                      <span>إنشاء الحلقة تلقائياً إذا لم توجد</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleUploadFiles(e.dataTransfer.files);
              }}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                isDragging
                  ? "border-emerald-400 bg-emerald-500/10"
                  : "border-white/15 bg-[#07090E] hover:border-emerald-500/50"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,.mp4,.m4v,.webm,.mov,.mkv,.ogg,.ogv,.3gp,.avi"
                multiple
                onChange={(e) => void handleUploadFiles(e.target.files)}
                className="hidden"
              />
              <Upload className="w-9 h-9 text-emerald-400 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-white">
                اسحب وأفلت ملفات الفيديو هنا أو اضغط لاستيرادها من جهازك
              </p>
              <p className="text-xs text-slate-400 mt-1">
                يدعم ملفاً واحداً أو عدة حلقات دفعة واحدة (MP4 · WebM · MOV · M4V · MKV · OGG حتى 500 ميجابايت)
              </p>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-lg shadow-emerald-600/20"
              >
                <Upload className="w-4 h-4" />
                <span>{isUploading ? "جاري الاستيراد والرفع..." : "استيراد فيديو من الجهاز"}</span>
              </button>
            </div>
          </div>
        )}

        {/* Mode 2: Direct URL Import */}
        {importMode === "url" && (
          <form onSubmit={(e) => void handleImportUrl(e)} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                dir="ltr"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/conan-ep-01.mp4"
                className="flex-1 min-w-0 bg-[#07090E] border border-white/15 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-xs text-white font-mono outline-none"
              />
              <button
                type="submit"
                disabled={isUploading}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-4 h-4" />
                <span>إضافة إلى moqtada</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 3: Batch Import (M3U / JSON / Title | URL) */}
        {importMode === "batch" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>الصق قائمة M3U أو JSON أو سطور بصيغة: <span className="font-mono text-emerald-300">عنوان الحلقة | الرابط</span> (حتى 50 حلقة دفعة واحدة)</span>
              <div className="flex items-center gap-2">
                <input
                  ref={batchFileRef}
                  type="file"
                  accept=".m3u,.m3u8,.json,.txt"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const text = await f.text();
                      setBatchText(text);
                    }
                    if (batchFileRef.current) batchFileRef.current.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => batchFileRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold cursor-pointer"
                >
                  تحميل ملف M3U / JSON
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              dir="ltr"
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              placeholder={`الحلقة 1 | https://example.com/ep1.mp4\nالحلقة 2 | https://example.com/ep2.mp4`}
              className="w-full bg-[#07090E] border border-white/15 focus:border-emerald-500 rounded-xl p-3.5 text-xs text-white font-mono outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchAutoMatch}
                    onChange={(e) => setBatchAutoMatch(e.target.checked)}
                    className="accent-emerald-500 rounded"
                  />
                  <span>ربط تلقائي بأرقام الحلقات</span>
                </label>
                {batchAutoMatch && (
                  <label className="inline-flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batchAutoCreate}
                      onChange={(e) => setBatchAutoCreate(e.target.checked)}
                      className="accent-emerald-500 rounded"
                    />
                    <span>إنشاء الحلقة تلقائياً إذا لم تكن موجودة</span>
                  </label>
                )}
              </div>

              <button
                type="button"
                disabled={isUploading || !batchText.trim()}
                onClick={() => void handleBatchImport()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                <FileJson className="w-4 h-4" />
                <span>استيراد القائمة الآن</span>
              </button>
            </div>
          </div>
        )}

        {/* Upload / Import Progress Bar */}
        {isUploading && (
          <div className="space-y-1.5 bg-[#07090E] border border-emerald-500/30 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-emerald-300 font-semibold truncate">{uploadLabel || "جاري المعالجة..."}</span>
              <span className="font-mono text-white font-bold tabular-nums">{uploadPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-emerald-400 to-emerald-600 transition-all duration-150"
                style={{ width: `${Math.max(uploadPct, 4)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Stored Server Library */}
      <div className="bg-[#0B0F18] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-white">
            حلقات وفيديوهات الخادم ({displayedItems.length})
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="بحث في حلقات moqtada..."
                className="bg-[#07090E] border border-white/15 focus:border-emerald-500 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white outline-none w-52"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#07090E] border border-white/10 text-[11px]">
              {(
                [
                  { id: "all", label: "الكل" },
                  { id: "linked", label: "مرتبطة" },
                  { id: "unlinked", label: "غير مرتبطة" },
                  { id: "server", label: "السيرفر" },
                  { id: "local", label: "الجهاز" },
                  { id: "url", label: "روابط" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    filterMode === f.id
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-xs text-slate-400">جاري تحميل حلقات moqtada...</div>
        ) : displayedItems.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-white/10 rounded-xl">
            لا توجد حلقات في مشغّل moqtada مطابقة للبحث. استورد فيديو من جهازك أو أضف رابطاً من النموذج بالأعلى.
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayedItems.map((entry) => {
              const linkedEp = entry.episodeId ? episodesById.get(entry.episodeId) : undefined;
              const isEditing = editingId === entry.id;
              const isConfirmDelete = pendingDeleteId === entry.id;

              return (
                <div
                  key={entry.id}
                  className="bg-[#07090E] border border-white/10 hover:border-emerald-500/35 rounded-xl p-3.5 transition-colors space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(entry)}
                        title="معاينة الفيديو"
                        className="w-10 h-10 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/35 text-emerald-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <Play className="w-4 h-4 fill-current ms-0.5" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate">{entry.title}</div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                              entry.sourceType === "server"
                                ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                : entry.sourceType === "local"
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                            }`}
                          >
                            {entry.sourceType === "server"
                              ? "SERVER"
                              : entry.sourceType === "local"
                              ? "جهاز"
                              : "URL"}
                          </span>
                          <span className="font-mono">{formatBytes(entry.sizeBytes)}</span>
                          {linkedEp ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>
                                {linkedEp.showId === "conan-movies" ? "فيلم" : "حلقة"} {linkedEp.episodeNumber} — {linkedEp.title}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-500">غير مرتبطة بحلقة محددة</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(entry)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-emerald-600/25 border border-white/10 text-xs text-slate-200 hover:text-emerald-200 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" />
                        <span>معاينة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingId(null) : handleStartEdit(entry)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-amber-600/25 border border-white/10 text-xs text-slate-200 hover:text-amber-200 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>ربط / تعديل</span>
                      </button>

                      {isConfirmDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDelete(entry)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs text-white font-bold cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="px-2 py-1.5 rounded-lg bg-white/10 text-xs text-slate-300 cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(entry.id)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                          title="حذف الفيديو"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Edit Title / Relink Episode */}
                  {isEditing && (
                    <div className="pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">العنوان</label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">الربط بحلقة أو فيلم</label>
                        <select
                          value={editEpisodeId}
                          onChange={(e) => setEditEpisodeId(e.target.value)}
                          className="w-full bg-[#0B0F18] border border-white/15 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                        >
                          <option value="">بدون ربط (مكتبة عامة)</option>
                          {allEpisodes.slice(0, 300).map((ep) => (
                            <option key={ep.id} value={ep.id}>
                              {ep.showId === "conan-movies" ? "فيلم" : "حلقة"} {ep.episodeNumber} — {ep.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={() => void handleSaveEdit(entry.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>حفظ التغييرات</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-200 cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Video Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[260] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-3xl bg-[#0B0F18] border border-white/15 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-white truncate">{previewItem.title}</h4>
                <p className="text-[11px] text-slate-400 font-mono">
                  {previewItem.sourceType === "server"
                    ? "تخزين الخادم — بث Range مباشر"
                    : previewItem.sourceType === "local"
                    ? "تخزين الجهاز المحلي (IndexedDB)"
                    : previewItem.streamUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {previewError ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center gap-3 text-xs text-slate-200">
                  <p className="max-w-md font-bold">{previewError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      previewMp4RetriedRef.current = false;
                      setPreviewError("");
                      if (previewItem.streamUrl.startsWith("moqtada-idb://")) {
                        void getLocalMoqtadaBlobUrl(previewItem.id).then((url) => {
                          if (url) setPreviewSrc(url);
                          else setPreviewError("تعذر إعادة قراءة الملف المحلي من المتصفح.");
                        });
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              ) : previewSrc ? (
                <video
                  key={previewSrc}
                  src={previewSrc}
                  controls
                  autoPlay
                  playsInline
                  preload={previewSrc.startsWith("blob:") ? "auto" : "metadata"}
                  onError={() => {
                    if (
                      previewItem.streamUrl.startsWith("moqtada-idb://") &&
                      !previewMp4RetriedRef.current
                    ) {
                      previewMp4RetriedRef.current = true;
                      void getLocalMoqtadaBlobUrl(previewItem.id, {
                        forceMime: "video/mp4",
                      }).then((fallbackUrl) => {
                        if (fallbackUrl) {
                          setPreviewSrc(fallbackUrl);
                        } else {
                          setPreviewError(
                            "المتصفح لا يدعم ترميز هذا الفيديو أو الصوت (يفضّل MP4 بترميز H.264/AAC)."
                          );
                        }
                      });
                      return;
                    }
                    setPreviewError(
                      "تعذر تشغيل الفيديو مباشرة في المتصفح (يفضّل MP4 بترميز H.264/AAC)."
                    );
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                  جاري تجهيز المعاينة...
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
