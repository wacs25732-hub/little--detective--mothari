import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search, Play, Clapperboard, CornerDownLeft } from "lucide-react";
import { Episode } from "../types";
import { Language, t } from "../lib/i18n";

export interface PaletteItem {
  ep: Episode;
  collection: string;
  isMovie: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  items: PaletteItem[];
  onSelect: (ep: Episode, collection: string) => void;
  language: Language;
}

export default function CommandPalette({ open, onClose, items, onSelect, language }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = q
      ? items.filter(
          ({ ep }) =>
            ep.title.toLowerCase().includes(q) ||
            (ep.arc || "").toLowerCase().includes(q) ||
            String(ep.episodeNumber) === q
        )
      : items.slice(0, 8);
    return pool.slice(0, 8);
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => setIndex(0), [query]);

  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const choose = (i: number) => {
    const hit = results[i];
    if (!hit) return;
    onClose();
    onSelect(hit.ep, hit.collection);
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(index);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[120] flex items-start justify-center pt-6 sm:pt-[12vh] px-3 sm:px-4 bg-black/75 backdrop-blur-sm"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={t(language, "quickSearch")}
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="w-full max-w-xl bg-[#0D111A] border border-white/15 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={onKeyDown}
            dir={language === "ar" ? "rtl" : "ltr"}
          >
            <div className="flex items-center gap-3 px-4 border-b border-white/10">
              <Search className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(language, "paletteHint")}
                className="flex-1 bg-transparent py-3.5 sm:py-4 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none"
              />
              <kbd className="hidden sm:inline text-[10px] font-mono text-slate-500 border border-white/10 rounded px-1.5 py-0.5">
                Esc
              </kbd>
            </div>

            {results.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">{t(language, "noResults")}</p>
            ) : (
              <ul ref={listRef} className="max-h-[58vh] sm:max-h-[50vh] overflow-y-auto p-2" role="listbox">
                {results.map(({ ep, collection, isMovie }, i) => (
                  <li
                    key={ep.id}
                    role="option"
                    aria-selected={i === index}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => choose(i)}
                    className={`flex items-center gap-3 px-3 py-3 min-h-[48px] rounded-xl cursor-pointer transition-colors ${
                      i === index ? "bg-red-600/20" : "hover:bg-white/5"
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                        isMovie ? "bg-red-500/20 text-red-400" : "bg-red-600/15 text-red-400"
                      }`}
                    >
                      {isMovie ? <Clapperboard className="w-4 h-4" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-white truncate">{ep.title}</span>
                      <span className="block text-[11px] font-mono text-slate-500 tabular-nums truncate">
                        {isMovie ? t(language, "movieLabel") : t(language, "ep")} {ep.episodeNumber}
                        {ep.arc ? ` · ${ep.arc}` : ""}
                      </span>
                    </span>
                    {i === index && <CornerDownLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
