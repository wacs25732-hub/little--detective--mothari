import { useCallback, useEffect, useState } from "react";
import { safeStorageSetJson } from "./storage";

const WATCHLIST_KEY = "conan_watch_later_v1";
const WATCHLIST_SYNC_EVENT = "conan-watchlist-sync";

function readWatchlist(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeWatchlist(ids: string[]) {
  safeStorageSetJson(WATCHLIST_KEY, ids);
  window.dispatchEvent(new CustomEvent(WATCHLIST_SYNC_EVENT, { detail: ids }));
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<string[]>(() => readWatchlist());

  useEffect(() => {
    const onCustomSync = (e: Event) => {
      const custom = e as CustomEvent<string[]>;
      if (Array.isArray(custom.detail)) {
        setWatchlist(custom.detail);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === WATCHLIST_KEY) {
        setWatchlist(readWatchlist());
      }
    };
    window.addEventListener(WATCHLIST_SYNC_EVENT, onCustomSync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(WATCHLIST_SYNC_EVENT, onCustomSync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleWatchlist = useCallback((id: string): boolean => {
    const current = readWatchlist();
    const added = !current.includes(id);
    const next = added ? [...current, id] : current.filter((x) => x !== id);
    setWatchlist(next);
    writeWatchlist(next);
    return added;
  }, []);

  const removeFromWatchlist = useCallback((id: string) => {
    const current = readWatchlist();
    if (!current.includes(id)) return;
    const next = current.filter((x) => x !== id);
    setWatchlist(next);
    writeWatchlist(next);
  }, []);

  const clearWatchlist = useCallback(() => {
    setWatchlist([]);
    writeWatchlist([]);
  }, []);

  const isInWatchlist = useCallback(
    (id: string) => watchlist.includes(id),
    [watchlist]
  );

  return {
    watchlist,
    toggleWatchlist,
    removeFromWatchlist,
    clearWatchlist,
    isInWatchlist,
  };
}
