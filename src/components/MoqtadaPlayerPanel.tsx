import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Upload,
  Link2,
  HardDrive,
  Server,
  Play,
  Trash2,
  Subtitles,
  Camera,
  PictureInPicture2,
  FolderOpen,
  FileJson,
  CheckCircle2,
  RotateCcw,
  RotateCw,
  Film,
  X,
  Database,
  Search,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Language } from "../lib/i18n";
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
  saveLocalMoqtadaUrl,
  srtToVttBlobUrl,
  uploadFileToMoqtadaServer,
} from "../lib/moqtadaStorage";

interface MoqtadaPlayerPanelProps {
  episodeId: string;
  episodeTitle: string;
  language: Language;
  playbackSpeed: number;
  initialSeconds?: number;
  autoSeekOnLoad?: boolean;
  externalSeekRequest?: { seconds: number; nonce: number } | null;
  onProgressTick?: (currentSeconds: number, durationSeconds: number) => void;
  onEnded?: () => void;
  phoneMode: boolean;
}

export default function MoqtadaPlayerPanel({
  episodeId,
  episodeTitle,
  language,
  playbackSpeed,
  initialSeconds = 0,
  autoSeekOnLoad = true,
  externalSeekRequest = null,
  onProgressTick,
  onEnded,
  phoneMode,
}: MoqtadaPlayerPanelProps) {
  const isAr = language === "ar";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const subInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const subtitleUrlRef = useRef<string | null>(null);

  const [items, setItems] = useState<MoqtadaVideoItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<MoqtadaVideoItem | null>(null);
  const [playableSrc, setPlayableSrc] = useState<string>("");
  const [subtitleUrl, setSubtitleUrl] = useState<string>("");
  const [subtitleName, setSubtitleName] = useState<string>("");

  const [storageTarget, setStorageTarget] = useState<"local" | "server">(
    () => (hasMoqtadaServerWriteAccess() ? "server" : "local")
  );
  const [importTab, setImportTab] = useState<"file" | "url" | "batch">("file");
  const [urlInput, setUrlInput] = useState("");
  const [urlTitleInput, setUrlTitleInput] = useState("");
  const [batchText, setBatchText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [showImporterDrawer, setShowImporterDrawer] = useState(true);
  const [drawerSection, setDrawerSection] = useState<"room" | "import">("room");
  const [librarySearch, setLibrarySearch] = useState("");
  const [linkOnlyCurrentEp, setLinkOnlyCurrentEp] = useState(false);

  const refreshLibrary = useCallback(async () => {
    const all = await loadAllMoqtadaItems();
    setItems(all);
    return all;
  }, []);

  // Load library on mount/episode change and auto-pick video matching current episode; reset if unmatched
  useEffect(() => {
    let active = true;
    void refreshLibrary().then((all) => {
      if (!active) return;
      const matched = all.find((x) => x.episodeId && x.episodeId === episodeId);
      if (matched) {
        setSelectedItem(matched);
        setShowImporterDrawer(false);
      } else {
        setSelectedItem(null);
        setPlayableSrc("");
        setShowImporterDrawer(true);
        const hasRoomEpisodes = all.some(
          (x) => x.sourceType === "server" || (x.sourceType === "url" && !x.id.startsWith("mq_lurl_"))
        );
        setDrawerSection(hasRoomEpisodes ? "room" : "import");
      }
    });
    return () => {
      active = false;
    };
  }, [episodeId, refreshLibrary]);

  // Live refresh whenever moderators upload, edit, or import episodes in the Moderators Room
  useEffect(() => {
    const handleUpdated = () => {
      void refreshLibrary().then((all) => {
        const matched = all.find((x) => x.episodeId && x.episodeId === episodeId);
        if (matched && !selectedItem) {
          setSelectedItem(matched);
          setShowImporterDrawer(false);
        }
      });
    };
    window.addEventListener("moqtada-library-updated", handleUpdated);
    return () => window.removeEventListener("moqtada-library-updated", handleUpdated);
  }, [episodeId, refreshLibrary, selectedItem]);

  // Resolve playable URL whenever selectedItem changes
  useEffect(() => {
    let cancelled = false;
    const revokePrev = () => {
      if (objectUrlRef.current && objectUrlRef.current.startsWith("blob:")) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = null;
    };

    if (!selectedItem) {
      revokePrev();
      setPlayableSrc("");
      return;
    }

    if (selectedItem.streamUrl.startsWith("moqtada-idb://")) {
      void getLocalMoqtadaBlobUrl(selectedItem.id).then((blobUrl) => {
        if (cancelled) {
          if (blobUrl && blobUrl.startsWith("blob:")) URL.revokeObjectURL(blobUrl);
          return;
        }
        revokePrev();
        if (blobUrl) {
          objectUrlRef.current = blobUrl;
          setPlayableSrc(blobUrl);
        } else {
          toast.error(
            isAr
              ? "تعذر قراءة الملف المحلي من ذاكرة المتصفح."
              : "Could not read local video file from browser storage."
          );
          setPlayableSrc("");
        }
      });
    } else {
      revokePrev();
      setPlayableSrc(selectedItem.streamUrl);
    }

    return () => {
      cancelled = true;
    };
  }, [selectedItem, isAr]);

  // Cleanup Blob URLs on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current && objectUrlRef.current.startsWith("blob:")) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (subtitleUrlRef.current && subtitleUrlRef.current.startsWith("blob:")) {
        URL.revokeObjectURL(subtitleUrlRef.current);
      }
    };
  }, []);

  // Apply real playback speed directly on the HTML5 video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, playableSrc]);

  // Apply explicit external seek commands (Resume / Start Over / Skip Intro / Bookmark jump)
  useEffect(() => {
    if (!externalSeekRequest || !videoRef.current) return;
    const v = videoRef.current;
    const maxSecs = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 99999;
    v.currentTime = Math.max(0, Math.min(maxSecs, externalSeekRequest.seconds));
  }, [externalSeekRequest]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(
      (f) =>
        f.type.startsWith("video/") ||
        /\.(mp4|webm|mkv|mov|m4v|ogg|ogv)$/i.test(f.name)
    );
    if (files.length === 0) {
      toast.error(
        isAr
          ? "يرجى اختيار ملف فيديو مدعوم (MP4, WebM, MOV, M4V, MKV)."
          : "Please choose a supported video file (MP4, WebM, MOV, M4V, MKV)."
      );
      return;
    }

    setIsUploading(true);
    setUploadPct(0);
    let lastAdded: MoqtadaVideoItem | null = null;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const title =
          files.length === 1
            ? file.name.replace(/\.[^.]+$/, "") || episodeTitle
            : file.name.replace(/\.[^.]+$/, "");

        if (storageTarget === "server") {
          const result = await uploadFileToMoqtadaServer(
            file,
            { title, episodeId },
            (pct) => setUploadPct(pct)
          );
          if (result.ok) {
            lastAdded = result.item;
            toast.success(
              isAr
                ? `تم رفع «${result.item.title}» إلى تخزين السيرفر بنجاح`
                : `Uploaded "${result.item.title}" to server storage`
            );
            continue;
          }
          // Seamless fallback to local IndexedDB vault if user isn't logged into Staff Room
          if ("status" in result && (result.status === 401 || result.status === 403)) {
            const localItem = await saveLocalMoqtadaFile(file, { title, episodeId });
            lastAdded = localItem;
            toast(
              isAr
                ? "تم الحفظ في تخزين جهازك (IndexedDB) فوراً — سجّل دخول الإدارة للرفع إلى السيرفر."
                : "Saved to local device storage (IndexedDB) — sign in as staff to upload to server."
            );
            continue;
          }
          toast.error("error" in result ? result.error : isAr ? "فشل رفع الملف." : "Upload failed.");
        } else {
          setUploadPct(50);
          const localItem = await saveLocalMoqtadaFile(file, { title, episodeId });
          setUploadPct(100);
          lastAdded = localItem;
          toast.success(
            isAr
              ? `تم استيراد «${localItem.title}» وتشغيله من جهازك!`
              : `Imported "${localItem.title}" to moqtada local vault!`
          );
        }
      }

      await refreshLibrary();
      if (lastAdded) {
        setSelectedItem(lastAdded);
        setShowImporterDrawer(false);
      }
    } catch {
      toast.error(
        isAr ? "حدث خطأ أثناء استيراد الفيديو." : "Failed to import video."
      );
    } finally {
      setIsUploading(false);
      setUploadPct(0);
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(raw)) {
      toast.error(
        isAr ? "أدخل رابط فيديو مباشر يبدأ بـ http:// أو https://" : "Enter a valid http(s) video URL."
      );
      return;
    }

    setIsUploading(true);
    try {
      let created: MoqtadaVideoItem | null = null;
      if (storageTarget === "server") {
        const res = await importUrlToMoqtadaServer(raw, {
          title: urlTitleInput.trim() || episodeTitle,
          episodeId,
        });
        if (res.ok) {
          created = res.item;
        } else if ("status" in res && (res.status === 401 || res.status === 403)) {
          created = await saveLocalMoqtadaUrl(raw, {
            title: urlTitleInput.trim() || episodeTitle,
            episodeId,
          });
          toast(
            isAr
              ? "تم حفظ الرابط في تخزين جهازك المحلي لتشغيله فوراً."
              : "Saved URL to local device storage."
          );
        } else {
          toast.error("error" in res ? res.error : isAr ? "تعذر حفظ الرابط." : "Failed to import URL.");
        }
      } else {
        created = await saveLocalMoqtadaUrl(raw, {
          title: urlTitleInput.trim() || episodeTitle,
          episodeId,
        });
      }

      if (created) {
        setUrlInput("");
        setUrlTitleInput("");
        await refreshLibrary();
        setSelectedItem(created);
        setShowImporterDrawer(false);
        toast.success(isAr ? "تم استيراد الرابط وتشغيله" : "URL imported and playing");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleBatchImport = async () => {
    const entries = parseBatchImportText(batchText);
    if (entries.length === 0) {
      toast.error(
        isAr
          ? "لم يُعثر على روابط صالحة. استخدم صيغة JSON أو M3U أو سطر: العنوان | الرابط"
          : "No valid URLs found. Paste JSON, M3U, or Title | URL lines."
      );
      return;
    }
    setIsUploading(true);
    let lastItem: MoqtadaVideoItem | null = null;
    try {
      for (const entry of entries.slice(0, 50)) {
        if (storageTarget === "server" && hasMoqtadaServerWriteAccess()) {
          const res = await importUrlToMoqtadaServer(entry.url, { title: entry.title });
          if (res.ok) {
            lastItem = res.item;
            continue;
          }
        }
        lastItem = await saveLocalMoqtadaUrl(entry.url, { title: entry.title });
      }
      setBatchText("");
      await refreshLibrary();
      if (lastItem) {
        setSelectedItem(lastItem);
        setShowImporterDrawer(false);
      }
      toast.success(
        isAr
          ? `تم استيراد ${Math.min(entries.length, 50)} رابطاً إلى مكتبة moqtada`
          : `Imported ${Math.min(entries.length, 50)} links into moqtada`
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleImportSubtitle = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      if (subtitleUrlRef.current && subtitleUrlRef.current.startsWith("blob:")) {
        URL.revokeObjectURL(subtitleUrlRef.current);
      }
      const url = srtToVttBlobUrl(text, file.name);
      subtitleUrlRef.current = url;
      setSubtitleUrl(url);
      setSubtitleName(file.name);
      toast.success(isAr ? `تم تحميل الترجمة: ${file.name}` : `Loaded subtitle: ${file.name}`);
    } catch {
      toast.error(isAr ? "تعذر قراءة ملف الترجمة." : "Failed to read subtitle file.");
    }
  };

  const handleDeleteItem = async (item: MoqtadaVideoItem) => {
    const res = await deleteMoqtadaItem(item);
    if (!res.ok) {
      toast.error(res.error || (isAr ? "تعذر الحذف." : "Delete failed."));
      return;
    }
    if (selectedItem?.id === item.id) {
      setSelectedItem(null);
      setPlayableSrc("");
    }
    await refreshLibrary();
    toast.success(isAr ? "تم حذف الفيديو من moqtada" : "Removed from moqtada");
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      toast.error(isAr ? "شغّل الفيديو أولاً لالتقاط صورة." : "Play the video first to capture a frame.");
      return;
    }
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `moqtada-frame-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success(isAr ? "تم حفظ لقطة الإطار بنجاح!" : "Frame screenshot saved!");
    } catch {
      toast.error(
        isAr
          ? "تعذر التقاط الصورة بسبب قيود CORS للرابط الخارجي."
          : "Frame capture blocked by external host CORS."
      );
    }
  };

  const handleTogglePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      /* ignore PiP rejection */
    }
  };

  const seekBy = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || 99999, video.currentTime + delta));
  };

  const isServerManagedItem = useCallback(
    (item: MoqtadaVideoItem) =>
      item.sourceType === "server" || (item.sourceType === "url" && !item.id.startsWith("mq_lurl_")),
    []
  );

  const roomItems = useMemo(() => items.filter(isServerManagedItem), [items, isServerManagedItem]);
  const localItemsList = useMemo(
    () => items.filter((item) => !isServerManagedItem(item)),
    [items, isServerManagedItem]
  );

  const displayedItems = useMemo(() => {
    const base = drawerSection === "room" ? roomItems : localItemsList;
    const q = librarySearch.trim().toLowerCase();
    return base.filter((i) => {
      if (linkOnlyCurrentEp && i.episodeId !== episodeId) return false;
      if (!q) return true;
      return (
        i.title.toLowerCase().includes(q) ||
        (i.originalName || "").toLowerCase().includes(q)
      );
    });
  }, [drawerSection, roomItems, localItemsList, linkOnlyCurrentEp, episodeId, librarySearch]);

  return (
    <div className="relative w-full h-full bg-[#060911] flex flex-col overflow-hidden">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mkv,.m4v,.mov,.webm,.mp4"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt"
        className="hidden"
        onChange={(e) => {
          void handleImportSubtitle(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <input
        ref={batchInputRef}
        type="file"
        accept=".json,.m3u,.m3u8,.txt"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            setBatchText(await f.text());
            setImportTab("batch");
          }
          e.target.value = "";
        }}
      />

      {/* Video Surface OR Import Empty State */}
      {playableSrc && selectedItem && !showImporterDrawer ? (
        <div className={`relative w-full ${phoneMode ? "flex flex-col bg-black" : "h-full bg-black flex flex-col"}`}>
          {/* Top Action Bar: solid non-overlapping strip in Phone Mode, sleek overlay on Desktop */}
          <div
            className={
              phoneMode
                ? "shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2 bg-[#080B12] border-b border-white/10"
                : "absolute top-2.5 inset-x-2.5 z-20 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none"
            }
          >
            <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/78 border border-emerald-400/35 backdrop-blur-md text-[11px] min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-mono font-bold text-emerald-300 shrink-0">moqtada</span>
              <span className="text-slate-400 hidden sm:inline">·</span>
              <span className="text-white truncate max-w-[130px] sm:max-w-[200px] hidden sm:inline">
                {selectedItem.title}
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => seekBy(-10)}
                title={isAr ? "تأخير 10 ث" : "-10s"}
                className="w-8 h-8 rounded-lg bg-black/78 hover:bg-white/15 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                title={isAr ? "تقديم 10 ث" : "+10s"}
                className="w-8 h-8 rounded-lg bg-black/78 hover:bg-white/15 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => seekBy(85)}
                title={isAr ? "تخطي الشارة (+85 ث)" : "Skip Intro (+85s)"}
                className="h-8 px-2 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-[10px] font-mono font-bold inline-flex items-center justify-center cursor-pointer"
              >
                {isAr ? "تخطي الشارة" : "+85s"}
              </button>
              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                title={isAr ? "استيراد ترجمة SRT/VTT" : "Import SRT/VTT subtitle"}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                  subtitleUrl
                    ? "bg-amber-500/30 border-amber-400/60 text-amber-200"
                    : "bg-black/78 hover:bg-white/15 border-white/15 text-white"
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
              </button>
              {!phoneMode && (
                <>
                  <button
                    type="button"
                    onClick={handleCaptureFrame}
                    title={isAr ? "لقطة فورية للإطار" : "Instant frame screenshot"}
                    className="w-8 h-8 rounded-lg bg-black/78 hover:bg-white/15 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePiP()}
                    title="Picture-in-Picture"
                    className="w-8 h-8 rounded-lg bg-black/78 hover:bg-white/15 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setDrawerSection(roomItems.length > 0 ? "room" : "import");
                  setShowImporterDrawer(true);
                }}
                className="h-8 px-2.5 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 border border-emerald-300/40 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span className={phoneMode ? "inline" : "hidden sm:inline"}>
                  {isAr ? `حلقات moqtada (${roomItems.length || items.length})` : `Library (${items.length})`}
                </span>
              </button>
            </div>
          </div>

          <div className={phoneMode ? "w-full aspect-video bg-black" : "w-full h-full bg-black"}>
            <video
              ref={videoRef}
              key={playableSrc}
              src={playableSrc}
              controls
              playsInline
              autoPlay
              preload="metadata"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                v.playbackRate = playbackSpeed;
                if (autoSeekOnLoad && initialSeconds > 5 && initialSeconds < v.duration - 10) {
                  v.currentTime = initialSeconds;
                }
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (onProgressTick && v.duration > 0) {
                  onProgressTick(v.currentTime, v.duration);
                }
              }}
              onEnded={() => {
                onEnded?.();
              }}
              className="w-full h-full object-contain bg-black"
            >
              {subtitleUrl && (
                <track
                  kind="subtitles"
                  src={subtitleUrl}
                  srcLang={isAr ? "ar" : "en"}
                  label={subtitleName || (isAr ? "ترجمة مستوردة" : "Subtitle")}
                  default
                />
              )}
            </video>
          </div>
        </div>
      ) : (
        /* moqtada Moderators Library + Local Importer Drawer */
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            setDrawerSection("import");
            void handleFilesSelected(e.dataTransfer.files);
          }}
          className={`w-full ${phoneMode ? "min-h-[380px] max-h-[68dvh]" : "h-full"} overflow-y-auto p-3 sm:p-4 flex flex-col gap-3 transition-colors ${
            isDragging ? "bg-emerald-950/60 ring-2 ring-inset ring-emerald-400" : "bg-[#070A12]"
          }`}
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                <Film className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                  <span>{isAr ? "مشغل moqtada" : "moqtada Player"}</span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-mono">
                    {roomItems.length} {isAr ? "من غرفة المشرفين" : "Server"}
                  </span>
                </h3>
                <p className="text-[10px] text-slate-400 truncate">
                  {isAr
                    ? "اختر حلقة مضافة من غرفة المشرفين للتشغيل الفوري أو استورد من جهازك"
                    : "Play episodes imported from the Moderators Room or import from your device"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void refreshLibrary()}
                title={isAr ? "تحديث الحلقات من غرفة المشرفين" : "Refresh"}
                className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span className="hidden sm:inline">{isAr ? "تحديث" : "Refresh"}</span>
              </button>

              {playableSrc && (
                <button
                  type="button"
                  onClick={() => setShowImporterDrawer(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isAr ? "العودة للفيديو" : "Back to Video"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Primary Switch: Moderators Room Episodes vs Device Import */}
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/55 border border-white/10 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setDrawerSection("room")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  drawerSection === "room"
                    ? "bg-emerald-600 text-white shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {isAr
                    ? `حلقات غرفة المشرفين (${roomItems.length})`
                    : `Moderators Room (${roomItems.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDrawerSection("import")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  drawerSection === "import"
                    ? "bg-sky-600 text-white shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isAr
                    ? `استيراد من جهازك (${localItemsList.length})`
                    : `Import Local (${localItemsList.length})`}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-1 min-w-[160px] max-w-xs">
              <div className="relative flex-1">
                <Search className="w-3 h-3 text-slate-500 absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder={isAr ? "بحث في الحلقات..." : "Search..."}
                  className="w-full bg-black/50 border border-white/10 focus:border-emerald-400 rounded-lg ps-7 pe-2.5 py-1 text-[11px] text-white outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setLinkOnlyCurrentEp((v) => !v)}
                className={`px-2 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                  linkOnlyCurrentEp
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                    : "border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {isAr ? "هذه الحلقة فقط" : "This episode"}
              </button>
            </div>
          </div>

          {/* Section 1: Moderators Room Server Episodes (Instant Play!) */}
          {drawerSection === "room" && (
            <div className="space-y-2 flex-1 min-h-0">
              {displayedItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-black/35 p-6 text-center space-y-2">
                  <Film className="w-7 h-7 text-emerald-400/70 mx-auto" />
                  <p className="text-xs font-bold text-white">
                    {linkOnlyCurrentEp
                      ? isAr
                        ? "لا توجد حلقة مرتبطة مباشرة بهذه الحلقة في غرفة المشرفين بعد"
                        : "No moderators room video linked directly to this episode yet"
                      : isAr
                      ? "لا توجد حلقات مضافة في مشغل moqtada من غرفة المشرفين حتى الآن"
                      : "No episodes added from the Moderators Room yet"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {linkOnlyCurrentEp
                      ? isAr
                        ? "اضغط «هذه الحلقة فقط» لإيقاف الفلتر وعرض كل حلقات غرفة المشرفين، أو استورد ملفاً من جهازك."
                        : "Turn off the episode filter to view all Moderators Room videos or import locally."
                      : isAr
                      ? "يمكن للمشرفين رفع أو استيراد الحلقات من تبويب «مشغّل moqtada» في غرفة المشرفين، أو يمكنك استيراد فيديو من جهازك الآن."
                      : "Moderators can add episodes from the moqtada tab in the Staff Room, or you can import a local video."}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    {linkOnlyCurrentEp && (
                      <button
                        type="button"
                        onClick={() => setLinkOnlyCurrentEp(false)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {isAr ? "عرض كل حلقات غرفة المشرفين" : "Show All"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDrawerSection("import")}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isAr ? "استيراد من جهازك" : "Import from Device"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-1">
                  {displayedItems.map((entry) => {
                    const isCurrent = selectedItem?.id === entry.id;
                    const isMatchedToEpisode = entry.episodeId && entry.episodeId === episodeId;
                    const canDeleteServer = hasMoqtadaServerWriteAccess();
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                          isCurrent
                            ? "bg-emerald-500/20 border-emerald-400/60"
                            : isMatchedToEpisode
                            ? "bg-emerald-500/10 border-emerald-400/40 hover:bg-emerald-500/15"
                            : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItem(entry);
                            setShowImporterDrawer(false);
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <div className="w-8 h-8 rounded-lg bg-emerald-600/25 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                            {isCurrent ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ms-0.5" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">
                              {entry.title}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-emerald-300 font-semibold">
                                {isMatchedToEpisode
                                  ? isAr
                                    ? "مرتبطة بهذه الحلقة"
                                    : "Matched"
                                  : isAr
                                  ? "غرفة المشرفين"
                                  : "Staff Room"}
                              </span>
                              <span>·</span>
                              <span>{formatBytes(entry.sizeBytes)}</span>
                            </div>
                          </div>
                        </button>

                        {canDeleteServer && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem(entry)}
                            aria-label={isAr ? "حذف" : "Delete"}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Section 2: Local Device / Custom Importer */}
          {drawerSection === "import" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-black/50 border border-white/10 text-[10px] font-bold">
                  {(
                    [
                      { id: "file", icon: Upload, label: isAr ? "ملف فيديو" : "File" },
                      { id: "url", icon: Link2, label: isAr ? "رابط مباشر" : "URL" },
                      { id: "batch", icon: FileJson, label: isAr ? "استيراد قائمة" : "Batch" },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setImportTab(tab.id)}
                        className={`px-2.5 py-1.5 rounded-md inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          importTab === tab.id
                            ? "bg-emerald-600 text-white"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-black/50 border border-white/10 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setStorageTarget("local")}
                    className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
                      storageTarget === "local"
                        ? "bg-sky-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                    title={isAr ? "تخزين محلي فوري على جهازك (IndexedDB)" : "Instant device storage (IndexedDB)"}
                  >
                    <Database className="w-3 h-3" />
                    <span>{isAr ? "جهازي" : "Local"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStorageTarget("server")}
                    className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
                      storageTarget === "server"
                        ? "bg-amber-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                    title={
                      isAr
                        ? "تخزين السيرفر (HTTP 206 Range Streaming) — يتطلب صلاحية الإدارة"
                        : "Server disk storage with Range streaming (requires staff login)"
                    }
                  >
                    <Server className="w-3 h-3" />
                    <span>{isAr ? "السيرفر" : "Server"}</span>
                  </button>
                </div>
              </div>

              {importTab === "file" && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="w-full rounded-2xl border-2 border-dashed border-emerald-400/35 hover:border-emerald-400/70 bg-emerald-500/[0.05] hover:bg-emerald-500/[0.1] p-4 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all shrink-0 disabled:opacity-60"
                >
                  <Upload className="w-6 h-6 text-emerald-400" />
                  <div className="text-xs sm:text-sm font-bold text-white">
                    {isUploading
                      ? isAr
                        ? `جاري الاستيراد... ${uploadPct}%`
                        : `Importing... ${uploadPct}%`
                      : isAr
                      ? "اضغط لاختيار فيديو أو اسحبه هنا"
                      : "Click to import or drag & drop video here"}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    MP4 · WebM · MOV · M4V · MKV · OGG
                    {storageTarget === "server"
                      ? isAr
                        ? " · يُحفظ في تخزين السيرفر"
                        : " · Saved on server storage"
                      : isAr
                      ? " · حفظ فوري أوفلاين"
                      : " · Instant offline storage"}
                  </div>
                  {isUploading && (
                    <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden mt-1">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-150"
                        style={{ width: `${uploadPct}%` }}
                      />
                    </div>
                  )}
                </button>
              )}

              {importTab === "url" && (
                <form onSubmit={handleImportUrl} className="space-y-2 shrink-0">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={urlTitleInput}
                      onChange={(e) => setUrlTitleInput(e.target.value)}
                      placeholder={isAr ? "اسم الفيديو (اختياري)" : "Title (optional)"}
                      className="bg-black/60 border border-white/15 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com/episode.mp4"
                      className="sm:col-span-2 bg-black/60 border border-white/15 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isAr ? "استيراد وتشغيل الرابط" : "Import & Play URL"}</span>
                  </button>
                </form>
              )}

              {importTab === "batch" && (
                <div className="space-y-2 shrink-0">
                  <textarea
                    dir="ltr"
                    rows={3}
                    value={batchText}
                    onChange={(e) => setBatchText(e.target.value)}
                    placeholder={`Episode 1 | https://.../ep1.mp4\nEpisode 2 | https://.../ep2.mp4\n(or paste JSON array / M3U playlist)`}
                    className="w-full bg-black/60 border border-white/15 focus:border-emerald-400 rounded-xl px-3 py-2 text-[11px] text-white font-mono outline-none resize-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleBatchImport()}
                      disabled={isUploading}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isAr ? "استيراد القائمة الآن" : "Import Playlist"}
                    </button>
                    <button
                      type="button"
                      onClick={() => batchInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
                    >
                      {isAr ? "ملف M3U/JSON" : "Load File"}
                    </button>
                  </div>
                </div>
              )}

              {displayedItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pb-1">
                  {displayedItems.map((entry) => {
                    const isCurrent = selectedItem?.id === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-xl border p-2 flex items-center justify-between gap-2 transition-colors ${
                          isCurrent
                            ? "bg-emerald-500/15 border-emerald-400/50"
                            : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItem(entry);
                            setShowImporterDrawer(false);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <div className="w-7 h-7 rounded-lg bg-sky-600/25 text-sky-300 flex items-center justify-center shrink-0">
                            {isCurrent ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current ms-0.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white truncate">
                              {entry.title}
                            </div>
                            <div className="text-[9px] font-mono text-slate-400 flex items-center gap-1.5">
                              <span className="text-sky-300">
                                {entry.sourceType === "local" ? "LOCAL" : "URL"}
                              </span>
                              <span>·</span>
                              <span>{formatBytes(entry.sizeBytes)}</span>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDeleteItem(entry)}
                          aria-label={isAr ? "حذف" : "Delete"}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
