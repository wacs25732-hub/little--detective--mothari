import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  Clock,
  Edit3,
  FileText,
  Lightbulb,
  Lock,
  MessageSquareText,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Episode, Show } from "../types";
import { Language, t } from "../lib/i18n";
import {
  formatTimestamp,
  parseTimestampInput,
  PersonalWatchNote,
  useLibrary,
  WatchNoteCategory,
} from "../lib/useLibrary";
import { BLUEPRINT_MAX_NOTE_CONTENT, BLUEPRINT_MAX_NOTE_TITLE } from "../lib/firestoreVault";

interface PersonalWatchNotesPanelProps {
  shows?: Show[];
  language: Language;
  phoneMode?: boolean;
  memberUser?: User | null;
  isMemberSigningIn?: boolean;
  onSignInGoogle?: () => void;
  onPlayEpisode?: (ep: Episode, collectionTitle: string) => void;
  lockedEpisode?: { episode: Episode; collectionTitle: string };
  onTimestampClick?: (seconds: number, note: PersonalWatchNote) => void;
  compact?: boolean;
  showHeader?: boolean;
}

type CategoryFilter = "all" | WatchNoteCategory;

const CATEGORIES: WatchNoteCategory[] = ["theory", "note", "clue", "review"];

function getCategoryLabel(cat: WatchNoteCategory, language: Language): string {
  switch (cat) {
    case "theory":
      return t(language, "noteCategoryTheory");
    case "clue":
      return t(language, "noteCategoryClue");
    case "review":
      return t(language, "noteCategoryReview");
    default:
      return t(language, "noteCategoryNote");
  }
}

function getCategoryTextAccent(cat: WatchNoteCategory): string {
  switch (cat) {
    case "theory":
      return "text-amber-400";
    case "clue":
      return "text-red-400";
    case "review":
      return "text-emerald-400";
    default:
      return "text-slate-300";
  }
}

function formatNoteDate(ms: number, language: Language): string {
  try {
    return new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

interface CatalogEntry {
  episode: Episode;
  isMovie: boolean;
  collectionTitle: string;
  label: string;
  watchStatus: "completed" | "in_progress" | "favorite" | "catalog";
}

export default function PersonalWatchNotesPanel({
  shows = [],
  language,
  phoneMode = false,
  memberUser = null,
  isMemberSigningIn = false,
  onSignInGoogle,
  onPlayEpisode,
  lockedEpisode,
  onTimestampClick,
  compact = false,
  showHeader = true,
}: PersonalWatchNotesPanelProps) {
  const {
    watchNotes,
    watched,
    progressMap,
    favorites,
    addWatchNote,
    updateWatchNote,
    deleteWatchNote,
  } = useLibrary();

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const prefersReduced = useReducedMotion();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string>(
    lockedEpisode?.episode.id || ""
  );
  const [noteCategory, setNoteCategory] = useState<WatchNoteCategory>("theory");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [timestampInput, setTimestampInput] = useState("");

  const watchedSet = useMemo(() => new Set(watched), [watched]);
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const catalog = useMemo(() => {
    const entries: CatalogEntry[] = [];
    const map = new Map<string, CatalogEntry>();

    const registerEpisode = (ep: Episode, collectionTitle: string, isMovie: boolean) => {
      if (ep.status === "draft" || map.has(ep.id)) return;
      const isCompleted = watchedSet.has(ep.id) || Boolean(progressMap[ep.id]?.completed);
      const isInProgress = !isCompleted && (progressMap[ep.id]?.progressPct || 0) > 0;
      const isFav = !isCompleted && !isInProgress && favoriteSet.has(ep.id);
      const watchStatus: CatalogEntry["watchStatus"] = isCompleted
        ? "completed"
        : isInProgress
        ? "in_progress"
        : isFav
        ? "favorite"
        : "catalog";

      const num = ep.episodeNumber.toString().padStart(2, "0");
      const label = isMovie
        ? `${t(language, "movieLabel")} ${num}`
        : `${t(language, "ep")} ${num}`;

      const entry: CatalogEntry = {
        episode: ep,
        isMovie,
        collectionTitle,
        label,
        watchStatus,
      };
      entries.push(entry);
      map.set(ep.id, entry);
    };

    if (lockedEpisode) {
      const ep = lockedEpisode.episode;
      const isMovie = ep.type === "movie" || ep.showId === "conan-movies";
      registerEpisode(ep, lockedEpisode.collectionTitle, isMovie);
    }

    for (const show of shows) {
      const isMoviesShow = show.id === "conan-movies";
      for (const ep of show.episodes || []) {
        registerEpisode(ep, show.title, isMoviesShow || ep.type === "movie");
      }
    }

    return { entries, map };
  }, [shows, lockedEpisode, watchedSet, progressMap, favoriteSet, language]);

  const { watchLogEntries, archiveEntries } = useMemo(() => {
    const inLog: CatalogEntry[] = [];
    const others: CatalogEntry[] = [];
    for (const entry of catalog.entries) {
      if (entry.watchStatus === "catalog") {
        others.push(entry);
      } else {
        inLog.push(entry);
      }
    }
    return { watchLogEntries: inLog, archiveEntries: others };
  }, [catalog.entries]);

  const scopedNotes = useMemo(() => {
    if (lockedEpisode) {
      return watchNotes.filter((n) => n.episodeId === lockedEpisode.episode.id);
    }
    return watchNotes;
  }, [watchNotes, lockedEpisode]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedNotes.filter((note) => {
      if (categoryFilter !== "all" && note.category !== categoryFilter) return false;
      if (!q) return true;
      const entry = catalog.map.get(note.episodeId);
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        (entry?.episode.title.toLowerCase().includes(q) ?? false) ||
        (entry?.label.toLowerCase().includes(q) ?? false)
      );
    });
  }, [scopedNotes, categoryFilter, searchQuery, catalog.map]);

  const defaultEpisodeId = useMemo(() => {
    if (lockedEpisode) return lockedEpisode.episode.id;
    if (watchLogEntries.length > 0) return watchLogEntries[0].episode.id;
    if (archiveEntries.length > 0) return archiveEntries[0].episode.id;
    return "";
  }, [lockedEpisode, watchLogEntries, archiveEntries]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingNoteId(null);
    setNoteTitle("");
    setNoteContent("");
    setTimestampInput("");
    setNoteCategory("theory");
    setSelectedEpisodeId(lockedEpisode?.episode.id || defaultEpisodeId);
  };

  const openCreateForm = () => {
    setEditingNoteId(null);
    setNoteTitle("");
    setNoteContent("");
    setTimestampInput("");
    setNoteCategory("theory");
    setSelectedEpisodeId(lockedEpisode?.episode.id || defaultEpisodeId);
    setConfirmDeleteId(null);
    setFormOpen(true);
  };

  const openEditForm = (note: PersonalWatchNote) => {
    setEditingNoteId(note.id);
    setSelectedEpisodeId(note.episodeId);
    setNoteCategory(note.category);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setTimestampInput(note.timestampSeconds !== null ? formatTimestamp(note.timestampSeconds) : "");
    setConfirmDeleteId(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetEpisodeId = lockedEpisode ? lockedEpisode.episode.id : selectedEpisodeId;
    if (!targetEpisodeId) return;

    const cleanContent = noteContent.trim();
    if (!cleanContent) {
      toast.error(t(language, "noteEmptyValidation"));
      return;
    }

    let parsedTimestamp: number | null = null;
    if (timestampInput.trim()) {
      const ts = parseTimestampInput(timestampInput);
      if (ts === null || ts > 86400) {
        toast.error(t(language, "invalidTimestamp"));
        return;
      }
      parsedTimestamp = ts;
    }

    if (editingNoteId) {
      const updated = updateWatchNote(editingNoteId, {
        category: noteCategory,
        title: noteTitle,
        content: cleanContent,
        timestampSeconds: parsedTimestamp,
      });
      if (updated) {
        toast.success(t(language, "noteUpdatedToast"));
        resetForm();
      }
      return;
    }

    const created = addWatchNote({
      episodeId: targetEpisodeId,
      category: noteCategory,
      title: noteTitle,
      content: cleanContent,
      timestampSeconds: parsedTimestamp,
    });
    if (created) {
      toast.success(t(language, "noteSavedToast"));
      resetForm();
    }
  };

  const handleDeleteNote = (noteId: string) => {
    deleteWatchNote(noteId);
    setConfirmDeleteId(null);
    if (editingNoteId === noteId) {
      resetForm();
    }
    toast(t(language, "noteDeletedToast"));
  };

  const statusLabelForEntry = (status: CatalogEntry["watchStatus"]): string => {
    switch (status) {
      case "completed":
        return t(language, "watchLogStatusCompleted");
      case "in_progress":
        return t(language, "watchLogStatusInProgress");
      case "favorite":
        return t(language, "watchLogStatusFavorite");
      default:
        return t(language, "watchLogStatusCatalog");
    }
  };

  const containerClass = compact
    ? "space-y-4"
    : "bg-[#0D111A]/95 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-5";

  return (
    <div className={containerClass}>
      {/* Header Row */}
      {showHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
              <h2 className={`${compact ? "text-sm" : "text-base sm:text-lg"} font-bold text-white`}>
                {t(language, "watchNotesTitle")}
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                ({scopedNotes.length})
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400/90">
                <Lock className="w-3 h-3" />
                <span>{t(language, "watchNotesPrivateHint")}</span>
              </span>
            </div>
            {!compact && (
              <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                {t(language, "watchNotesSubtitle")}
              </p>
            )}
          </div>

          <button
            type="button"
            data-sfx="click"
            onClick={() => (formOpen && !editingNoteId ? resetForm() : openCreateForm())}
            disabled={!lockedEpisode && catalog.entries.length === 0}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
              phoneMode ? "min-h-[44px] py-2.5" : "py-2"
            }`}
          >
            {formOpen && !editingNoteId ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>{t(language, "cancelBtn")}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>{t(language, "addWatchNoteBtn")}</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Compact inline trigger if header is hidden */}
      {!showHeader && (
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400/90 tabular-nums">
            <Lock className="w-3.5 h-3.5" />
            <span>
              {t(language, "watchNotesPrivateHint")} · {scopedNotes.length}
            </span>
          </span>
          <button
            type="button"
            data-sfx="click"
            onClick={() => (formOpen && !editingNoteId ? resetForm() : openCreateForm())}
            className={`inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              phoneMode ? "min-h-[44px] py-2.5" : "py-2"
            }`}
          >
            {formOpen && !editingNoteId ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>{t(language, "cancelBtn")}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>{t(language, "addWatchNoteBtn")}</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Subtle Guest Cloud-Sync Notice (standalone mode only) */}
      {!compact && !memberUser && (
        <div className="p-3.5 rounded-xl bg-[#07090E] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-xs text-slate-300 leading-relaxed">
              {t(language, "watchNotesGuestBanner")}
            </p>
          </div>
          {onSignInGoogle && (
            <button
              type="button"
              disabled={isMemberSigningIn}
              onClick={onSignInGoogle}
              className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-red-600/20 border border-white/15 hover:border-red-500/40 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isMemberSigningIn ? t(language, "signingIn") : t(language, "upgradeToGoogle")}
            </button>
          )}
        </div>
      )}

      {/* Composer / Editor Form */}
      <AnimatePresence initial={false}>
        {formOpen && (
          <motion.form
            key="watch-note-composer"
            initial={prefersReduced ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            className="p-4 rounded-xl bg-[#07090E] border border-amber-500/35 space-y-3.5"
          >
          {/* Category Segmented Tabs + Target Episode Picker */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {!lockedEpisode && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                  {t(language, "noteEpisodeLabel")}
                </label>
                <select
                  value={selectedEpisodeId}
                  onChange={(e) => setSelectedEpisodeId(e.target.value)}
                  disabled={Boolean(editingNoteId)}
                  className={`w-full bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg px-3 text-xs text-white outline-none disabled:opacity-60 ${
                    phoneMode ? "min-h-[44px] py-2.5" : "py-2"
                  }`}
                >
                  {watchLogEntries.length > 0 && (
                    <optgroup
                      label={
                        language === "ar"
                          ? "في سجل مشاهدتك والمفضلة"
                          : "In Your Watch Log & Favorites"
                      }
                    >
                      {watchLogEntries.map((entry) => (
                        <option key={entry.episode.id} value={entry.episode.id}>
                          {entry.label} — {entry.episode.title} ({statusLabelForEntry(entry.watchStatus)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {archiveEntries.length > 0 && (
                    <optgroup
                      label={
                        language === "ar" ? "باقي الحلقات والأفلام" : "All Other Published Cases"
                      }
                    >
                      {archiveEntries.map((entry) => (
                        <option key={entry.episode.id} value={entry.episode.id}>
                          {entry.label} — {entry.episode.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            )}

            <div className={lockedEpisode ? "md:col-span-2" : ""}>
              <span className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                {language === "ar" ? "التصنيف" : "Category"}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {CATEGORIES.map((cat) => {
                  const active = noteCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNoteCategory(cat)}
                      className={`inline-flex items-center justify-center gap-1 px-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        phoneMode ? "min-h-[44px] py-2" : "py-2"
                      } ${
                        active
                          ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                          : "bg-[#0D111A] border-white/10 text-slate-400 hover:text-white"
                      }`}
                    >
                      {cat === "theory" && <Lightbulb className="w-3.5 h-3.5 shrink-0" />}
                      {cat === "clue" && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                      {cat === "note" && <FileText className="w-3.5 h-3.5 shrink-0" />}
                      {cat === "review" && <MessageSquareText className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{getCategoryLabel(cat, language)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Headline + Optional Scene Timestamp */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-semibold text-slate-300">
                  {t(language, "noteTitleLabel")}{" "}
                  <span className="text-slate-500 font-normal">({t(language, "noteOptional")})</span>
                </label>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                  {noteTitle.length}/{BLUEPRINT_MAX_NOTE_TITLE}
                </span>
              </div>
              <input
                type="text"
                maxLength={BLUEPRINT_MAX_NOTE_TITLE}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={t(language, "noteTitlePlaceholder")}
                className={`w-full bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg px-3 text-xs text-white placeholder:text-slate-500 outline-none ${
                  phoneMode ? "min-h-[44px] py-2.5" : "py-2"
                }`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {t(language, "noteTimestampLabel")}
              </label>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-amber-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  value={timestampInput}
                  onChange={(e) => setTimestampInput(e.target.value)}
                  placeholder={t(language, "noteTimestampPlaceholder")}
                  className={`w-full bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg ps-8 pe-3 text-xs font-mono text-white placeholder:text-slate-500 outline-none ${
                    phoneMode ? "min-h-[44px] py-2.5" : "py-2"
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Note / Theory Body */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-semibold text-slate-300">
                {t(language, "noteContentLabel")}
              </label>
              <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                {noteContent.length}/{BLUEPRINT_MAX_NOTE_CONTENT}
              </span>
            </div>
            <textarea
              rows={compact ? 3 : 4}
              maxLength={BLUEPRINT_MAX_NOTE_CONTENT}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder={t(language, "noteContentPlaceholder")}
              className="w-full bg-[#0D111A] border border-white/15 focus:border-amber-500 rounded-lg p-3 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none leading-relaxed resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className={`px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 whitespace-nowrap cursor-pointer ${
                phoneMode ? "min-h-[44px] py-2" : "py-2"
              }`}
            >
              {t(language, "cancelBtn")}
            </button>
            <motion.button
              type="submit"
              data-sfx="success"
              whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              className={`px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer ${
                phoneMode ? "min-h-[44px] py-2" : "py-2"
              }`}
            >
              {t(language, "saveWatchNoteBtn")}
            </motion.button>
          </div>
        </motion.form>
        )}
      </AnimatePresence>

      {/* Filter Tabs & Search Bar */}
      {(scopedNotes.length > 0 || !compact) && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            {(["all", ...CATEGORIES] as CategoryFilter[]).map((cat) => {
              const active = categoryFilter === cat;
              const label =
                cat === "all"
                  ? t(language, "noteCategoryAll")
                  : getCategoryLabel(cat, language);
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-red-600/20 border-red-500/50 text-white"
                      : "bg-[#07090E] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {(!compact || scopedNotes.length >= 3) && (
            <div className="relative md:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(language, "noteSearchPlaceholder")}
                className="w-full bg-[#07090E] border border-white/10 focus:border-red-500/60 rounded-lg ps-8 pe-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Empty States or Notes List */}
      {scopedNotes.length === 0 ? (
        <div className="py-7 px-4 text-center text-xs sm:text-sm text-slate-400 border border-dashed border-white/10 rounded-xl leading-relaxed">
          {t(language, "noWatchNotesYet")}
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="py-6 px-4 text-center text-xs sm:text-sm text-slate-400 border border-dashed border-white/10 rounded-xl">
          {t(language, "noMatchingWatchNotes")}
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {filteredNotes.map((note, index) => {
              const entry = catalog.map.get(note.episodeId);
              const catLabel = getCategoryLabel(note.category, language);
              const catAccent = getCategoryTextAccent(note.category);
              const confirmingDelete = confirmDeleteId === note.id;

              return (
                <motion.article
                  key={note.id}
                  layout={!prefersReduced}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
                  transition={{
                    duration: 0.2,
                    delay: prefersReduced ? 0 : Math.min(index, 8) * 0.025,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="p-3.5 sm:p-4 rounded-xl bg-[#07090E] border border-white/10 space-y-2.5"
                >
                {/* Unboxed Typographic Metadata Line */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400 min-w-0">
                    {!lockedEpisode && entry && (
                      <>
                        <span className="text-red-400 font-semibold">{entry.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-200 font-sans font-semibold truncate max-w-[200px] sm:max-w-[260px]">
                          {entry.episode.title}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className={`font-semibold ${catAccent}`}>{catLabel}</span>
                    {!lockedEpisode && entry && entry.watchStatus !== "catalog" && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400/90">
                          {statusLabelForEntry(entry.watchStatus)}
                        </span>
                      </>
                    )}
                    {note.timestampSeconds !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        {onTimestampClick ? (
                          <button
                            type="button"
                            onClick={() => onTimestampClick(note.timestampSeconds!, note)}
                            className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                          >
                            <Clock className="w-3 h-3" />
                            <span>{formatTimestamp(note.timestampSeconds)}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                            <Clock className="w-3 h-3" />
                            <span>{formatTimestamp(note.timestampSeconds)}</span>
                          </span>
                        )}
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">
                      {formatNoteDate(note.updatedAt, language)}
                    </span>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!lockedEpisode && entry && onPlayEpisode && (
                      <button
                        type="button"
                        data-sfx="deduction"
                        onClick={() => onPlayEpisode(entry.episode, entry.collectionTitle)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        title={t(language, "watchNow")}
                        aria-label={t(language, "watchNow")}
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditForm(note)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors cursor-pointer"
                      title={t(language, "editWatchNoteBtn")}
                      aria-label={t(language, "editWatchNoteBtn")}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    {confirmingDelete ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note.id)}
                          className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {t(language, "confirmDeleteNote")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 text-[11px] whitespace-nowrap cursor-pointer"
                        >
                          {t(language, "cancelBtn")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(note.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        title={t(language, "deleteWatchNoteBtn")}
                        aria-label={t(language, "deleteWatchNoteBtn")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {note.title && (
                  <h3 className="text-xs sm:text-sm font-bold text-white">{note.title}</h3>
                )}

                <p className="text-xs sm:text-sm text-slate-300 whitespace-pre-line leading-relaxed">
                  {note.content}
                </p>
              </motion.article>
            );
          })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
