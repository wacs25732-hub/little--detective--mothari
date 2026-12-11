import { useState, useEffect, useCallback } from "react";

const FAVORITES_KEY = "conan_favorites";
const WATCHED_KEY = "conan_watched";
const WATCH_LOG_KEY = "conan_watch_log";
const BOOKMARKS_KEY = "conan_timestamp_bookmarks";
const SYNC_EVENT = "conan-library-sync";

export type WatchLogMap = Record<string, number>;

export interface TimestampBookmark {
  id: string;
  episodeId: string;
  seconds: number;
  label: string;
  createdAt: number;
}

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

const readBookmarks = (): TimestampBookmark[] => {
  try {
    const v = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || "[]");
    if (!Array.isArray(v)) return [];
    return v.filter(
      (b): b is TimestampBookmark =>
        Boolean(b) &&
        typeof b.id === "string" &&
        typeof b.episodeId === "string" &&
        typeof b.seconds === "number" &&
        Number.isFinite(b.seconds) &&
        b.seconds >= 0 &&
        typeof b.label === "string"
    );
  } catch {
    return [];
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

const writeBookmarks = (bookmarks: TimestampBookmark[]) => {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key: BOOKMARKS_KEY, bookmarks } }));
  } catch {
    /* storage unavailable */
  }
};

export function formatTimestamp(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const whole = Math.floor(sec);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function parseTimestampInput(raw: string): number | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) {
    const val = Number(clean);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }
  const parts = clean.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  if (parts.some((p) => !/^\d+$/.test(p))) return null;

  const nums = parts.map(Number);
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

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

/** Personal library kept locally on the visitor's device: favorites, watched marks, watch-time log, and timestamp bookmarks. */
export function useLibrary() {
  const [favorites, setFavorites] = useState<string[]>(() => readList(FAVORITES_KEY));
  const [watched, setWatched] = useState<string[]>(() => readList(WATCHED_KEY));
  const [watchLog, setWatchLog] = useState<WatchLogMap>(() => readWatchLog());
  const [bookmarks, setBookmarks] = useState<TimestampBookmark[]>(() => readBookmarks());

  useEffect(() => {
    const onCustomSync = (e: Event) => {
      const custom = e as CustomEvent<{
        key: string;
        list?: string[];
        log?: WatchLogMap;
        bookmarks?: TimestampBookmark[];
      }>;
      if (!custom.detail) return;
      if (custom.detail.key === FAVORITES_KEY && custom.detail.list) {
        setFavorites(custom.detail.list);
      } else if (custom.detail.key === WATCHED_KEY && custom.detail.list) {
        setWatched(custom.detail.list);
      } else if (custom.detail.key === WATCH_LOG_KEY && custom.detail.log) {
        setWatchLog(custom.detail.log);
      } else if (custom.detail.key === BOOKMARKS_KEY && custom.detail.bookmarks) {
        setBookmarks(custom.detail.bookmarks);
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === FAVORITES_KEY) {
        setFavorites(readList(FAVORITES_KEY));
      } else if (e.key === WATCHED_KEY) {
        setWatched(readList(WATCHED_KEY));
      } else if (e.key === WATCH_LOG_KEY) {
        setWatchLog(readWatchLog());
      } else if (e.key === BOOKMARKS_KEY) {
        setBookmarks(readBookmarks());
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

  const addBookmark = useCallback(
    (episodeId: string, seconds: number, label: string): TimestampBookmark => {
      const cleanSeconds = Math.max(0, Math.floor(seconds));
      const newEntry: TimestampBookmark = {
        id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        episodeId,
        seconds: cleanSeconds,
        label: label.trim(),
        createdAt: Date.now(),
      };
      const current = readBookmarks();
      const next = [...current, newEntry].sort((a, b) => a.seconds - b.seconds);
      setBookmarks(next);
      writeBookmarks(next);
      return newEntry;
    },
    []
  );

  const removeBookmark = useCallback((bookmarkId: string) => {
    const current = readBookmarks();
    const next = current.filter((b) => b.id !== bookmarkId);
    setBookmarks(next);
    writeBookmarks(next);
  }, []);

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

  return {
    favorites,
    watched,
    watchLog,
    bookmarks,
    toggleFavorite,
    clearFavorites,
    isFavorite,
    addBookmark,
    removeBookmark,
    markWatched,
  };
}
