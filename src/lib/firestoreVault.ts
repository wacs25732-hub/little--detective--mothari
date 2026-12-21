import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './auth';
import { getEffectiveMemberIdentity, hydrateCachedProfileFromCloud } from './memberProfile';

// Validation Synchronicity constants matching firebase-blueprint.json & firestore.rules
export const BLUEPRINT_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const BLUEPRINT_DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const BLUEPRINT_MAX_ID = 128;
export const BLUEPRINT_MAX_DISPLAY_NAME = 120;
export const BLUEPRINT_MAX_EMAIL = 254;
export const BLUEPRINT_MAX_PHOTO_URL = 500;
export const BLUEPRINT_MAX_LABEL = 140;
export const BLUEPRINT_MAX_NOTE_TITLE = 120;
export const BLUEPRINT_MAX_NOTE_CONTENT = 2000;
export const BLUEPRINT_MAX_SECONDS = 86400;
export const BLUEPRINT_MAX_MINUTES = 1440;

export type WatchNoteCategory = 'note' | 'theory' | 'clue' | 'review';

export type AlertFrequency = 'instant' | 'daily' | 'weekly';

export interface NotificationPreferences {
  emailAlertsEnabled: boolean;
  alertEmail: string;
  browserNotifications: boolean;
  notifyEpisodes: boolean;
  notifyMovies: boolean;
  notifySpecials: boolean;
  notifyCanonOnly: boolean;
  alertFrequency: AlertFrequency;
}

export interface CloudUserProfile {
  uid: string;
  displayName?: string;
  email?: string;
  photoURL?: string;
  phoneMode: boolean;
  language: 'ar' | 'en';
  preferredPlayer: 'drive' | 'mega';
  quizBestPct: number;
  quizzesCompleted: number;
  emailAlertsEnabled?: boolean;
  alertEmail?: string;
  browserNotifications?: boolean;
  notifyEpisodes?: boolean;
  notifyMovies?: boolean;
  notifySpecials?: boolean;
  notifyCanonOnly?: boolean;
  alertFrequency?: AlertFrequency;
}

export interface CloudEpisodeState {
  episodeId: string;
  isFavorite: boolean;
  completed: boolean;
  currentSeconds: number;
  durationSeconds: number;
  progressPct: number;
  source: 'drive' | 'mega' | 'manual';
  updatedAtMs: number;
}

export interface CloudBookmark {
  bookmarkId: string;
  episodeId: string;
  seconds: number;
  label: string;
  createdAtMs: number;
}

export interface CloudWatchNote {
  noteId: string;
  episodeId: string;
  category: WatchNoteCategory;
  title: string;
  content: string;
  timestampSeconds: number | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudLibrarySnapshot {
  profile: CloudUserProfile;
  episodeStates: CloudEpisodeState[];
  bookmarks: CloudBookmark[];
  watchDays: Record<string, number>;
  watchNotes: CloudWatchNote[];
}

export function isValidBlueprintId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= BLUEPRINT_MAX_ID && BLUEPRINT_ID_PATTERN.test(id);
}

export function isValidBlueprintDateKey(key: string): boolean {
  return typeof key === 'string' && key.length === 10 && BLUEPRINT_DATE_KEY_PATTERN.test(key);
}

export function getVerifiedCloudUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) return null;
  return user.uid;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeLocalProfilePrefs(): {
  phoneMode: boolean;
  language: 'ar' | 'en';
  preferredPlayer: 'drive' | 'mega';
  quizBestPct: number;
  quizzesCompleted: number;
} {
  let phoneMode = false;
  let language: 'ar' | 'en' = 'ar';
  let preferredPlayer: 'drive' | 'mega' = 'drive';
  let quizBestPct = 0;
  let quizzesCompleted = 0;

  try {
    phoneMode = localStorage.getItem('conan_phone_mode') === 'true';
    language = localStorage.getItem('app-lang') === 'en' ? 'en' : 'ar';
    preferredPlayer = localStorage.getItem('conan_player_engine') === 'mega' ? 'mega' : 'drive';
    const rawQuiz = JSON.parse(localStorage.getItem('conan_quiz_stats') || '{}');
    if (typeof rawQuiz.bestPct === 'number') {
      quizBestPct = clampInt(rawQuiz.bestPct, 0, 100);
    }
    if (typeof rawQuiz.quizzesCompleted === 'number') {
      quizzesCompleted = clampInt(rawQuiz.quizzesCompleted, 0, 1_000_000);
    }
  } catch {
    /* ignore storage errors */
  }

  return { phoneMode, language, preferredPlayer, quizBestPct, quizzesCompleted };
}

const ensuredParentUids = new Set<string>();

async function ensureParentUserIfNeeded(uid: string): Promise<boolean> {
  if (ensuredParentUids.has(uid)) return true;
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) return false;
  const profile = await ensureUserProfileDoc(user);
  return Boolean(profile);
}

export async function ensureUserProfileDoc(user: User): Promise<CloudUserProfile | null> {
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) {
    return null;
  }

  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const localPrefs = sanitizeLocalProfilePrefs();
  const displayName = (user.displayName || '').trim().slice(0, BLUEPRINT_MAX_DISPLAY_NAME);
  const email = (user.email || '').trim().slice(0, BLUEPRINT_MAX_EMAIL);
  const photoURL = (user.photoURL || '').trim().slice(0, BLUEPRINT_MAX_PHOTO_URL);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const newProfile: CloudUserProfile = {
      uid: user.uid,
      displayName,
      email,
      photoURL,
      phoneMode: localPrefs.phoneMode,
      language: localPrefs.language,
      preferredPlayer: localPrefs.preferredPlayer,
      quizBestPct: localPrefs.quizBestPct,
      quizzesCompleted: localPrefs.quizzesCompleted,
    };

    try {
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    ensuredParentUids.add(user.uid);
    return newProfile;
  }

  const data = snap.data();
  const cloudQuizBest = clampInt(Number(data.quizBestPct || 0), 0, 100);
  const cloudQuizzesDone = clampInt(Number(data.quizzesCompleted || 0), 0, 1_000_000);

  const cloudDisplayName =
    typeof data.displayName === 'string' ? data.displayName.trim().slice(0, BLUEPRINT_MAX_DISPLAY_NAME) : '';
  const cloudPhotoURL =
    typeof data.photoURL === 'string' ? data.photoURL.trim().slice(0, BLUEPRINT_MAX_PHOTO_URL) : '';

  const resolvedDisplayName = cloudDisplayName || displayName;
  const resolvedPhotoURL = cloudPhotoURL || photoURL;

  const profile: CloudUserProfile = {
    uid: user.uid,
    displayName: resolvedDisplayName,
    email: typeof data.email === 'string' && data.email.trim() ? data.email : email,
    photoURL: resolvedPhotoURL,
    phoneMode: typeof data.phoneMode === 'boolean' ? data.phoneMode : localPrefs.phoneMode,
    language: data.language === 'en' ? 'en' : 'ar',
    preferredPlayer: data.preferredPlayer === 'mega' ? 'mega' : 'drive',
    quizBestPct: Math.max(cloudQuizBest, localPrefs.quizBestPct),
    quizzesCompleted: Math.max(cloudQuizzesDone, localPrefs.quizzesCompleted),
    emailAlertsEnabled: typeof data.emailAlertsEnabled === 'boolean' ? data.emailAlertsEnabled : undefined,
    alertEmail: typeof data.alertEmail === 'string' ? data.alertEmail.slice(0, BLUEPRINT_MAX_EMAIL) : undefined,
    browserNotifications: typeof data.browserNotifications === 'boolean' ? data.browserNotifications : undefined,
    notifyEpisodes: typeof data.notifyEpisodes === 'boolean' ? data.notifyEpisodes : undefined,
    notifyMovies: typeof data.notifyMovies === 'boolean' ? data.notifyMovies : undefined,
    notifySpecials: typeof data.notifySpecials === 'boolean' ? data.notifySpecials : undefined,
    notifyCanonOnly: typeof data.notifyCanonOnly === 'boolean' ? data.notifyCanonOnly : undefined,
    alertFrequency:
      data.alertFrequency === 'daily' || data.alertFrequency === 'weekly' || data.alertFrequency === 'instant'
        ? data.alertFrequency
        : undefined,
  };

  // Sync custom cloud identity into local cache (never overwrite custom values back to Google defaults)
  hydrateCachedProfileFromCloud(user, cloudDisplayName, cloudPhotoURL);

  const updates: Record<string, unknown> = {};
  if (!cloudDisplayName && displayName) updates.displayName = displayName;
  if (!cloudPhotoURL && photoURL) updates.photoURL = photoURL;
  if (!data.email && email) updates.email = email;
  if (profile.quizBestPct > cloudQuizBest) updates.quizBestPct = profile.quizBestPct;
  if (profile.quizzesCompleted > cloudQuizzesDone) updates.quizzesCompleted = profile.quizzesCompleted;

  if (Object.keys(updates).length > 0) {
    try {
      await updateDoc(userRef, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  ensuredParentUids.add(user.uid);
  return profile;
}

export async function loadCloudLibrary(user: User): Promise<CloudLibrarySnapshot | null> {
  const profile = await ensureUserProfileDoc(user);
  if (!profile) return null;

  const uid = user.uid;
  const statesPath = `users/${uid}/episodeStates`;
  const bookmarksPath = `users/${uid}/bookmarks`;
  const watchDaysPath = `users/${uid}/watchDays`;
  const watchNotesPath = `users/${uid}/watchNotes`;

  try {
    const [statesSnap, bookmarksSnap, watchDaysSnap, watchNotesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'episodeStates'), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, 'users', uid, 'bookmarks'), where('ownerId', '==', uid), limit(300))),
      getDocs(query(collection(db, 'users', uid, 'watchDays'), where('ownerId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'users', uid, 'watchNotes'), where('ownerId', '==', uid), limit(300))),
    ]);

    const episodeStates: CloudEpisodeState[] = [];
    statesSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!isValidBlueprintId(docSnap.id)) return;
      const updatedTs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now();
      const source = d.source === 'drive' || d.source === 'mega' ? d.source : 'manual';
      episodeStates.push({
        episodeId: docSnap.id,
        isFavorite: Boolean(d.isFavorite),
        completed: Boolean(d.completed),
        currentSeconds: clampInt(Number(d.currentSeconds || 0), 0, BLUEPRINT_MAX_SECONDS),
        durationSeconds: clampInt(Number(d.durationSeconds || 0), 0, BLUEPRINT_MAX_SECONDS),
        progressPct: clampInt(Number(d.progressPct || 0), 0, 100),
        source,
        updatedAtMs: updatedTs,
      });
    });

    const bookmarks: CloudBookmark[] = [];
    bookmarksSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!isValidBlueprintId(docSnap.id) || typeof d.episodeId !== 'string' || !isValidBlueprintId(d.episodeId)) {
        return;
      }
      const label = typeof d.label === 'string' ? d.label.trim().slice(0, BLUEPRINT_MAX_LABEL) : '';
      if (!label) return;
      const createdTs = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
      bookmarks.push({
        bookmarkId: docSnap.id,
        episodeId: d.episodeId,
        seconds: clampInt(Number(d.seconds || 0), 0, BLUEPRINT_MAX_SECONDS),
        label,
        createdAtMs: createdTs,
      });
    });

    const watchDays: Record<string, number> = {};
    watchDaysSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!isValidBlueprintDateKey(docSnap.id)) return;
      const mins = clampInt(Number(d.minutes || 0), 0, BLUEPRINT_MAX_MINUTES);
      if (mins > 0) watchDays[docSnap.id] = mins;
    });

    const watchNotes: CloudWatchNote[] = [];
    watchNotesSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!isValidBlueprintId(docSnap.id) || typeof d.episodeId !== 'string' || !isValidBlueprintId(d.episodeId)) {
        return;
      }
      const content = typeof d.content === 'string' ? d.content.trim().slice(0, BLUEPRINT_MAX_NOTE_CONTENT) : '';
      if (!content) return;
      const title = typeof d.title === 'string' ? d.title.trim().slice(0, BLUEPRINT_MAX_NOTE_TITLE) : '';
      const category: WatchNoteCategory =
        d.category === 'theory' || d.category === 'clue' || d.category === 'review' ? d.category : 'note';
      const rawTs = typeof d.timestampSeconds === 'number' && Number.isFinite(d.timestampSeconds) ? Math.round(d.timestampSeconds) : -1;
      const timestampSeconds = rawTs >= 0 ? clampInt(rawTs, 0, BLUEPRINT_MAX_SECONDS) : null;
      const createdAtMs = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
      const updatedAtMs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : createdAtMs;
      watchNotes.push({
        noteId: docSnap.id,
        episodeId: d.episodeId,
        category,
        title,
        content,
        timestampSeconds,
        createdAtMs,
        updatedAtMs,
      });
    });

    return { profile, episodeStates, bookmarks, watchDays, watchNotes };
  } catch (error) {
    // Identify collection context cleanly
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errMsg.includes('bookmarks')) {
      handleFirestoreError(error, OperationType.LIST, bookmarksPath);
    } else if (errMsg.includes('watchDays')) {
      handleFirestoreError(error, OperationType.LIST, watchDaysPath);
    } else if (errMsg.includes('watchNotes')) {
      handleFirestoreError(error, OperationType.LIST, watchNotesPath);
    } else {
      handleFirestoreError(error, OperationType.LIST, statesPath);
    }
  }
}

export async function syncEpisodeStateToCloud(
  uid: string,
  episodeId: string,
  state: {
    isFavorite: boolean;
    completed: boolean;
    currentSeconds: number;
    durationSeconds: number;
    progressPct: number;
    source: 'drive' | 'mega' | 'manual';
  }
): Promise<void> {
  if (!isValidBlueprintId(uid) || !isValidBlueprintId(episodeId)) return;
  const hasParent = await ensureParentUserIfNeeded(uid);
  if (!hasParent) return;
  const docPath = `users/${uid}/episodeStates/${episodeId}`;
  const ref = doc(db, 'users', uid, 'episodeStates', episodeId);

  const payload = {
    isFavorite: Boolean(state.isFavorite),
    completed: Boolean(state.completed),
    currentSeconds: clampInt(state.currentSeconds, 0, BLUEPRINT_MAX_SECONDS),
    durationSeconds: clampInt(state.durationSeconds, 0, BLUEPRINT_MAX_SECONDS),
    progressPct: clampInt(state.progressPct, 0, 100),
    source: state.source === 'drive' || state.source === 'mega' ? state.source : 'manual',
    updatedAt: serverTimestamp(),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerId: uid,
        episodeId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}

export async function syncBookmarkToCloud(
  uid: string,
  bookmark: { id: string; episodeId: string; seconds: number; label: string }
): Promise<void> {
  if (!isValidBlueprintId(uid) || !isValidBlueprintId(bookmark.id) || !isValidBlueprintId(bookmark.episodeId)) {
    return;
  }
  const hasParent = await ensureParentUserIfNeeded(uid);
  if (!hasParent) return;
  const cleanLabel = bookmark.label.trim().slice(0, BLUEPRINT_MAX_LABEL);
  if (!cleanLabel) return;

  const docPath = `users/${uid}/bookmarks/${bookmark.id}`;
  const ref = doc(db, 'users', uid, 'bookmarks', bookmark.id);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        seconds: clampInt(bookmark.seconds, 0, BLUEPRINT_MAX_SECONDS),
        label: cleanLabel,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerId: uid,
        bookmarkId: bookmark.id,
        episodeId: bookmark.episodeId,
        seconds: clampInt(bookmark.seconds, 0, BLUEPRINT_MAX_SECONDS),
        label: cleanLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}

export async function deleteBookmarkFromCloud(uid: string, bookmarkId: string): Promise<void> {
  if (!isValidBlueprintId(uid) || !isValidBlueprintId(bookmarkId)) return;
  const docPath = `users/${uid}/bookmarks/${bookmarkId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bookmarks', bookmarkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncWatchNoteToCloud(
  uid: string,
  note: {
    id: string;
    episodeId: string;
    category: WatchNoteCategory;
    title: string;
    content: string;
    timestampSeconds: number | null;
  }
): Promise<void> {
  if (!isValidBlueprintId(uid) || !isValidBlueprintId(note.id) || !isValidBlueprintId(note.episodeId)) {
    return;
  }
  const cleanContent = note.content.trim().slice(0, BLUEPRINT_MAX_NOTE_CONTENT);
  if (!cleanContent) return;
  const cleanTitle = note.title.trim().slice(0, BLUEPRINT_MAX_NOTE_TITLE);
  const cleanCategory: WatchNoteCategory =
    note.category === 'theory' || note.category === 'clue' || note.category === 'review'
      ? note.category
      : 'note';
  const cleanTs =
    typeof note.timestampSeconds === 'number' && Number.isFinite(note.timestampSeconds) && note.timestampSeconds >= 0
      ? clampInt(note.timestampSeconds, 0, BLUEPRINT_MAX_SECONDS)
      : -1;

  const hasParent = await ensureParentUserIfNeeded(uid);
  if (!hasParent) return;
  const docPath = `users/${uid}/watchNotes/${note.id}`;
  const ref = doc(db, 'users', uid, 'watchNotes', note.id);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        category: cleanCategory,
        title: cleanTitle,
        content: cleanContent,
        timestampSeconds: cleanTs,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerId: uid,
        noteId: note.id,
        episodeId: note.episodeId,
        category: cleanCategory,
        title: cleanTitle,
        content: cleanContent,
        timestampSeconds: cleanTs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}

export async function deleteWatchNoteFromCloud(uid: string, noteId: string): Promise<void> {
  if (!isValidBlueprintId(uid) || !isValidBlueprintId(noteId)) return;
  const docPath = `users/${uid}/watchNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncWatchDayToCloud(
  uid: string,
  dateKey: string,
  minutes: number
): Promise<void> {
  if (!isValidBlueprintId(uid) || !isValidBlueprintDateKey(dateKey)) return;
  const hasParent = await ensureParentUserIfNeeded(uid);
  if (!hasParent) return;
  const cleanMinutes = clampInt(minutes, 0, BLUEPRINT_MAX_MINUTES);
  const docPath = `users/${uid}/watchDays/${dateKey}`;
  const ref = doc(db, 'users', uid, 'watchDays', dateKey);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        minutes: cleanMinutes,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerId: uid,
        dateKey,
        minutes: cleanMinutes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}

export async function updateUserPreferencesInCloud(
  uid: string,
  partial: Partial<
    Pick<
      CloudUserProfile,
      | 'phoneMode'
      | 'language'
      | 'preferredPlayer'
      | 'quizBestPct'
      | 'quizzesCompleted'
      | 'emailAlertsEnabled'
      | 'alertEmail'
      | 'browserNotifications'
      | 'notifyEpisodes'
      | 'notifyMovies'
      | 'notifySpecials'
      | 'notifyCanonOnly'
      | 'alertFrequency'
    >
  >
): Promise<void> {
  if (!isValidBlueprintId(uid)) return;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof partial.phoneMode === 'boolean') updates.phoneMode = partial.phoneMode;
  if (partial.language === 'ar' || partial.language === 'en') updates.language = partial.language;
  if (partial.preferredPlayer === 'drive' || partial.preferredPlayer === 'mega') {
    updates.preferredPlayer = partial.preferredPlayer;
  }
  if (typeof partial.quizBestPct === 'number') {
    updates.quizBestPct = clampInt(partial.quizBestPct, 0, 100);
  }
  if (typeof partial.quizzesCompleted === 'number') {
    updates.quizzesCompleted = clampInt(partial.quizzesCompleted, 0, 1_000_000);
  }
  if (typeof partial.emailAlertsEnabled === 'boolean') {
    updates.emailAlertsEnabled = partial.emailAlertsEnabled;
  }
  if (typeof partial.alertEmail === 'string') {
    updates.alertEmail = partial.alertEmail.trim().slice(0, BLUEPRINT_MAX_EMAIL);
  }
  if (typeof partial.browserNotifications === 'boolean') {
    updates.browserNotifications = partial.browserNotifications;
  }
  if (typeof partial.notifyEpisodes === 'boolean') {
    updates.notifyEpisodes = partial.notifyEpisodes;
  }
  if (typeof partial.notifyMovies === 'boolean') {
    updates.notifyMovies = partial.notifyMovies;
  }
  if (typeof partial.notifySpecials === 'boolean') {
    updates.notifySpecials = partial.notifySpecials;
  }
  if (typeof partial.notifyCanonOnly === 'boolean') {
    updates.notifyCanonOnly = partial.notifyCanonOnly;
  }
  if (
    partial.alertFrequency === 'instant' ||
    partial.alertFrequency === 'daily' ||
    partial.alertFrequency === 'weekly'
  ) {
    updates.alertFrequency = partial.alertFrequency;
  }

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    await updateDoc(userRef, updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export interface CloudDetectiveLeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL: string;
  totalXp: number;
  gamesPlayed: number;
  bestStreak: number;
  casesSolved: number;
  quizBestPct: number;
  updatedAtMs: number;
}

export async function syncDetectiveLeaderboardToCloud(stats: {
  totalXp: number;
  gamesPlayed: number;
  bestStreak: number;
  casesSolved: number;
  quizBestPct: number;
}): Promise<CloudDetectiveLeaderboardEntry | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) {
    return null;
  }

  // Parent /users/{uid} must exist per hasParentUser(userId) in firestore.rules
  await ensureUserProfileDoc(user);

  const uid = user.uid;
  const docPath = `detectiveLeaderboard/${uid}`;
  const ref = doc(db, 'detectiveLeaderboard', uid);

  const identity = getEffectiveMemberIdentity(user, 'Detective');
  const displayName = (identity.displayName || 'Detective').slice(0, 60);
  const photoURL = (identity.photoURL || '').trim().slice(0, BLUEPRINT_MAX_PHOTO_URL);

  const localXp = clampInt(stats.totalXp, 0, 10_000_000);
  const localGames = clampInt(stats.gamesPlayed, 0, 1_000_000);
  const localStreak = clampInt(stats.bestStreak, 0, 10_000);
  const localCases = clampInt(stats.casesSolved, 0, 100_000);
  const localQuiz = clampInt(stats.quizBestPct, 0, 100);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (!existingSnap.exists()) {
    const initialEntry = {
      uid,
      displayName,
      photoURL,
      totalXp: localXp,
      gamesPlayed: localGames,
      bestStreak: localStreak,
      casesSolved: localCases,
      quizBestPct: localQuiz,
    };
    try {
      await setDoc(ref, {
        ...initialEntry,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
    return { ...initialEntry, updatedAtMs: Date.now() };
  }

  const prev = existingSnap.data();
  const merged = {
    displayName,
    photoURL,
    totalXp: clampInt(Math.max(Number(prev.totalXp || 0), localXp), 0, 10_000_000),
    gamesPlayed: clampInt(Math.max(Number(prev.gamesPlayed || 0), localGames), 0, 1_000_000),
    bestStreak: clampInt(Math.max(Number(prev.bestStreak || 0), localStreak), 0, 10_000),
    casesSolved: clampInt(Math.max(Number(prev.casesSolved || 0), localCases), 0, 100_000),
    quizBestPct: clampInt(Math.max(Number(prev.quizBestPct || 0), localQuiz), 0, 100),
  };

  try {
    await updateDoc(ref, {
      ...merged,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return {
    uid,
    ...merged,
    updatedAtMs: Date.now(),
  };
}

export async function fetchDetectiveLeaderboard(
  maxEntries = 25
): Promise<CloudDetectiveLeaderboardEntry[]> {
  const safeLimit = clampInt(maxEntries, 1, 50);
  const pathForList = 'detectiveLeaderboard';
  try {
    const q = query(
      collection(db, pathForList),
      orderBy('totalXp', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    const entries: CloudDetectiveLeaderboardEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!isValidBlueprintId(docSnap.id)) return;
      const displayName =
        typeof d.displayName === 'string' && d.displayName.trim()
          ? d.displayName.trim().slice(0, 60)
          : 'Detective';
      entries.push({
        uid: docSnap.id,
        displayName,
        photoURL: typeof d.photoURL === 'string' ? d.photoURL.slice(0, BLUEPRINT_MAX_PHOTO_URL) : '',
        totalXp: clampInt(Number(d.totalXp || 0), 0, 10_000_000),
        gamesPlayed: clampInt(Number(d.gamesPlayed || 0), 0, 1_000_000),
        bestStreak: clampInt(Number(d.bestStreak || 0), 0, 10_000),
        casesSolved: clampInt(Number(d.casesSolved || 0), 0, 100_000),
        quizBestPct: clampInt(Number(d.quizBestPct || 0), 0, 100),
        updatedAtMs: d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : 0,
      });
    });
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

