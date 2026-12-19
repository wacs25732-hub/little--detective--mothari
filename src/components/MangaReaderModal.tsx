import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Columns2,
  Square,
  ScrollText,
  Upload,
  ArrowLeftRight,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ConanCharacter, ImageLibraryItem } from '../types';
import { Language } from '../lib/i18n';
import { resolveImageKey } from '../utils';
import {
  MangaChapter,
  MangaPage,
  MangaPanelItem,
  loadMangaProgress,
  saveMangaProgress,
} from '../lib/mangaChapters';

type PaperTheme = 'white' | 'sepia' | 'dark';
type ReaderLayout = 'single' | 'spread' | 'vertical';

interface MangaReaderModalProps {
  open: boolean;
  onClose: () => void;
  chapter: MangaChapter | null;
  allChapters: MangaChapter[];
  onSelectChapter: (chapter: MangaChapter) => void;
  onUploadLocalChapter: (files: FileList) => void;
  characters: ConanCharacter[];
  imageLibrary: ImageLibraryItem[];
  language: Language;
  phoneMode: boolean;
}

const MIN_ZOOM = 75;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

export default function MangaReaderModal({
  open,
  onClose,
  chapter,
  allChapters,
  onSelectChapter,
  onUploadLocalChapter,
  characters,
  imageLibrary,
  language,
  phoneMode,
}: MangaReaderModalProps) {
  const isAr = language === 'ar';
  const [pageIndex, setPageIndex] = useState(0);
  const [flipDir, setFlipDir] = useState<'next' | 'prev'>('next');
  const [flipSeq, setFlipSeq] = useState(0);
  const [paperTheme, setPaperTheme] = useState<PaperTheme>('sepia');
  const [readerLayout, setReaderLayout] = useState<ReaderLayout>(phoneMode ? 'single' : 'single');
  const [mangaRtl, setMangaRtl] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const [isPinching, setIsPinching] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showChapterPicker, setShowChapterPicker] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const wasPinchingRef = useRef(false);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(100);
  const panStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const clampZoom = (val: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(val)));

  const clampPan = (x: number, y: number, currentZoom: number) => {
    if (currentZoom <= 100) return { x: 0, y: 0 };
    const rect = stageRef.current?.getBoundingClientRect();
    const maxX = Math.max(120, ((rect?.width ?? 600) * (currentZoom / 100 - 1)) * 0.65);
    const maxY = Math.max(140, ((rect?.height ?? 600) * (currentZoom / 100 - 1)) * 0.65);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = clampZoom(nextZoom);
    setZoom(clamped);
    if (clamped <= 100) {
      setPan({ x: 0, y: 0 });
    } else {
      setPan((prev) => clampPan(prev.x, prev.y, clamped));
    }
  };

  const handleZoomIn = () => applyZoom(zoomRef.current + ZOOM_STEP);
  const handleZoomOut = () => applyZoom(zoomRef.current - ZOOM_STEP);
  const handleResetZoom = () => {
    setZoom(100);
    setPan({ x: 0, y: 0 });
  };

  // Sync saved reading progress whenever chapter opens
  useEffect(() => {
    if (!open || !chapter) return;
    const saved = loadMangaProgress()[chapter.id] ?? 0;
    const clamped = Math.max(0, Math.min(chapter.pages.length - 1, saved));
    setPageIndex(clamped);
    setFlipSeq((s) => s + 1);
    setZoom(100);
    setPan({ x: 0, y: 0 });
  }, [open, chapter]);

  // Body scroll lock & hide site footer while reader is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.dispatchEvent(new CustomEvent('quiz-modal-visibility', { detail: true }));
    return () => {
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(new CustomEvent('quiz-modal-visibility', { detail: false }));
    };
  }, [open]);

  // Save reading progress
  useEffect(() => {
    if (!open || !chapter) return;
    saveMangaProgress(chapter.id, pageIndex);
  }, [open, chapter, pageIndex]);

  const effectiveLayout: ReaderLayout = phoneMode && readerLayout === 'spread' ? 'single' : readerLayout;
  const stepSize = effectiveLayout === 'spread' ? 2 : 1;
  const totalPages = chapter?.pages.length ?? 0;

  const goNext = () => {
    if (!chapter || totalPages === 0) return;
    const next = Math.min(totalPages - 1, pageIndex + stepSize);
    if (next !== pageIndex) {
      setFlipDir('next');
      setFlipSeq((s) => s + 1);
      setPageIndex(next);
      setPan({ x: 0, y: 0 });
    }
  };

  const goPrev = () => {
    if (!chapter || totalPages === 0) return;
    const prev = Math.max(0, pageIndex - stepSize);
    if (prev !== pageIndex) {
      setFlipDir('prev');
      setFlipSeq((s) => s + 1);
      setPageIndex(prev);
      setPan({ x: 0, y: 0 });
    }
  };

  const jumpToPage = (target: number) => {
    if (!chapter || totalPages === 0) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, target));
    if (clamped !== pageIndex) {
      setFlipDir(clamped > pageIndex ? 'next' : 'prev');
      setFlipSeq((s) => s + 1);
      setPageIndex(clamped);
      setPan({ x: 0, y: 0 });
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showChapterPicker) {
          setShowChapterPicker(false);
        } else {
          onClose();
        }
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
        return;
      }
      if (effectiveLayout === 'vertical') return;
      if (e.key === 'ArrowLeft') {
        if (mangaRtl) goNext();
        else goPrev();
      } else if (e.key === 'ArrowRight') {
        if (mangaRtl) goPrev();
        else goNext();
      } else if (e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Non-passive pinch & Ctrl+wheel zoom handler so the browser never hijacks pinch-to-zoom
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;

    const getTouchDistance = (touches: TouchList) => {
      if (touches.length < 2) return 0;
      return Math.hypot(
        touches[1].clientX - touches[0].clientX,
        touches[1].clientY - touches[0].clientY
      );
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        wasPinchingRef.current = true;
        setIsPinching(true);
        pinchStartDistRef.current = getTouchDistance(e.touches);
        pinchStartZoomRef.current = zoomRef.current;
        panStartRef.current = null;
        touchStartXRef.current = null;
        touchStartYRef.current = null;
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        touchStartXRef.current = t.clientX;
        touchStartYRef.current = t.clientY;
        if (zoomRef.current > 100) {
          panStartRef.current = {
            x: t.clientX,
            y: t.clientY,
            originX: panRef.current.x,
            originY: panRef.current.y,
          };
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDistRef.current) {
        e.preventDefault();
        const dist = getTouchDistance(e.touches);
        if (dist > 0) {
          const ratio = dist / pinchStartDistRef.current;
          const nextZoom = clampZoom(pinchStartZoomRef.current * ratio);
          setZoom(nextZoom);
          if (nextZoom <= 100) {
            setPan({ x: 0, y: 0 });
          } else {
            setPan((prev) => clampPan(prev.x, prev.y, nextZoom));
          }
        }
      } else if (e.touches.length === 1 && panStartRef.current && zoomRef.current > 100) {
        // Allow vertical scroll in vertical mode only when near base zoom; otherwise pan smoothly
        if (effectiveLayout !== 'vertical') {
          e.preventDefault();
        }
        const t = e.touches[0];
        const nextX = panStartRef.current.originX + (t.clientX - panStartRef.current.x);
        const nextY = panStartRef.current.originY + (t.clientY - panStartRef.current.y);
        setPan(clampPan(nextX, nextY, zoomRef.current));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartDistRef.current = null;
        setIsPinching(false);
      }
      if (e.touches.length === 0) {
        panStartRef.current = null;
        // Double-tap toggles 100% <-> 200% for quick panel inspection
        if (!wasPinchingRef.current && touchStartXRef.current !== null && touchStartYRef.current !== null) {
          const endT = e.changedTouches[0];
          const moved =
            endT
              ? Math.hypot(endT.clientX - touchStartXRef.current, endT.clientY - touchStartYRef.current)
              : 0;
          if (moved < 14) {
            const now = Date.now();
            if (now - lastTapRef.current < 280) {
              lastTapRef.current = 0;
              if (zoomRef.current > 105) {
                handleResetZoom();
              } else {
                applyZoom(200);
              }
              touchStartXRef.current = null;
              touchStartYRef.current = null;
              return;
            }
            lastTapRef.current = now;
          }
        }
        // Reset pinch guard once all fingers lift
        if (wasPinchingRef.current) {
          wasPinchingRef.current = false;
          touchStartXRef.current = null;
          touchStartYRef.current = null;
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 15 : -15;
        applyZoom(zoomRef.current + delta);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [open, effectiveLayout]);

  // Fullscreen sync
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        void rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen API
    }
  };

  const charPortraitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of characters) {
      const resolved = resolveImageKey(c.portraitImage, imageLibrary);
      if (resolved) {
        map.set(c.id.toLowerCase(), resolved);
        const enFirst = c.nameEn.toLowerCase().split(/\s+/)[0];
        if (enFirst) map.set(enFirst, resolved);
        if (c.nameEn.toLowerCase().includes('haibara')) map.set('haibara', resolved);
        if (c.nameEn.toLowerCase().includes('conan')) map.set('conan', resolved);
        if (c.nameEn.toLowerCase().includes('ran')) map.set('ran', resolved);
        if (c.nameEn.toLowerCase().includes('kogoro')) map.set('kogoro', resolved);
        if (c.nameEn.toLowerCase().includes('agasa')) map.set('agasa', resolved);
        if (c.nameEn.toLowerCase().includes('akai')) map.set('akai', resolved);
        if (c.nameEn.toLowerCase().includes('amuro')) map.set('amuro', resolved);
        if (c.nameEn.toLowerCase().includes('gin')) map.set('gin', resolved);
        if (c.nameEn.toLowerCase().includes('vermouth')) map.set('vermouth', resolved);
        if (c.nameEn.toLowerCase().includes('megure')) map.set('megure', resolved);
        if (c.nameEn.toLowerCase().includes('jodie')) map.set('jodie', resolved);
      }
    }
    return map;
  }, [characters, imageLibrary]);

  if (!open || !chapter || typeof document === 'undefined') return null;

  const themeClasses =
    paperTheme === 'white'
      ? {
          sheet: 'bg-[#f8f9fb] text-[#111827] border-[#111827]',
          panel: 'bg-white border-[#111827]',
          narration: 'bg-[#111827] text-white',
          bubble: 'bg-white border-[#111827] text-[#111827]',
          muted: 'text-[#475569]',
          halftone: 'manga-halftone',
        }
      : paperTheme === 'sepia'
      ? {
          sheet: 'bg-[#f3e9d2] text-[#1f1912] border-[#2d2419]',
          panel: 'bg-[#fbf4e4] border-[#2d2419]',
          narration: 'bg-[#2d2419] text-[#fbf4e4]',
          bubble: 'bg-[#fffaf0] border-[#2d2419] text-[#1f1912]',
          muted: 'text-[#5b4c3a]',
          halftone: 'manga-halftone',
        }
      : {
          sheet: 'bg-[#0f131d] text-[#f1f5f9] border-white/30',
          panel: 'bg-[#161c2b] border-white/25',
          narration: 'bg-red-700 text-white',
          bubble: 'bg-[#090d16] border-white/35 text-slate-100',
          muted: 'text-slate-400',
          halftone: 'manga-halftone-dark',
        };

  const renderPanelBlock = (panel: MangaPanelItem, idx: number, tall = false) => {
    const portrait = panel.characterId
      ? charPortraitMap.get(panel.characterId.toLowerCase()) || ''
      : '';
    return (
      <div
        key={idx}
        className={`relative border-[2.5px] overflow-hidden flex flex-col justify-between p-3 sm:p-4 ${
          themeClasses.panel
        } ${tall ? 'min-h-[210px] sm:min-h-[250px]' : 'min-h-[140px] sm:min-h-[168px]'}`}
      >
        {/* Subtle Halftone Background */}
        <div className={`absolute inset-0 opacity-45 pointer-events-none ${themeClasses.halftone}`} />

        {/* Portrait Artwork in Monochrome Manga Ink Style */}
        {portrait && (
          <img
            src={portrait}
            alt={isAr ? panel.speakerAr || '' : panel.speakerEn || ''}
            referrerPolicy="no-referrer"
            className={`absolute bottom-0 ${
              idx % 2 === 0 ? 'end-0' : 'start-0'
            } h-[88%] max-w-[52%] object-cover object-top pointer-events-none select-none transition-all ${
              paperTheme === 'dark'
                ? 'grayscale contrast-125 opacity-35'
                : 'grayscale contrast-125 brightness-105 opacity-35 mix-blend-multiply'
            }`}
          />
        )}

        {/* SFX Sound Effect Burst */}
        {panel.sfx && (
          <span
            className={`relative z-10 self-end text-lg sm:text-2xl font-black italic tracking-tighter rotate-[-8deg] select-none px-1 ${
              paperTheme === 'dark' ? 'text-red-400' : 'text-[#b91c1c]'
            }`}
          >
            {panel.sfx}
          </span>
        )}

        {/* Narration Box */}
        {(panel.narrationAr || panel.narrationEn) && (
          <div
            className={`relative z-10 px-2.5 py-1.5 text-[11px] sm:text-xs font-bold leading-snug max-w-[92%] shadow ${themeClasses.narration}`}
          >
            {isAr ? panel.narrationAr || panel.narrationEn : panel.narrationEn || panel.narrationAr}
          </div>
        )}

        {/* Speech Bubble */}
        {(panel.dialogueAr || panel.dialogueEn) && (
          <div
            className={`relative z-10 mt-auto max-w-[88%] rounded-2xl border-2 px-3 py-2 shadow-md ${themeClasses.bubble}`}
          >
            {(panel.speakerAr || panel.speakerEn) && (
              <div className="text-[10px] font-mono font-bold text-red-500 mb-0.5">
                {isAr ? panel.speakerAr || panel.speakerEn : panel.speakerEn || panel.speakerAr}
              </div>
            )}
            <p className="text-xs sm:text-sm font-bold leading-snug">
              {isAr ? panel.dialogueAr || panel.dialogueEn : panel.dialogueEn || panel.dialogueAr}
            </p>
          </div>
        )}
      </div>
    );
  };

  const renderPage = (page: MangaPage) => {
    // Real Uploaded Manga Image Page
    if (page.layout === 'image' && page.imageUrl) {
      return (
        <div
          className={`relative w-full h-full border-[3px] shadow-2xl overflow-hidden flex items-center justify-center ${themeClasses.sheet}`}
        >
          <img
            src={page.imageUrl}
            alt={`Page ${page.pageNumber}`}
            className="w-full h-full object-contain select-none"
            draggable={false}
          />
          <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono font-bold">
            {page.pageNumber} / {totalPages}
          </span>
        </div>
      );
    }

    const coverPortrait = chapter.coverCharacterId
      ? charPortraitMap.get(chapter.coverCharacterId.toLowerCase()) || ''
      : '';

    return (
      <div
        className={`relative w-full min-h-[470px] sm:min-h-[580px] border-[3px] p-3.5 sm:p-5 flex flex-col justify-between shadow-2xl overflow-hidden ${themeClasses.sheet}`}
      >
        {/* Top Page Header Strip */}
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b-2 border-current/20 text-[10px] font-mono font-bold">
          <span>{chapter.fileNumber}</span>
          <span className="truncate">{isAr ? chapter.titleAr : chapter.titleEn}</span>
          <span>
            {page.pageNumber}/{totalPages}
          </span>
        </div>

        {/* Cover Page */}
        {page.layout === 'cover' && (
          <div className="relative flex-1 flex flex-col justify-between border-[3px] border-current/85 p-4 sm:p-6 overflow-hidden">
            <div className={`absolute inset-0 opacity-60 pointer-events-none ${themeClasses.halftone}`} />
            {coverPortrait && (
              <img
                src={coverPortrait}
                alt={chapter.titleEn}
                referrerPolicy="no-referrer"
                className={`absolute inset-y-0 end-0 w-[68%] object-cover object-top pointer-events-none select-none ${
                  paperTheme === 'dark'
                    ? 'grayscale contrast-125 opacity-45'
                    : 'grayscale contrast-125 opacity-45 mix-blend-multiply'
                }`}
              />
            )}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span
                className="px-2.5 py-1 text-[11px] font-mono font-bold text-white"
                style={{ backgroundColor: chapter.accentColor }}
              >
                {chapter.fileNumber} · VOL.{chapter.volume}
              </span>
              <span className="text-[11px] font-mono font-bold">{chapter.year}</span>
            </div>

            <div className="relative z-10 my-auto py-8 max-w-[82%]">
              <div className="text-[11px] font-mono font-bold text-red-500 mb-1.5">
                {isAr ? chapter.arcAr : chapter.arcEn}
              </div>
              <h2 className="text-2xl sm:text-4xl font-black leading-tight">
                {isAr ? page.titleAr || chapter.titleAr : page.titleEn || chapter.titleEn}
              </h2>
              <p className={`text-xs sm:text-sm font-bold mt-3 leading-relaxed ${themeClasses.muted}`}>
                {isAr ? page.captionAr || chapter.subtitleAr : page.captionEn || chapter.subtitleEn}
              </p>
            </div>

            {page.clueTagAr && (
              <div className="relative z-10 flex items-center justify-between text-[11px] font-mono font-bold border-t-2 border-current/25 pt-2.5">
                <span>{isAr ? page.clueTagAr : page.clueTagEn}</span>
                <span>{isAr ? 'اقلب الصفحة ←' : 'Flip Page →'}</span>
              </div>
            )}
          </div>
        )}

        {/* Split 2-Panel Layout */}
        {page.layout === 'split' && (
          <div className="flex-1 flex flex-col gap-3">
            {(page.panels || []).map((panel, idx) => renderPanelBlock(panel, idx, true))}
          </div>
        )}

        {/* Triple 3-Panel Layout */}
        {page.layout === 'triple' && (
          <div className="flex-1 flex flex-col gap-2.5">
            {page.panels?.[0] && renderPanelBlock(page.panels[0], 0, false)}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
              {page.panels?.[1] && renderPanelBlock(page.panels[1], 1, false)}
              {page.panels?.[2] && renderPanelBlock(page.panels[2], 2, false)}
            </div>
            {(page.clueTagAr || page.clueTagEn) && (
              <div className="px-3 py-1.5 border-2 border-dashed border-red-500/70 bg-red-500/10 text-red-500 text-[11px] font-mono font-bold text-center">
                {isAr ? page.clueTagAr : page.clueTagEn}
              </div>
            )}
          </div>
        )}

        {/* Full Dramatic Reveal Page */}
        {page.layout === 'reveal' && (
          <div className="flex-1 flex flex-col gap-3">
            {(page.titleAr || page.titleEn) && (
              <div className="px-3 py-2 text-center border-y-2 border-current bg-red-600 text-white">
                <h3 className="text-sm sm:text-base font-black">
                  {isAr ? page.titleAr : page.titleEn}
                </h3>
              </div>
            )}
            <div className="flex-1 flex flex-col">
              {page.panels?.[0] && renderPanelBlock(page.panels[0], 0, true)}
            </div>
          </div>
        )}

        {/* Climax / End of Chapter Page */}
        {page.layout === 'climax' && (
          <div className="relative flex-1 flex flex-col items-center justify-center text-center border-[3px] border-current/85 p-6 gap-4">
            <div className={`absolute inset-0 opacity-45 pointer-events-none ${themeClasses.halftone}`} />
            <span className="relative z-10 px-3 py-1 bg-red-600 text-white text-[11px] font-mono font-bold">
              {chapter.fileNumber} — END
            </span>
            <h3 className="relative z-10 text-xl sm:text-2xl font-black leading-snug max-w-md">
              {isAr ? page.titleAr : page.titleEn}
            </h3>
            <p className={`relative z-10 text-xs sm:text-sm font-bold max-w-sm ${themeClasses.muted}`}>
              {isAr ? page.captionAr : page.captionEn}
            </p>
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => jumpToPage(0)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'إعادة القراءة' : 'Read Again'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowChapterPicker(true)}
                className="px-4 py-2 rounded-xl border-2 border-current text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-80"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{isAr ? 'اختيار فصل آخر' : 'Choose Chapter'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Bottom Page Number Strip */}
        <div className="flex items-center justify-between pt-2 mt-2 border-t border-current/15 text-[10px] font-mono font-bold opacity-70">
          <span>MOTHARI MANGA READER</span>
          <span>
            {isAr ? `صفحة ${page.pageNumber}` : `Page ${page.pageNumber}`}
          </span>
        </div>
      </div>
    );
  };

  const progressPct =
    totalPages > 1 ? Math.round((pageIndex / (totalPages - 1)) * 100) : 100;

  const firstPage = chapter.pages[pageIndex];
  const secondPage =
    effectiveLayout === 'spread' && pageIndex + 1 < totalPages
      ? chapter.pages[pageIndex + 1]
      : null;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (
      effectiveLayout === 'vertical' ||
      wasPinchingRef.current ||
      zoomRef.current > 105 ||
      touchStartXRef.current === null
    ) {
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      return;
    }
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current ?? 0;
    const dx = endX - touchStartXRef.current;
    const dy = endY - (touchStartYRef.current ?? endY);
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (Math.abs(dx) < 46 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
    if (dx < 0) {
      if (mangaRtl) goPrev();
      else goNext();
    } else {
      if (mangaRtl) goNext();
      else goPrev();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || zoomRef.current <= 100) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input')) return;
    setIsDraggingPan(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: panRef.current.x,
      originY: panRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingPan || !panStartRef.current || e.pointerType !== 'mouse') return;
    const nextX = panStartRef.current.originX + (e.clientX - panStartRef.current.x);
    const nextY = panStartRef.current.originY + (e.clientY - panStartRef.current.y);
    setPan(clampPan(nextX, nextY, zoomRef.current));
  };

  const handlePointerUp = () => {
    if (isDraggingPan) {
      setIsDraggingPan(false);
      panStartRef.current = null;
    }
  };

  const handleDoubleClickStage = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input')) return;
    if (zoomRef.current > 105) {
      handleResetZoom();
    } else {
      applyZoom(200);
    }
  };

  const isZoomed = zoom > 100;

  const content = (
    <div
      ref={rootRef}
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[205] bg-[#06080d]/98 backdrop-blur-md flex flex-col overflow-hidden"
    >
      {/* Hidden local file input for uploading real manga pages */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadLocalChapter(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Reader Bar */}
      <header className="px-3 sm:px-5 py-2.5 bg-[#0A0E17]/95 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق القارئ' : 'Close reader'}
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowChapterPicker((v) => !v)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-start min-w-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-red-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate max-w-[140px] sm:max-w-[240px]">
                {isAr ? chapter.titleAr : chapter.titleEn}
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                {chapter.fileNumber} · {pageIndex + 1}/{totalPages}
              </div>
            </div>
          </button>
        </div>

        {/* Center/Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Paper Theme Pills */}
          <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10">
            {(
              [
                { key: 'white', bg: 'bg-[#f8f9fb]', label: isAr ? 'أبيض' : 'Light' },
                { key: 'sepia', bg: 'bg-[#ebd9b4]', label: isAr ? 'سيبيا' : 'Sepia' },
                { key: 'dark', bg: 'bg-[#121726]', label: isAr ? 'ليلي' : 'Dark' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                title={opt.label}
                onClick={() => setPaperTheme(opt.key)}
                className={`w-6 h-6 rounded-lg border-2 cursor-pointer transition-transform ${opt.bg} ${
                  paperTheme === opt.key ? 'border-red-500 scale-110' : 'border-white/25'
                }`}
              />
            ))}
          </div>

          {/* Layout Mode Switch */}
          <button
            type="button"
            onClick={() =>
              setReaderLayout((prev) =>
                phoneMode
                  ? prev === 'single'
                    ? 'vertical'
                    : 'single'
                  : prev === 'single'
                  ? 'spread'
                  : prev === 'spread'
                  ? 'vertical'
                  : 'single'
              )
            }
            title={
              effectiveLayout === 'single'
                ? isAr
                  ? 'صفحة واحدة'
                  : 'Single Page'
                : effectiveLayout === 'spread'
                ? isAr
                  ? 'صفحتان (كتاب)'
                  : 'Two-Page Spread'
                : isAr
                ? 'تمرير عمودي'
                : 'Vertical Scroll'
            }
            className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            {effectiveLayout === 'single' ? (
              <Square className="w-4 h-4" />
            ) : effectiveLayout === 'spread' ? (
              <Columns2 className="w-4 h-4 text-amber-300" />
            ) : (
              <ScrollText className="w-4 h-4 text-emerald-300" />
            )}
          </button>

          {/* Direction RTL/LTR Toggle */}
          <button
            type="button"
            onClick={() => setMangaRtl((v) => !v)}
            title={mangaRtl ? (isAr ? 'اتجاه ياباني (يمين→يسار)' : 'Manga RTL') : 'LTR'}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-mono font-bold text-slate-200 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-red-400" />
            <span>{mangaRtl ? 'RTL' : 'LTR'}</span>
          </button>

          {/* Upload Local Chapter Pages */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={isAr ? 'فتح صور فصل من جهازك' : 'Open local chapter images'}
            className="w-9 h-9 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-300 flex items-center justify-center cursor-pointer"
          >
            <Upload className="w-4 h-4" />
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isAr ? 'ملء الشاشة' : 'Fullscreen'}
            className="hidden sm:flex w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 items-center justify-center cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Optional Chapter Drawer */}
      {showChapterPicker && (
        <div
          className="bg-[#0C111E] border-b border-white/12 px-4 py-3 flex items-center gap-2 overflow-x-auto hide-scrollbar shrink-0"
        >
          {allChapters.map((ch) => {
            const active = ch.id === chapter.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  onSelectChapter(ch);
                  setShowChapterPicker(false);
                }}
                className={`flex-none px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-red-600 border-red-400 text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                <span className="font-mono text-[10px] opacity-85">{ch.fileNumber}</span>
                <span>{isAr ? ch.titleAr : ch.titleEn}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-none px-3 py-2 rounded-xl border border-dashed border-amber-400/50 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-amber-500/10"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isAr ? 'رفع فصل' : 'Upload'}</span>
          </button>
        </div>
      )}

      {/* Main Reader Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        {/* Floating Explicit Zoom In / Out / Reset Control Pill */}
        <div
          className="absolute top-3 end-3 z-30 flex items-center gap-1 p-1 rounded-2xl bg-[#0A0E17]/88 border border-white/15 backdrop-blur-md shadow-xl"
          role="group"
          aria-label={isAr ? 'أدوات التكبير والتصغير' : 'Zoom controls'}
        >
          <button
            type="button"
            disabled={zoom <= MIN_ZOOM}
            onClick={handleZoomOut}
            aria-label={isAr ? 'تصغير الصفحة' : 'Zoom out'}
            title={isAr ? 'تصغير (-)' : 'Zoom out (-)'}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleResetZoom}
            title={isAr ? 'إعادة ضبط التكبير إلى 100% (0)' : 'Reset zoom to 100% (0)'}
            aria-label={isAr ? `مستوى التكبير ${zoom}% — اضغط لإعادة الضبط` : `Zoom level ${zoom}% — click to reset`}
            className={`px-2.5 h-8 rounded-xl border text-[11px] font-mono font-bold tabular-nums cursor-pointer transition-colors ${
              zoom !== 100
                ? 'bg-red-600/25 border-red-400/50 text-red-200 hover:bg-red-600/35'
                : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/[0.1]'
            }`}
          >
            {zoom}%
          </button>

          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={handleZoomIn}
            aria-label={isAr ? 'تكبير الصفحة' : 'Zoom in'}
            title={isAr ? 'تكبير (+)' : 'Zoom in (+)'}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {(zoom !== 100 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={handleResetZoom}
              aria-label={isAr ? 'إعادة العرض الأصلي' : 'Reset zoom and position'}
              title={isAr ? 'إعادة العرض الأصلي' : 'Reset view'}
              className="w-8 h-8 rounded-xl bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/40 text-amber-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Pan/Zoom Viewport */}
        <div
          ref={stageRef}
          className={`relative flex-1 overflow-auto flex justify-center p-3 sm:p-6 overscroll-contain ${
            isZoomed
              ? isDraggingPan
                ? 'cursor-grabbing select-none'
                : 'cursor-grab'
              : ''
          }`}
          style={{
            touchAction:
              isZoomed && effectiveLayout !== 'vertical' ? 'none' : 'pan-y',
          }}
          onTouchEnd={handleTouchEnd}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onDoubleClick={handleDoubleClickStage}
        >
          {effectiveLayout === 'vertical' ? (
            <div
              className={`w-full space-y-5 pb-10 mx-auto ${
                isPinching || isDraggingPan ? '' : 'transition-transform duration-150 ease-out'
              }`}
              style={{
                maxWidth: '720px',
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom / 100})`,
                transformOrigin: 'top center',
              }}
            >
              {chapter.pages.map((p) => (
                <div key={p.pageNumber}>{renderPage(p)}</div>
              ))}
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              {/* Desktop Side Flip Buttons */}
              <button
                type="button"
                onClick={mangaRtl ? goNext : goPrev}
                aria-label={isAr ? 'تقليب' : 'Flip'}
                className="hidden md:flex absolute start-2 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/55 hover:bg-red-600/85 border border-white/15 text-white items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={mangaRtl ? goPrev : goNext}
                aria-label={isAr ? 'تقليب' : 'Flip'}
                className="hidden md:flex absolute end-2 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/55 hover:bg-red-600/85 border border-white/15 text-white items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>

              {/* GPU Zoom & Pan Wrapper (decoupled from 3D flip animation) */}
              <div
                className={`w-full flex items-center justify-center will-change-transform ${
                  isPinching || isDraggingPan ? '' : 'transition-transform duration-150 ease-out'
                }`}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom / 100})`,
                  transformOrigin: 'center center',
                }}
              >
                {/* 3D Animated Book Container */}
                <div
                  key={`${chapter.id}-${pageIndex}-${flipSeq}`}
                  className={`relative w-full mx-auto ${
                    flipDir === 'next' ? 'manga-flip-next' : 'manga-flip-prev'
                  } ${
                    effectiveLayout === 'spread'
                      ? 'max-w-[980px] grid grid-cols-2 gap-0'
                      : 'max-w-[520px]'
                  }`}
                  style={{
                    transformOrigin: flipDir === 'next' ? 'right center' : 'left center',
                  }}
                >
                  {/* Tap zones active only when not zoomed in for panel inspection */}
                  {zoom <= 105 && (
                    <>
                      <div
                        onClick={() => (mangaRtl ? goPrev() : goNext())}
                        className="hidden sm:block absolute inset-y-0 end-0 w-[22%] z-20 cursor-pointer"
                        aria-hidden="true"
                      />
                      <div
                        onClick={() => (mangaRtl ? goNext() : goPrev())}
                        className="hidden sm:block absolute inset-y-0 start-0 w-[22%] z-20 cursor-pointer"
                        aria-hidden="true"
                      />
                    </>
                  )}

                  {effectiveLayout === 'spread' && secondPage ? (
                    <>
                      <div className="relative">
                        {renderPage(mangaRtl ? secondPage : firstPage)}
                      </div>
                      <div className="relative">
                        {renderPage(mangaRtl ? firstPage : secondPage)}
                      </div>
                      <div className="manga-spine-shadow pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 z-10" />
                    </>
                  ) : (
                    firstPage && renderPage(firstPage)
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Scrubber & Mobile Controls */}
      <footer className="px-3 sm:px-5 py-2.5 bg-[#0A0E17]/95 border-t border-white/10 shrink-0 pb-safe space-y-2">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={goPrev}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0 inline-flex items-center gap-1"
          >
            {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            <span className="hidden sm:inline">{isAr ? 'السابق' : 'Prev'}</span>
          </button>

          <div className="flex-1 flex items-center gap-2.5 min-w-0">
            <input
              type="range"
              min={0}
              max={Math.max(0, totalPages - 1)}
              step={1}
              value={pageIndex}
              onChange={(e) => jumpToPage(Number(e.target.value))}
              className="w-full h-1.5 rounded-lg appearance-none bg-white/15 accent-red-500 cursor-pointer"
            />
            <span className="text-[11px] font-mono font-bold text-red-400 tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>

          <button
            type="button"
            disabled={pageIndex >= totalPages - 1}
            onClick={goNext}
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0 inline-flex items-center gap-1"
          >
            <span className="hidden sm:inline">{isAr ? 'التالي' : 'Next'}</span>
            {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile Paper Theme & Zoom Row */}
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            {(
              [
                { key: 'white', bg: 'bg-[#f8f9fb]' },
                { key: 'sepia', bg: 'bg-[#ebd9b4]' },
                { key: 'dark', bg: 'bg-[#121726]' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPaperTheme(opt.key)}
                className={`sm:hidden w-6 h-6 rounded-md border-2 cursor-pointer ${opt.bg} ${
                  paperTheme === opt.key ? 'border-red-500' : 'border-white/25'
                }`}
              />
            ))}
            <span className="hidden sm:inline-flex items-center gap-1 text-slate-400 font-mono">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>
                {isAr
                  ? 'اسحب للتقليب · اقرص أو اضغط مرتين للتكبير · +/- للتحكم'
                  : 'Swipe to flip · Pinch or double-tap to zoom · +/- keys'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={zoom <= MIN_ZOOM}
              onClick={handleZoomOut}
              aria-label={isAr ? 'تصغير' : 'Zoom out'}
              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              aria-label={isAr ? 'إعادة ضبط التكبير' : 'Reset zoom'}
              className={`px-2.5 h-8 rounded-lg border text-[11px] font-mono font-bold tabular-nums cursor-pointer transition-colors ${
                zoom !== 100
                  ? 'bg-red-600/20 border-red-400/45 text-red-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-200'
              }`}
            >
              {zoom}%
            </button>
            <button
              type="button"
              disabled={zoom >= MAX_ZOOM}
              onClick={handleZoomIn}
              aria-label={isAr ? 'تكبير' : 'Zoom in'}
              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );

  return createPortal(content, document.body);
}
