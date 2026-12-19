import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Upload, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { ConanCharacter, ImageLibraryItem } from '../types';
import { Language } from '../lib/i18n';
import { resolveImageKey } from '../utils';
import {
  CONAN_MANGA_CHAPTERS,
  MangaChapter,
  loadMangaProgress,
} from '../lib/mangaChapters';
import TiltCard from './TiltCard';
import MangaReaderModal from './MangaReaderModal';

interface MangaShelfSectionProps {
  characters: ConanCharacter[];
  imageLibrary: ImageLibraryItem[];
  language: Language;
  phoneMode: boolean;
}

export default function MangaShelfSection({
  characters,
  imageLibrary,
  language,
  phoneMode,
}: MangaShelfSectionProps) {
  const isAr = language === 'ar';
  const [userChapters, setUserChapters] = useState<MangaChapter[]>([]);
  const [activeChapter, setActiveChapter] = useState<MangaChapter | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const allChapters = useMemo(
    () => [...userChapters, ...CONAN_MANGA_CHAPTERS],
    [userChapters]
  );

  const progressMap = useMemo(() => {
    void readerOpen;
    return loadMangaProgress();
  }, [readerOpen]);

  const portraitById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of characters) {
      const resolved = resolveImageKey(c.portraitImage, imageLibrary);
      if (!resolved) continue;
      map.set(c.id.toLowerCase(), resolved);
      const lower = c.nameEn.toLowerCase();
      if (lower.includes('conan')) map.set('conan', resolved);
      if (lower.includes('haibara')) map.set('haibara', resolved);
      if (lower.includes('vermouth')) map.set('vermouth', resolved);
      if (lower.includes('akai')) map.set('akai', resolved);
    }
    return map;
  }, [characters, imageLibrary]);

  const handleUploadLocalChapter = (files: FileList) => {
    const sorted = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    if (sorted.length === 0) return;

    const id = `manga-local-${Date.now()}`;
    const pages = sorted.map((file, idx) => ({
      pageNumber: idx + 1,
      layout: 'image' as const,
      imageUrl: URL.createObjectURL(file),
    }));

    const newChapter: MangaChapter = {
      id,
      volume: 0,
      fileNumber: `LOCAL · ${pages.length}P`,
      titleAr: `فصل مرفوع (${pages.length} صفحة)`,
      titleEn: `Uploaded Chapter (${pages.length} pages)`,
      subtitleAr: 'صفحات محملة مباشرة من جهازك بوضع التقليب ثلاثي الأبعاد',
      subtitleEn: 'Pages loaded directly from your device in 3D flip mode',
      arcAr: 'ملفي الخاص',
      arcEn: 'Local Upload',
      year: new Date().getFullYear().toString(),
      accentColor: '#10b981',
      pages,
      isUserUploaded: true,
    };

    setUserChapters((prev) => [newChapter, ...prev]);
    setActiveChapter(newChapter);
    setReaderOpen(true);
  };

  const openChapter = (ch: MangaChapter) => {
    setActiveChapter(ch);
    setReaderOpen(true);
  };

  return (
    <section className="mb-8 space-y-5 fade-up">
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleUploadLocalChapter(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Dedicated Manga Reader Feature Banner */}
      <div className="relative overflow-hidden rounded-3xl glass-surface border border-red-500/35 p-5 sm:p-6">
        <div className="absolute inset-0 manga-halftone-dark opacity-50 pointer-events-none" />
        <div className="absolute -end-16 -top-16 w-56 h-56 rounded-full bg-red-600/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-red-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? 'خاصية حصرية · تقليب صفحات ثلاثي الأبعاد'
                  : 'EXCLUSIVE FEATURE · 3D PAGE FLIP'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <BookOpen className="w-6 h-6 text-red-400 shrink-0" />
              <span>
                {isAr ? 'قارئ مانجا المحقق كونان التفاعلي' : 'Conan Interactive Manga Reader'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isAr
                ? 'استمتع بقراءة ملفات وفصول كونان بتأثير تقليب صفحات واقعي ثلاثي الأبعاد، أوضاع الورق (أبيض، سيبيا، ليلي)، قراءة من اليمين لليسار، أو ارفع صور أي فصل من جهازك.'
                : 'Read Conan chapter dossiers with realistic 3D page-flip animations, paper themes (Light, Sepia, Dark), RTL manga order, or upload your own chapter images.'}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openChapter(allChapters[0])}
              className="glass-btn-active min-h-[44px] px-5 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>{isAr ? 'فتح قارئ المانجا' : 'Open Manga Reader'}</span>
            </button>
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              className="glass-btn min-h-[42px] px-4 rounded-xl text-xs font-bold text-amber-200 border-amber-400/35 hover:border-amber-300/60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-amber-300" />
              <span>{isAr ? 'رفع فصل من جهازي' : 'Upload Chapter Pages'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chapter Cards Grid / Mobile Carousel */}
      <div
        className={
          phoneMode
            ? 'flex gap-3.5 overflow-x-auto pb-2 hide-scrollbar -mx-3.5 px-3.5 scroll-px-3.5 snap-x snap-mandatory scroll-smooth'
            : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
        }
      >
        {allChapters.map((ch, idx) => {
          const savedPage = progressMap[ch.id] ?? 0;
          const pct =
            ch.pages.length > 1
              ? Math.round((Math.min(savedPage, ch.pages.length - 1) / (ch.pages.length - 1)) * 100)
              : 0;
          const coverImg = ch.coverCharacterId
            ? portraitById.get(ch.coverCharacterId.toLowerCase()) || ''
            : ch.pages[0]?.imageUrl || '';

          return (
            <TiltCard
              key={ch.id}
              index={idx}
              maxTilt={5.5}
              onClick={() => openChapter(ch)}
              className={`group glass-surface border border-white/12 hover:border-red-500/60 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer ${
                phoneMode ? 'w-[250px] flex-none snap-start' : ''
              }`}
            >
              <div className="relative h-36 bg-[#0d111a] overflow-hidden border-b border-white/10">
                <div className="absolute inset-0 manga-halftone-dark opacity-70 pointer-events-none" />
                {coverImg && (
                  <img
                    src={coverImg}
                    alt={isAr ? ch.titleAr : ch.titleEn}
                    referrerPolicy="no-referrer"
                    className="absolute inset-y-0 end-0 h-full w-3/5 object-cover object-top grayscale contrast-125 opacity-60 group-hover:opacity-80 group-hover:scale-105 transition-all duration-300"
                  />
                )}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(120deg, ${ch.accentColor}44 0%, rgba(7,9,14,0.85) 68%)`,
                  }}
                />
                <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white"
                      style={{ backgroundColor: ch.accentColor }}
                    >
                      {ch.fileNumber}
                    </span>
                    <span className="text-[10px] font-mono text-slate-300">
                      {ch.pages.length} {isAr ? 'صفحة' : 'pages'}
                    </span>
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-red-300">
                      {isAr ? ch.arcAr : ch.arcEn}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-white line-clamp-1 group-hover:text-red-300 transition-colors">
                      {isAr ? ch.titleAr : ch.titleEn}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="p-3.5 space-y-2.5">
                <p className="text-xs text-slate-400 line-clamp-2 leading-snug">
                  {isAr ? ch.subtitleAr : ch.subtitleEn}
                </p>

                {savedPage > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>{isAr ? 'تقدم القراءة' : 'Progress'}</span>
                      <span className="text-red-400">{pct}%</span>
                    </div>
                    <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-500 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs font-bold text-red-400 pt-1">
                  <span>
                    {savedPage > 0
                      ? isAr
                        ? 'متابعة القراءة'
                        : 'Continue Reading'
                      : isAr
                      ? 'بدء القراءة'
                      : 'Start Reading'}
                  </span>
                  {isAr ? (
                    <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
                  ) : (
                    <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  )}
                </div>
              </div>
            </TiltCard>
          );
        })}
      </div>

      <MangaReaderModal
        open={readerOpen}
        onClose={() => setReaderOpen(false)}
        chapter={activeChapter}
        allChapters={allChapters}
        onSelectChapter={(ch) => setActiveChapter(ch)}
        onUploadLocalChapter={handleUploadLocalChapter}
        characters={characters}
        imageLibrary={imageLibrary}
        language={language}
        phoneMode={phoneMode}
      />
    </section>
  );
}
