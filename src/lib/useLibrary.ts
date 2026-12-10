import { useState, useEffect, useCallback } from "react";

const FAVORITES_KEY = "conan_favorites";
const WATCHED_KEY = "conan_watched";
const WATCH_LOG_KEY = "conan_watch_log";
const SYNC_EVENT = "conan-library-sync";

export type WatchLogMap = Record<string, number>;

const readList = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const readWatchLog = (): WatchLogMap => {
  try {
    const v = JSON.parse(localStorage.getItem(WATCH_LOG_KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

const writeList = (key: string, list: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key, list } }));
  } catch {
    /* storage unavailable (private mode / quota) */
  }
};

const writeWatchLog = (log: WatchLogMap) => {
  try {
    localStorage.setItem(WATCH_LOG_KEY, JSON.stringify(log));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key: WATCH_LOG_KEY, log } }));
  } catch {
    /* storage unavailable */
  }
};

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDurationMinutes(duration?: string, isMovie = false): number {
  if (!duration) return isMovie ? 110 : 24;
  const trimmed = duration.trim().toLowerCase();
  const hm = trimmed.match(/(\d+)\s*(?:h|س)\D*(\d+)?/);
  if (hm) {
    const hours = Number(hm[1] || 0);
    const mins = Number(hm[2] || 0);
    if (hours > 0) return hours * 60 + mins;
  }
  const numMatch = trimmed.match(/(\d+)/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (val > 0 && val < 600) return val;
  }
  return isMovie ? 110 : 24;
}

/** Personal library kept locally on the visitor's device: favorites, watched marks, and watch-time log. */
export function useLibrary() {
  const [favorites, setFavorites] = useState<string[]>(() => readList(FAVORITES_KEY));
  const [watched, setWatched] = useState<string[]>(() => readList(WATCHED_KEY));
  const [watchLog, setWatchLog] = useState<WatchLogMap>(() => readWatchLog());

  useEffect(() => {
    const onCustomSync = (e: Event) => {
      const custom = e as CustomEvent<{ key: string; list?: string[]; log?: WatchLogMap }>;
      if (!custom.detail) return;
      if (custom.detail.key === FAVORITES_KEY && custom.detail.list) {
        setFavorites(custom.detail.list);
      } else if (custom.detail.key === WATCHED_KEY && custom.detail.list) {
        setWatched(custom.detail.list);
      } else if (custom.detail.key === WATCH_LOG_KEY && custom.detail.log) {
        setWatchLog(custom.detail.log);
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === FAVORITES_KEY) {
        setFavorites(readList(FAVORITES_KEY));
      } else if (e.key === WATCHED_KEY) {
        setWatched(readList(WATCHED_KEY));
      } else if (e.key === WATCH_LOG_KEY) {
        setWatchLog(readWatchLog());
      }
    };

    window.addEventListener(SYNC_EVENT, onCustomSync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SYNC_EVENT, onCustomSync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleFavorite = useCallback((id: string): boolean => {
    const current = readList(FAVORITES_KEY);
    const added = !current.includes(id);
    const next = added ? [id, ...current] : current.filter((x) => x !== id);
    setFavorites(next);
    writeList(FAVORITES_KEY, next);
    return added;
  }, []);

  const clearFavorites = useCallback(() => {
    setFavorites([]);
    writeList(FAVORITES_KEY, []);
  }, []);

  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites]);

  const markWatched = useCallback((id: string, durationMinutes = 24) => {
    const current = readList(WATCHED_KEY);
    const isNewWatch = !current.includes(id);
    if (isNewWatch) {
      const next = [id, ...current];
      setWatched(next);
      writeList(WATCHED_KEY, next);
    }
    const today = getLocalDateKey();
    const currentLog = readWatchLog();
    const addedMinutes = isNewWatch ? Math.max(1, Math.round(durationMinutes)) : 0;
    if (addedMinutes > 0) {
      const nextLog: WatchLogMap = {
        ...currentLog,
        [today]: (currentLog[today] || 0) + addedMinutes,
      };
      // Keep last 30 days
      const keys = Object.keys(nextLog).sort().slice(-30);
      const pruned: WatchLogMap = {};
      for (const k of keys) pruned[k] = nextLog[k];
      setWatchLog(pruned);
      writeWatchLog(pruned);
    }
  }, []);

  return { favorites, watched, watchLog, toggleFavorite, clearFavorites, isFavorite, markWatched };
}
