import { useState, useEffect, useCallback } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "./auth";
import {
  BLUEPRINT_MAX_NOTE_CONTENT,
  BLUEPRINT_MAX_NOTE_TITLE,
  deleteBookmarkFromCloud,
  deleteWatchNoteFromCloud,
  getVerifiedCloudUid,
  loadCloudLibrary,
  syncBookmarkToCloud,
  syncEpisodeStateToCloud,
  syncWatchDayToCloud,
  syncWatchNoteToCloud,
  WatchNoteCategory,
} from "./firestoreVault";
import { safeStorageSetJson } from "./storage";

const FAVORITES_KEY = "conan_favorites";
const WATCHED_KEY = "conan_watched";
const WATCH_LOG_KEY = "conan_watch_log";
const BOOKMARKS_KEY = "conan_timestamp_bookmarks";
const WATCH_NOTES_KEY = "conan_watch_notes";
const PROGRESS_MAP_KEY = "conan_episode_progress";
const QUIZ_STATS_KEY = "conan_quiz_stats";
const SYNC_EVENT = "conan-library-sync";

export type { WatchNoteCategory };
export type WatchLogMap = Record<string, number>;
export type PlaybackSourceType = "drive" | "mega" | "manual";

export interface PersonalWatchNote {
  id: string;
  episodeId: string;
  category: WatchNoteCategory;
  title: string;
  content: string;
  timestampSeconds: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface TimestampBookmark {
  id: string;
  episodeId: string;
  seconds: number;
  label: string;
  createdAt: number;
}

export interface EpisodeWatchProgress {
  episodeId: string;
  currentSeconds: number;
  durationSeconds: number;
  progressPct: number;
  completed: boolean;
  updatedAt: number;
  source: PlaybackSourceType;
}

export type EpisodeProgressMap = Record<string, EpisodeWatchProgress>;

const readList = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v) ? v.filter((item): item is string => typeof item === "string") : [];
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

function normalizeNoteCategory(raw: unknown): WatchNoteCategory {
  if (raw === "theory" || raw === "clue" || raw === "review") return raw;
  return "note";
}

const readWatchNotes = (): PersonalWatchNote[] => {
  try {
    const v = JSON.parse(localStorage.getItem(WATCH_NOTES_KEY) || "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (n): n is Partial<PersonalWatchNote> =>
          Boolean(n) &&
          typeof n.id === "string" &&
          typeof n.episodeId === "string" &&
          typeof n.content === "string" &&
          n.content.trim().length > 0
      )
      .map((n) => {
        const createdAt = typeof n.createdAt === "number" && Number.isFinite(n.createdAt) ? n.createdAt : Date.now();
        const updatedAt = typeof n.updatedAt === "number" && Number.isFinite(n.updatedAt) ? n.updatedAt : createdAt;
        const ts =
          typeof n.timestampSeconds === "number" && Number.isFinite(n.timestampSeconds) && n.timestampSeconds >= 0
            ? Math.floor(n.timestampSeconds)
            : null;
        return {
          id: n.id!,
          episodeId: n.episodeId!,
          category: normalizeNoteCategory(n.category),
          title: typeof n.title === "string" ? n.title.trim().slice(0, BLUEPRINT_MAX_NOTE_TITLE) : "",
          content: n.content!.trim().slice(0, BLUEPRINT_MAX_NOTE_CONTENT),
          timestampSeconds: ts,
          createdAt,
          updatedAt,
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
};

function normalizeSource(raw: unknown): PlaybackSourceType {
  if (raw === "drive" || raw === "mega") return raw;
  return "manual";
}

const readProgressMap = (): EpisodeProgressMap => {
  try {
    const v = JSON.parse(localStorage.getItem(PROGRESS_MAP_KEY) || "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const clean: EpisodeProgressMap = {};
    for (const [id, entry] of Object.entries(v)) {
      const e = entry as Partial<EpisodeWatchProgress> | null;
      if (!e || typeof id !== "string") continue;
      const pct = Number(e.progressPct);
      const cur = Number(e.currentSeconds);
      const dur = Number(e.durationSeconds);
      clean[id] = {
        episodeId: id,
        currentSeconds: Number.isFinite(cur) && cur >= 0 ? cur : 0,
        durationSeconds: Number.isFinite(dur) && dur >= 0 ? dur : 0,
        progressPct: Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0,
        completed: Boolean(e.completed),
        updatedAt: Number(e.updatedAt) || 0,
        source: normalizeSource(e.source),
      };
    }
    return clean;
  } catch {
    return {};
  }
};

const writeList = (key: string, list: string[]) => {
  safeStorageSetJson(key, list);
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key, list } }));
};

const writeWatchLog = (log: WatchLogMap) => {
  safeStorageSetJson(WATCH_LOG_KEY, log);
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key: WATCH_LOG_KEY, log } }));
};

const writeBookmarks = (bookmarks: TimestampBookmark[]) => {
  safeStorageSetJson(BOOKMARKS_KEY, bookmarks);
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key: BOOKMARKS_KEY, bookmarks } }));
};

const writeWatchNotes = (watchNotes: PersonalWatchNote[]) => {
  safeStorageSetJson(WATCH_NOTES_KEY, watchNotes);
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key: WATCH_NOTES_KEY, watchNotes } }));
};

const writeProgressMap = (progressMap: EpisodeProgressMap) => {
  safeStorageSetJson(PROGRESS_MAP_KEY, progressMap);
  window.dispatchEvent(
    new CustomEvent(SYNC_EVENT, { detail: { key: PROGRESS_MAP_KEY, progressMap } })
  );
};

const appendMinutesToLog = (minutesToAdd: number, currentLog: WatchLogMap): WatchLogMap | null => {
  const cleanMins = Math.max(0, Math.round(minutesToAdd));
  if (cleanMins <= 0) return null;
  const today = getLocalDateKey();
  const nextLog: WatchLogMap = {
    ...currentLog,
    [today]: (currentLog[today] || 0) + cleanMins,
  };
  const keys = Object.keys(nextLog).sort().slice(-30);
  const pruned: WatchLogMap = {};
  for (const k of keys) pruned[k] = nextLog[k];
  return pruned;
};

// Debounced cloud write queues (minimize Firestore write quota usage)
const episodeWriteTimers = new Map<string, number>();
let watchDayWriteTimer: number | null = null;

function scheduleEpisodeCloudSync(episodeId: string) {
  const uid = getVerifiedCloudUid();
  if (!uid) return;

  const existingTimer = episodeWriteTimers.get(episodeId);
  if (existingTimer) window.clearTimeout(existingTimer);

  const timerId = window.setTimeout(() => {
    episodeWriteTimers.delete(episodeId);
    const activeUid = getVerifiedCloudUid();
    if (!activeUid) return;

    const favSet = new Set(readList(FAVORITES_KEY));
    const watchedSet = new Set(readList(WATCHED_KEY));
    const progress = readProgressMap()[episodeId];

    void syncEpisodeStateToCloud(activeUid, episodeId, {
      isFavorite: favSet.has(episodeId),
      completed: watchedSet.has(episodeId) || Boolean(progress?.completed),
      currentSeconds: progress?.currentSeconds || 0,
      durationSeconds: progress?.durationSeconds || 0,
      progressPct: watchedSet.has(episodeId) ? 100 : progress?.progressPct || 0,
      source: progress?.source || "manual",
    }).catch((err) => {
      console.warn("Cloud episode sync failed:", err);
    });
  }, 1500);

  episodeWriteTimers.set(episodeId, timerId);
}

function scheduleWatchDayCloudSync(dateKey: string, minutes: number) {
  const uid = getVerifiedCloudUid();
  if (!uid || minutes <= 0) return;

  if (watchDayWriteTimer) window.clearTimeout(watchDayWriteTimer);
  watchDayWriteTimer = window.setTimeout(() => {
    watchDayWriteTimer = null;
    const activeUid = getVerifiedCloudUid();
    if (!activeUid) return;
    const latestMinutes = readWatchLog()[dateKey] ?? minutes;
    void syncWatchDayToCloud(activeUid, dateKey, latestMinutes).catch((err) => {
      console.warn("Cloud watch day sync failed:", err);
    });
  }, 1500);
}

let cloudSyncInitialized = false;
let lastSyncedUid: string | null = null;

async function mergeCloudWithLocal(user: User) {
  const snapshot = await loadCloudLibrary(user);
  if (!snapshot) return;

  const uid = user.uid;
  const localFavs = readList(FAVORITES_KEY);
  const localWatched = readList(WATCHED_KEY);
  const localProgress = readProgressMap();
  const localBookmarks = readBookmarks();
  const localWatchNotes = readWatchNotes();
  const localWatchLog = readWatchLog();

  const cloudStateMap = new Map(snapshot.episodeStates.map((s) => [s.episodeId, s]));

  // Merge favorites & watched sets (bidirectional union)
  const favSet = new Set(localFavs);
  const watchedSet = new Set(localWatched);
  const mergedProgress: EpisodeProgressMap = { ...localProgress };
  const episodeIdsToPush = new Set<string>();

  for (const cs of snapshot.episodeStates) {
    if (cs.isFavorite) favSet.add(cs.episodeId);
    if (cs.completed) watchedSet.add(cs.episodeId);

    const lp = localProgress[cs.episodeId];
    if (!lp) {
      if (cs.progressPct > 0 || cs.currentSeconds > 0 || cs.completed) {
        mergedProgress[cs.episodeId] = {
          episodeId: cs.episodeId,
          currentSeconds: cs.currentSeconds,
          durationSeconds: cs.durationSeconds,
          progressPct: cs.completed ? 100 : cs.progressPct,
          completed: cs.completed,
          updatedAt: cs.updatedAtMs,
          source: cs.source,
        };
      }
    } else {
      const completed = Boolean(lp.completed || cs.completed);
      const progressPct = completed ? 100 : Math.max(lp.progressPct, cs.progressPct);
      const currentSeconds = Math.max(lp.currentSeconds, cs.currentSeconds);
      const durationSeconds = Math.max(lp.durationSeconds, cs.durationSeconds);
      const useLocal = lp.updatedAt >= cs.updatedAtMs;
      mergedProgress[cs.episodeId] = {
        episodeId: cs.episodeId,
        currentSeconds,
        durationSeconds,
        progressPct,
        completed,
        updatedAt: Math.max(lp.updatedAt, cs.updatedAtMs),
        source: useLocal ? lp.source : cs.source,
      };
    }
  }

  for (const id of new Set([...favSet, ...watchedSet, ...Object.keys(mergedProgress)])) {
    const cs = cloudStateMap.get(id);
    const mergedP = mergedProgress[id];
    const isFav = favSet.has(id);
    const isComp = watchedSet.has(id) || Boolean(mergedP?.completed);
    const pct = isComp ? 100 : mergedP?.progressPct || 0;
    if (
      !cs ||
      cs.isFavorite !== isFav ||
      cs.completed !== isComp ||
      pct > cs.progressPct ||
      (mergedP?.currentSeconds || 0) > cs.currentSeconds
    ) {
      episodeIdsToPush.add(id);
    }
  }

  // Merge bookmarks
  const bmMap = new Map<string, TimestampBookmark>();
  for (const b of localBookmarks) {
    bmMap.set(b.id, b);
  }
  const cloudBmIds = new Set<string>();
  for (const cb of snapshot.bookmarks) {
    cloudBmIds.add(cb.bookmarkId);
    if (!bmMap.has(cb.bookmarkId)) {
      bmMap.set(cb.bookmarkId, {
        id: cb.bookmarkId,
        episodeId: cb.episodeId,
        seconds: cb.seconds,
        label: cb.label,
        createdAt: cb.createdAtMs,
      });
    }
  }
  const mergedBookmarks = Array.from(bmMap.values()).sort((a, b) => a.seconds - b.seconds);
  const bookmarksToPush = localBookmarks.filter((b) => !cloudBmIds.has(b.id));

  // Merge personal watch notes & theories (last-updated wins)
  const noteMap = new Map<string, PersonalWatchNote>();
  for (const ln of localWatchNotes) {
    noteMap.set(ln.id, ln);
  }
  const cloudNoteMap = new Map(snapshot.watchNotes.map((cn) => [cn.noteId, cn]));
  for (const cn of snapshot.watchNotes) {
    const existingLocal = noteMap.get(cn.noteId);
    if (!existingLocal || cn.updatedAtMs > existingLocal.updatedAt) {
      noteMap.set(cn.noteId, {
        id: cn.noteId,
        episodeId: cn.episodeId,
        category: cn.category,
        title: cn.title,
        content: cn.content,
        timestampSeconds: cn.timestampSeconds,
        createdAt: cn.createdAtMs,
        updatedAt: cn.updatedAtMs,
      });
    }
  }
  const mergedWatchNotes = Array.from(noteMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  const notesToPush = localWatchNotes.filter((ln) => {
    const cn = cloudNoteMap.get(ln.id);
    return !cn || ln.updatedAt > cn.updatedAtMs;
  });

  // Merge watch days
  const mergedLog: WatchLogMap = { ...localWatchLog };
  const daysToPush: Array<[string, number]> = [];
  for (const [dayKey, cloudMins] of Object.entries(snapshot.watchDays)) {
    mergedLog[dayKey] = Math.max(mergedLog[dayKey] || 0, cloudMins);
  }
  for (const [dayKey, mins] of Object.entries(mergedLog)) {
    if (mins > (snapshot.watchDays[dayKey] || 0)) {
      daysToPush.push([dayKey, mins]);
    }
  }
  const prunedKeys = Object.keys(mergedLog).sort().slice(-30);
  const prunedLog: WatchLogMap = {};
  for (const k of prunedKeys) prunedLog[k] = mergedLog[k];

  // Merge quiz stats & preferences
  try {
    const rawQuiz = JSON.parse(localStorage.getItem(QUIZ_STATS_KEY) || "{}");
    const mergedQuiz = {
      bestPct: Math.max(Number(rawQuiz.bestPct || 0), snapshot.profile.quizBestPct),
      quizzesCompleted: Math.max(
        Number(rawQuiz.quizzesCompleted || 0),
        snapshot.profile.quizzesCompleted
      ),
    };
    localStorage.setItem(QUIZ_STATS_KEY, JSON.stringify(mergedQuiz));
    if (snapshot.profile.preferredPlayer === "drive" || snapshot.profile.preferredPlayer === "mega") {
      if (!localStorage.getItem("conan_player_engine")) {
        localStorage.setItem("conan_player_engine", snapshot.profile.preferredPlayer);
      }
    }
    if (typeof snapshot.profile.emailAlertsEnabled === "boolean") {
      try {
        const prevNotif = JSON.parse(localStorage.getItem("conan_notification_prefs") || "{}");
        const nextNotif = {
          ...prevNotif,
          emailAlertsEnabled: snapshot.profile.emailAlertsEnabled,
          ...(snapshot.profile.alertEmail ? { alertEmail: snapshot.profile.alertEmail } : {}),
          ...(typeof snapshot.profile.browserNotifications === "boolean"
            ? { browserNotifications: snapshot.profile.browserNotifications }
            : {}),
          ...(typeof snapshot.profile.notifyEpisodes === "boolean"
            ? { notifyEpisodes: snapshot.profile.notifyEpisodes }
            : {}),
          ...(typeof snapshot.profile.notifyMovies === "boolean"
            ? { notifyMovies: snapshot.profile.notifyMovies }
            : {}),
          ...(typeof snapshot.profile.notifySpecials === "boolean"
            ? { notifySpecials: snapshot.profile.notifySpecials }
            : {}),
          ...(typeof snapshot.profile.notifyCanonOnly === "boolean"
            ? { notifyCanonOnly: snapshot.profile.notifyCanonOnly }
            : {}),
          ...(snapshot.profile.alertFrequency
            ? { alertFrequency: snapshot.profile.alertFrequency }
            : {}),
        };
        localStorage.setItem("conan_notification_prefs", JSON.stringify(nextNotif));
      } catch {
        /* ignore */
      }
    }
    window.dispatchEvent(
      new CustomEvent("conan-cloud-profile-sync", {
        detail: {
          language: snapshot.profile.language,
          phoneMode: snapshot.profile.phoneMode,
          preferredPlayer: snapshot.profile.preferredPlayer,
          emailAlertsEnabled: snapshot.profile.emailAlertsEnabled,
          alertEmail: snapshot.profile.alertEmail,
          browserNotifications: snapshot.profile.browserNotifications,
          notifyEpisodes: snapshot.profile.notifyEpisodes,
          notifyMovies: snapshot.profile.notifyMovies,
          notifySpecials: snapshot.profile.notifySpecials,
          notifyCanonOnly: snapshot.profile.notifyCanonOnly,
          alertFrequency: snapshot.profile.alertFrequency,
        },
      })
    );
  } catch {
    /* ignore storage errors */
  }

  // Persist merged state back to localStorage & trigger React UI refresh
  writeList(FAVORITES_KEY, Array.from(favSet));
  writeList(WATCHED_KEY, Array.from(watchedSet));
  writeProgressMap(mergedProgress);
  writeBookmarks(mergedBookmarks);
  writeWatchNotes(mergedWatchNotes);
  writeWatchLog(prunedLog);

  // Push any local-only items up to Firestore in capped batches
  const pushTasks: Array<Promise<void>> = [];
  for (const epId of Array.from(episodeIdsToPush).slice(0, 60)) {
    const p = mergedProgress[epId];
    pushTasks.push(
      syncEpisodeStateToCloud(uid, epId, {
        isFavorite: favSet.has(epId),
        completed: watchedSet.has(epId) || Boolean(p?.completed),
        currentSeconds: p?.currentSeconds || 0,
        durationSeconds: p?.durationSeconds || 0,
        progressPct: watchedSet.has(epId) ? 100 : p?.progressPct || 0,
        source: p?.source || "manual",
      })
    );
  }
  for (const bm of bookmarksToPush.slice(0, 40)) {
    pushTasks.push(syncBookmarkToCloud(uid, bm));
  }
  for (const note of notesToPush.slice(0, 40)) {
    pushTasks.push(syncWatchNoteToCloud(uid, note));
  }
  for (const [dayKey, mins] of daysToPush.slice(-30)) {
    pushTasks.push(syncWatchDayToCloud(uid, dayKey, mins));
  }
  if (pushTasks.length > 0) {
    await Promise.allSettled(pushTasks);
  }
}

export function initCloudLibrarySync() {
  if (cloudSyncInitialized) return;
  cloudSyncInitialized = true;

  onAuthStateChanged(auth, (user) => {
    if (!user || !user.emailVerified) {
      lastSyncedUid = null;
      return;
    }
    if (lastSyncedUid === user.uid) return;
    lastSyncedUid = user.uid;
    void mergeCloudWithLocal(user).catch((err) => {
      console.warn("Cloud library sync notice:", err);
    });
  });
}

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

/** Personal library stored locally on device & automatically synced to Firestore for verified Google accounts. */
export function useLibrary() {
  const [favorites, setFavorites] = useState<string[]>(() => readList(FAVORITES_KEY));
  const [watched, setWatched] = useState<string[]>(() => readList(WATCHED_KEY));
  const [watchLog, setWatchLog] = useState<WatchLogMap>(() => readWatchLog());
  const [bookmarks, setBookmarks] = useState<TimestampBookmark[]>(() => readBookmarks());
  const [watchNotes, setWatchNotes] = useState<PersonalWatchNote[]>(() => readWatchNotes());
  const [progressMap, setProgressMap] = useState<EpisodeProgressMap>(() => readProgressMap());

  useEffect(() => {
    const onCustomSync = (e: Event) => {
      const custom = e as CustomEvent<{
        key: string;
        list?: string[];
        log?: WatchLogMap;
        bookmarks?: TimestampBookmark[];
        watchNotes?: PersonalWatchNote[];
        progressMap?: EpisodeProgressMap;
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
      } else if (custom.detail.key === WATCH_NOTES_KEY && custom.detail.watchNotes) {
        setWatchNotes(custom.detail.watchNotes);
      } else if (custom.detail.key === PROGRESS_MAP_KEY && custom.detail.progressMap) {
        setProgressMap(custom.detail.progressMap);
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
      } else if (e.key === WATCH_NOTES_KEY) {
        setWatchNotes(readWatchNotes());
      } else if (e.key === PROGRESS_MAP_KEY) {
        setProgressMap(readProgressMap());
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
    scheduleEpisodeCloudSync(id);
    return added;
  }, []);

  const clearFavorites = useCallback(() => {
    const prevFavs = readList(FAVORITES_KEY);
    setFavorites([]);
    writeList(FAVORITES_KEY, []);
    for (const id of prevFavs.slice(0, 50)) {
      scheduleEpisodeCloudSync(id);
    }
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

      const uid = getVerifiedCloudUid();
      if (uid) {
        void syncBookmarkToCloud(uid, newEntry).catch((err) => {
          console.warn("Cloud bookmark sync failed:", err);
        });
      }
      return newEntry;
    },
    []
  );

  const removeBookmark = useCallback((bookmarkId: string) => {
    const current = readBookmarks();
    const next = current.filter((b) => b.id !== bookmarkId);
    setBookmarks(next);
    writeBookmarks(next);

    const uid = getVerifiedCloudUid();
    if (uid) {
      void deleteBookmarkFromCloud(uid, bookmarkId).catch((err) => {
        console.warn("Cloud bookmark delete failed:", err);
      });
    }
  }, []);

  const addWatchNote = useCallback(
    (input: {
      episodeId: string;
      category?: WatchNoteCategory;
      title?: string;
      content: string;
      timestampSeconds?: number | null;
    }): PersonalWatchNote | null => {
      const cleanContent = input.content.trim().slice(0, BLUEPRINT_MAX_NOTE_CONTENT);
      if (!cleanContent || !input.episodeId) return null;
      const now = Date.now();
      const newNote: PersonalWatchNote = {
        id: `note-${now}-${Math.random().toString(36).slice(2, 7)}`,
        episodeId: input.episodeId,
        category: normalizeNoteCategory(input.category),
        title: (input.title || "").trim().slice(0, BLUEPRINT_MAX_NOTE_TITLE),
        content: cleanContent,
        timestampSeconds:
          typeof input.timestampSeconds === "number" &&
          Number.isFinite(input.timestampSeconds) &&
          input.timestampSeconds >= 0
            ? Math.floor(input.timestampSeconds)
            : null,
        createdAt: now,
        updatedAt: now,
      };
      const current = readWatchNotes();
      const next = [newNote, ...current];
      setWatchNotes(next);
      writeWatchNotes(next);

      const uid = getVerifiedCloudUid();
      if (uid) {
        void syncWatchNoteToCloud(uid, newNote).catch((err) => {
          console.warn("Cloud watch note sync failed:", err);
        });
      }
      return newNote;
    },
    []
  );

  const updateWatchNote = useCallback(
    (
      noteId: string,
      updates: {
        category?: WatchNoteCategory;
        title?: string;
        content: string;
        timestampSeconds?: number | null;
      }
    ): PersonalWatchNote | null => {
      const cleanContent = updates.content.trim().slice(0, BLUEPRINT_MAX_NOTE_CONTENT);
      if (!cleanContent) return null;
      const current = readWatchNotes();
      const target = current.find((n) => n.id === noteId);
      if (!target) return null;
      const updatedNote: PersonalWatchNote = {
        ...target,
        category: updates.category ? normalizeNoteCategory(updates.category) : target.category,
        title:
          typeof updates.title === "string"
            ? updates.title.trim().slice(0, BLUEPRINT_MAX_NOTE_TITLE)
            : target.title,
        content: cleanContent,
        timestampSeconds:
          updates.timestampSeconds === undefined
            ? target.timestampSeconds
            : typeof updates.timestampSeconds === "number" &&
              Number.isFinite(updates.timestampSeconds) &&
              updates.timestampSeconds >= 0
            ? Math.floor(updates.timestampSeconds)
            : null,
        updatedAt: Date.now(),
      };
      const next = current
        .map((n) => (n.id === noteId ? updatedNote : n))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      setWatchNotes(next);
      writeWatchNotes(next);

      const uid = getVerifiedCloudUid();
      if (uid) {
        void syncWatchNoteToCloud(uid, updatedNote).catch((err) => {
          console.warn("Cloud watch note update failed:", err);
        });
      }
      return updatedNote;
    },
    []
  );

  const deleteWatchNote = useCallback((noteId: string) => {
    const current = readWatchNotes();
    const next = current.filter((n) => n.id !== noteId);
    setWatchNotes(next);
    writeWatchNotes(next);

    const uid = getVerifiedCloudUid();
    if (uid) {
      void deleteWatchNoteFromCloud(uid, noteId).catch((err) => {
        console.warn("Cloud watch note delete failed:", err);
      });
    }
  }, []);

  const markWatched = useCallback(
    (id: string, durationMinutes = 24, source: PlaybackSourceType = "manual") => {
      const current = readList(WATCHED_KEY);
      const isNewWatch = !current.includes(id);
      if (isNewWatch) {
        const next = [id, ...current];
        setWatched(next);
        writeList(WATCHED_KEY, next);
      }

      const currentProgress = readProgressMap();
      const prevEntry = currentProgress[id];
      const durSec =
        prevEntry?.durationSeconds && prevEntry.durationSeconds > 0
          ? prevEntry.durationSeconds
          : Math.max(60, Math.round(durationMinutes) * 60);

      const nextProgress: EpisodeProgressMap = {
        ...currentProgress,
        [id]: {
          episodeId: id,
          currentSeconds: durSec,
          durationSeconds: durSec,
          progressPct: 100,
          completed: true,
          updatedAt: Date.now(),
          source,
        },
      };
      setProgressMap(nextProgress);
      writeProgressMap(nextProgress);

      if (isNewWatch) {
        const prevLoggedMins = prevEntry?.currentSeconds ? Math.floor(prevEntry.currentSeconds / 60) : 0;
        const remainingMins = Math.max(1, Math.round(durationMinutes) - prevLoggedMins);
        const updatedLog = appendMinutesToLog(remainingMins, readWatchLog());
        if (updatedLog) {
          setWatchLog(updatedLog);
          writeWatchLog(updatedLog);
          const today = getLocalDateKey();
          scheduleWatchDayCloudSync(today, updatedLog[today]);
        }
      }

      scheduleEpisodeCloudSync(id);
    },
    []
  );

  const unmarkWatched = useCallback((id: string) => {
    const current = readList(WATCHED_KEY);
    if (current.includes(id)) {
      const next = current.filter((x) => x !== id);
      setWatched(next);
      writeList(WATCHED_KEY, next);
    }

    const currentProgress = readProgressMap();
    if (currentProgress[id]) {
      const nextProgress = { ...currentProgress };
      delete nextProgress[id];
      setProgressMap(nextProgress);
      writeProgressMap(nextProgress);
    }

    try {
      localStorage.removeItem(`conan_video_pos_${id}`);
    } catch {
      /* ignore */
    }

    scheduleEpisodeCloudSync(id);
  }, []);

  const toggleWatched = useCallback(
    (id: string, durationMinutes = 24): boolean => {
      const current = readList(WATCHED_KEY);
      const progress = readProgressMap();
      const currentlyWatched = current.includes(id) || Boolean(progress[id]?.completed);
      if (currentlyWatched) {
        unmarkWatched(id);
        return false;
      }
      markWatched(id, durationMinutes, "manual");
      return true;
    },
    [markWatched, unmarkWatched]
  );

  const markSeasonWatched = useCallback(
    (items: Array<{ id: string; minutes: number }>, completed: boolean) => {
      const currentWatched = readList(WATCHED_KEY);
      const currentProgress = readProgressMap();
      const targetIds = new Set(items.map((i) => i.id));
      let nextWatched: string[];
      const nextProgress: EpisodeProgressMap = { ...currentProgress };
      let addedMinutes = 0;

      if (completed) {
        const existingSet = new Set(currentWatched);
        const toPrepend: string[] = [];
        for (const item of items) {
          if (!existingSet.has(item.id)) {
            toPrepend.push(item.id);
            const prevMins = nextProgress[item.id]?.currentSeconds
              ? Math.floor(nextProgress[item.id].currentSeconds / 60)
              : 0;
            addedMinutes += Math.max(1, Math.round(item.minutes) - prevMins);
          }
          const durSec =
            nextProgress[item.id]?.durationSeconds && nextProgress[item.id].durationSeconds > 0
              ? nextProgress[item.id].durationSeconds
              : Math.max(60, Math.round(item.minutes) * 60);
          nextProgress[item.id] = {
            episodeId: item.id,
            currentSeconds: durSec,
            durationSeconds: durSec,
            progressPct: 100,
            completed: true,
            updatedAt: Date.now(),
            source: "manual",
          };
        }
        nextWatched = [...toPrepend, ...currentWatched];
      } else {
        nextWatched = currentWatched.filter((id) => !targetIds.has(id));
        for (const id of targetIds) {
          delete nextProgress[id];
          try {
            localStorage.removeItem(`conan_video_pos_${id}`);
          } catch {
            /* ignore */
          }
        }
      }

      setWatched(nextWatched);
      writeList(WATCHED_KEY, nextWatched);
      setProgressMap(nextProgress);
      writeProgressMap(nextProgress);

      if (addedMinutes > 0) {
        const updatedLog = appendMinutesToLog(addedMinutes, readWatchLog());
        if (updatedLog) {
          setWatchLog(updatedLog);
          writeWatchLog(updatedLog);
          const today = getLocalDateKey();
          scheduleWatchDayCloudSync(today, updatedLog[today]);
        }
      }

      for (const item of items.slice(0, 60)) {
        scheduleEpisodeCloudSync(item.id);
      }
    },
    []
  );

  const updatePlaybackProgress = useCallback(
    (
      id: string,
      currentSeconds: number,
      durationSeconds: number,
      source: PlaybackSourceType = "drive"
    ): { justCompleted: boolean; progressPct: number } => {
      if (!Number.isFinite(currentSeconds) || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return { justCompleted: false, progressPct: 0 };
      }

      const cleanCur = Math.max(0, Math.min(durationSeconds, currentSeconds));
      const rawPct = Math.round((cleanCur / durationSeconds) * 100);
      const reachedEnd =
        rawPct >= 90 || (durationSeconds > 90 && durationSeconds - cleanCur <= 45);

      const currentWatched = readList(WATCHED_KEY);
      const currentProgress = readProgressMap();
      const prevEntry = currentProgress[id];
      const wasCompleted = currentWatched.includes(id) || Boolean(prevEntry?.completed);

      const finalCompleted = wasCompleted || reachedEnd;
      const finalPct = finalCompleted ? 100 : Math.min(99, Math.max(prevEntry?.progressPct || 0, rawPct));
      const finalSeconds = finalCompleted
        ? durationSeconds
        : Math.max(prevEntry?.currentSeconds || 0, Math.floor(cleanCur));

      const nextProgress: EpisodeProgressMap = {
        ...currentProgress,
        [id]: {
          episodeId: id,
          currentSeconds: finalSeconds,
          durationSeconds: Math.round(durationSeconds),
          progressPct: finalPct,
          completed: finalCompleted,
          updatedAt: Date.now(),
          source,
        },
      };
      setProgressMap(nextProgress);
      writeProgressMap(nextProgress);

      let justCompleted = false;
      if (finalCompleted && !currentWatched.includes(id)) {
        justCompleted = true;
        const nextWatched = [id, ...currentWatched];
        setWatched(nextWatched);
        writeList(WATCHED_KEY, nextWatched);
      }

      const prevLoggedMins = prevEntry?.currentSeconds ? Math.floor(prevEntry.currentSeconds / 60) : 0;
      const newLoggedMins = Math.floor(finalSeconds / 60);
      const deltaMins = Math.max(0, newLoggedMins - prevLoggedMins);
      if (deltaMins > 0 && deltaMins <= 180) {
        const updatedLog = appendMinutesToLog(deltaMins, readWatchLog());
        if (updatedLog) {
          setWatchLog(updatedLog);
          writeWatchLog(updatedLog);
          const today = getLocalDateKey();
          scheduleWatchDayCloudSync(today, updatedLog[today]);
        }
      }

      scheduleEpisodeCloudSync(id);

      return { justCompleted, progressPct: finalPct };
    },
    []
  );

  return {
    favorites,
    watched,
    watchLog,
    bookmarks,
    watchNotes,
    progressMap,
    toggleFavorite,
    clearFavorites,
    isFavorite,
    addBookmark,
    removeBookmark,
    addWatchNote,
    updateWatchNote,
    deleteWatchNote,
    markWatched,
    unmarkWatched,
    toggleWatched,
    markSeasonWatched,
    updatePlaybackProgress,
  };
}
