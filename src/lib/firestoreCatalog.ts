import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { Episode, MediaLink, Show } from "../types";
import { auth, db, handleFirestoreError, OperationType } from "./auth";
import { isValidBlueprintId } from "./firestoreVault";
import { PURGED_DEMO_EPISODE_ID_SET } from "./initialData";
import { sanitizeImageRef } from "../utils";

export const PRIMARY_ADMIN_EMAIL = "wacs25732@gmail.com";

const ALLOWED_SHOW_STATUSES = new Set(["ongoing", "completed", "coming_soon"]);
const ALLOWED_EPISODE_TYPES = new Set([
  "manga",
  "filler",
  "anime_original",
  "mixed",
  "special",
  "movie",
  "",
]);

export interface CatalogStaffStatus {
  signedIn: boolean;
  emailVerified: boolean;
  isStaff: boolean;
  isPrimaryAdmin: boolean;
  uid: string | null;
  email: string | null;
}

export interface CatalogLoadResult {
  seeded: boolean;
  shows: Show[];
  tombstones: Set<string>;
  purgedDemoEpisodeIds: string[];
}

export interface CatalogStaffRecord {
  uid: string;
  role: "admin" | "moderator";
  label: string;
  grantedBy: string;
}

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

export function sanitizeMediaLinks(raw: unknown): MediaLink[] {
  if (!Array.isArray(raw)) return [];
  const out: MediaLink[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const url = clampStr((item as MediaLink).url, 2000);
    if (!url) continue;
    const quality = clampStr((item as MediaLink).quality, 60) || "Link";
    out.push({ quality, url });
    if (out.length >= 20) break;
  }
  return out;
}

function normalizeShowStatus(val: unknown): "ongoing" | "completed" | "coming_soon" {
  if (typeof val === "string" && ALLOWED_SHOW_STATUSES.has(val)) {
    return val as "ongoing" | "completed" | "coming_soon";
  }
  return "ongoing";
}

function normalizeEpisodeType(val: unknown): string {
  if (typeof val === "string" && ALLOWED_EPISODE_TYPES.has(val)) {
    return val;
  }
  return "";
}

function sortEpisodesStable(episodes: Episode[]): Episode[] {
  return [...episodes].sort((a, b) => {
    const oa = a.orderIndex ?? 0;
    const ob = b.orderIndex ?? 0;
    const aIsTs = oa >= 1_000_000_000_000;
    const bIsTs = ob >= 1_000_000_000_000;
    if (aIsTs && !bIsTs) return -1;
    if (!aIsTs && bIsTs) return 1;
    if (aIsTs && bIsTs && oa !== ob) return ob - oa;
    if (oa !== ob) return oa - ob;
    if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
    return b.episodeNumber - a.episodeNumber;
  });
}

function toShowDocData(show: Show, uid: string, includeCreatedAt: boolean): Record<string, unknown> {
  const genres = Array.isArray(show.genres)
    ? show.genres
        .filter((g) => typeof g === "string" && g.trim())
        .map((g) => g.trim().slice(0, 60))
        .slice(0, 20)
    : ["المحقق كونان"];
  const base: Record<string, unknown> = {
    id: show.id,
    title: clampStr(show.title, 200) || show.id,
    description: clampStr(show.description, 3000),
    coverImage: clampStr(sanitizeImageRef(show.coverImage), 250000),
    releaseYear: clampStr(show.releaseYear || "", 20),
    status: normalizeShowStatus(show.status),
    imdbRating: clampStr(show.imdbRating || "", 16),
    genres,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

function toEpisodeDocData(
  showId: string,
  ep: Episode,
  uid: string,
  includeCreatedAt: boolean
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: ep.id,
    showId,
    title: clampStr(ep.title, 300) || `Episode ${ep.episodeNumber || 1}`,
    link: clampStr(ep.link || "", 2000),
    seasonNumber: clampInt(ep.seasonNumber, 0, 500, 1),
    episodeNumber: clampInt(ep.episodeNumber, 0, 100000, 1),
    watchLinks: sanitizeMediaLinks(ep.watchLinks),
    downloadLinks: sanitizeMediaLinks(ep.downloadLinks),
    staff: clampStr(ep.staff || "", 300),
    description: clampStr(ep.description || "", 4000),
    type: normalizeEpisodeType(ep.type),
    coverImage: clampStr(sanitizeImageRef(ep.coverImage), 250000),
    duration: clampStr(ep.duration || "", 40),
    releaseDate: clampStr(ep.releaseDate || "", 40),
    status: ep.status === "draft" ? "draft" : "published",
    arc: clampStr(ep.arc || "", 200),
    orderIndex: clampInt(ep.orderIndex, 0, 9_000_000_000_000_000, 0),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

export async function checkCatalogStaffStatus(overrideUser?: User | null): Promise<CatalogStaffStatus> {
  const user = overrideUser !== undefined ? overrideUser : auth.currentUser;
  if (!user || !isValidBlueprintId(user.uid)) {
    return {
      signedIn: false,
      emailVerified: false,
      isStaff: false,
      isPrimaryAdmin: false,
      uid: null,
      email: null,
    };
  }
  const email = (user.email || "").trim().toLowerCase();
  const emailVerified = Boolean(user.emailVerified);
  if (!emailVerified) {
    return {
      signedIn: true,
      emailVerified: false,
      isStaff: false,
      isPrimaryAdmin: false,
      uid: user.uid,
      email: user.email || null,
    };
  }

  if (email === PRIMARY_ADMIN_EMAIL) {
    return {
      signedIn: true,
      emailVerified: true,
      isStaff: true,
      isPrimaryAdmin: true,
      uid: user.uid,
      email: user.email || null,
    };
  }

  try {
    const staffSnap = await getDoc(doc(db, "catalogStaff", user.uid));
    return {
      signedIn: true,
      emailVerified: true,
      isStaff: staffSnap.exists(),
      isPrimaryAdmin: false,
      uid: user.uid,
      email: user.email || null,
    };
  } catch {
    return {
      signedIn: true,
      emailVerified: true,
      isStaff: false,
      isPrimaryAdmin: false,
      uid: user.uid,
      email: user.email || null,
    };
  }
}

export async function loadCatalogFromFirestore(includeStaffNotes = false): Promise<CatalogLoadResult> {
  const metaRef = doc(db, "catalogMeta", "catalog_v1");
  let metaSnap;
  try {
    metaSnap = await getDoc(metaRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, "catalogMeta/catalog_v1");
  }

  const seeded = Boolean(metaSnap.exists() && metaSnap.data()?.seeded === true);

  let tombSnap;
  try {
    tombSnap = await getDocs(query(collection(db, "catalogTombstones"), limit(1500)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "catalogTombstones");
  }

  const tombstones = new Set<string>();
  tombSnap.forEach((d) => {
    if (isValidBlueprintId(d.id)) tombstones.add(d.id);
  });

  if (!seeded) {
    return { seeded: false, shows: [], tombstones, purgedDemoEpisodeIds: [] };
  }

  let showsSnap;
  try {
    showsSnap = await getDocs(query(collection(db, "catalogShows"), limit(50)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "catalogShows");
  }

  const notesMap = new Map<string, string>();
  if (includeStaffNotes) {
    try {
      const notesSnap = await getDocs(query(collection(db, "catalogEpisodeNotes"), limit(2000)));
      notesSnap.forEach((docSnap) => {
        const noteText = docSnap.data()?.adminNotes;
        if (typeof noteText === "string" && noteText) {
          notesMap.set(docSnap.id, noteText);
        }
      });
    } catch {
      /* ignore if caller lacks staff privilege */
    }
  }

  const showDocs = showsSnap.docs.filter((d) => isValidBlueprintId(d.id));
  const shows = await Promise.all(
    showDocs.map(async (showDoc) => {
      const sd = showDoc.data();
      let epsSnap;
      try {
        epsSnap = await getDocs(
          query(
            collection(db, "catalogShows", showDoc.id, "episodes"),
            where("showId", "==", showDoc.id),
            limit(2000)
          )
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, `catalogShows/${showDoc.id}/episodes`);
      }

      const episodes: Episode[] = [];
      const showPurgedIds: string[] = [];
      epsSnap.forEach((epDoc) => {
        if (!isValidBlueprintId(epDoc.id) || tombstones.has(epDoc.id)) return;
        const ed = epDoc.data();
        const epNum = Number(ed.episodeNumber || 1);
        const isUnwantedDemo =
          PURGED_DEMO_EPISODE_ID_SET.has(epDoc.id) ||
          (showDoc.id === "conan-episodes" &&
            epDoc.id.startsWith("conan-ep-") &&
            epNum !== 1223 &&
            epNum !== 1224);
        if (isUnwantedDemo) {
          showPurgedIds.push(epDoc.id);
          return;
        }
        const watchLinks = sanitizeMediaLinks(ed.watchLinks);
        const downloadLinks = sanitizeMediaLinks(ed.downloadLinks);
        episodes.push({
          id: epDoc.id,
          showId: showDoc.id,
          title: typeof ed.title === "string" ? ed.title : "",
          link: typeof ed.link === "string" ? ed.link : watchLinks[0]?.url || "",
          seasonNumber: Number(ed.seasonNumber || 1),
          episodeNumber: Number(ed.episodeNumber || 1),
          watchLinks,
          downloadLinks,
          staff: typeof ed.staff === "string" ? ed.staff : "",
          description: typeof ed.description === "string" ? ed.description : "",
          type: typeof ed.type === "string" ? ed.type : "",
          coverImage: sanitizeImageRef(typeof ed.coverImage === "string" ? ed.coverImage : ""),
          duration: typeof ed.duration === "string" ? ed.duration : "",
          releaseDate: typeof ed.releaseDate === "string" ? ed.releaseDate : "",
          status: ed.status === "draft" ? "draft" : "published",
          arc: typeof ed.arc === "string" ? ed.arc : "",
          orderIndex: typeof ed.orderIndex === "number" ? ed.orderIndex : 0,
          ...(notesMap.has(epDoc.id) ? { adminNotes: notesMap.get(epDoc.id) } : {}),
        });
      });

      const show: Show = {
        id: showDoc.id,
        title: typeof sd.title === "string" ? sd.title : showDoc.id,
        description: typeof sd.description === "string" ? sd.description : "",
        coverImage: sanitizeImageRef(typeof sd.coverImage === "string" ? sd.coverImage : ""),
        releaseYear: typeof sd.releaseYear === "string" ? sd.releaseYear : "1996",
        status: normalizeShowStatus(sd.status),
        imdbRating: typeof sd.imdbRating === "string" ? sd.imdbRating : "8.5",
        genres: Array.isArray(sd.genres)
          ? sd.genres.filter((g): g is string => typeof g === "string")
          : ["المحقق كونان"],
        episodes: sortEpisodesStable(episodes),
      };
      return { show, purgedIds: showPurgedIds };
    })
  );

  const purgedDemoEpisodeIds: string[] = [];
  const cleanedShows = shows.map((entry) => {
    purgedDemoEpisodeIds.push(...entry.purgedIds);
    return entry.show;
  });

  // Keep consistent canonical order (conan-episodes first, conan-movies second)
  cleanedShows.sort((a, b) => {
    if (a.id === "conan-episodes") return -1;
    if (b.id === "conan-episodes") return 1;
    if (a.id === "conan-movies") return -1;
    if (b.id === "conan-movies") return 1;
    return a.id.localeCompare(b.id);
  });

  return { seeded: true, shows: cleanedShows, tombstones, purgedDemoEpisodeIds };
}

export function subscribeCatalogUpdates(
  onRefreshRequested: () => void
): () => void {
  let debounceTimer: number | null = null;
  let initialMetaSeen = false;
  let initialTombSeen = false;
  let initialShowsSeen = false;
  const subUnsubs = new Map<string, () => void>();

  const scheduleRefresh = () => {
    if (!initialMetaSeen || !initialTombSeen || !initialShowsSeen) return;
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      onRefreshRequested();
    }, 120);
  };

  const unsubMeta = onSnapshot(
    doc(db, "catalogMeta", "catalog_v1"),
    () => {
      const wasInitial = !initialMetaSeen;
      initialMetaSeen = true;
      if (!wasInitial) scheduleRefresh();
    },
    (err) => {
      console.warn("Firestore catalogMeta listener warning:", err?.message || err);
    }
  );

  const unsubTomb = onSnapshot(
    query(collection(db, "catalogTombstones"), limit(1500)),
    () => {
      const wasInitial = !initialTombSeen;
      initialTombSeen = true;
      if (!wasInitial) scheduleRefresh();
    },
    (err) => {
      console.warn("Firestore catalogTombstones listener warning:", err?.message || err);
    }
  );

  const unsubShows = onSnapshot(
    query(collection(db, "catalogShows"), limit(50)),
    (snap) => {
      const activeShowIds = new Set<string>();
      snap.docs.forEach((d) => {
        if (!isValidBlueprintId(d.id)) return;
        activeShowIds.add(d.id);
        if (!subUnsubs.has(d.id)) {
          let initialEpSeen = false;
          const unsubEp = onSnapshot(
            query(
              collection(db, "catalogShows", d.id, "episodes"),
              where("showId", "==", d.id),
              limit(2000)
            ),
            () => {
              if (!initialEpSeen) {
                initialEpSeen = true;
                return;
              }
              scheduleRefresh();
            },
            (err) => {
              console.warn(`Firestore episodes listener warning (${d.id}):`, err?.message || err);
            }
          );
          subUnsubs.set(d.id, unsubEp);
        }
      });

      for (const [id, unsub] of subUnsubs.entries()) {
        if (!activeShowIds.has(id)) {
          unsub();
          subUnsubs.delete(id);
        }
      }

      const wasInitial = !initialShowsSeen;
      initialShowsSeen = true;
      if (!wasInitial) scheduleRefresh();
    },
    (err) => {
      console.warn("Firestore catalogShows listener warning:", err?.message || err);
    }
  );

  return () => {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    unsubMeta();
    unsubTomb();
    unsubShows();
    for (const unsub of subUnsubs.values()) {
      unsub();
    }
    subUnsubs.clear();
  };
}

export async function ensureShowDocInFirestore(show: Show, uid: string): Promise<void> {
  if (!isValidBlueprintId(show.id) || !isValidBlueprintId(uid)) return;
  const showPath = `catalogShows/${show.id}`;
  const showRef = doc(db, "catalogShows", show.id);
  try {
    const snap = await getDoc(showRef);
    if (snap.exists()) return;
    await setDoc(showRef, toShowDocData(show, uid, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, showPath);
  }
}

export async function upsertShowInFirestore(show: Show): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isStaff || !status.uid || !isValidBlueprintId(show.id)) {
    throw new Error("CLOUD_STAFF_AUTH_REQUIRED");
  }
  const showPath = `catalogShows/${show.id}`;
  const showRef = doc(db, "catalogShows", show.id);
  try {
    const snap = await getDoc(showRef);
    if (snap.exists()) {
      await updateDoc(showRef, toShowDocData(show, status.uid, false));
    } else {
      await setDoc(showRef, toShowDocData(show, status.uid, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, showPath);
  }
}

export async function upsertEpisodeInFirestore(show: Show, ep: Episode): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isStaff || !status.uid || !isValidBlueprintId(show.id) || !isValidBlueprintId(ep.id)) {
    throw new Error("CLOUD_STAFF_AUTH_REQUIRED");
  }

  const uid = status.uid;
  await ensureShowDocInFirestore(show, uid);

  const epPath = `catalogShows/${show.id}/episodes/${ep.id}`;
  const epRef = doc(db, "catalogShows", show.id, "episodes", ep.id);

  try {
    const existingSnap = await getDoc(epRef);
    if (existingSnap.exists()) {
      await updateDoc(epRef, toEpisodeDocData(show.id, ep, uid, false));
    } else {
      await setDoc(epRef, toEpisodeDocData(show.id, ep, uid, true));
    }

    // Clear tombstone if this episode ID is being created/restored
    const tombRef = doc(db, "catalogTombstones", ep.id);
    const tombSnap = await getDoc(tombRef);
    if (tombSnap.exists()) {
      await deleteDoc(tombRef);
    }

    // Staff-only internal notes stored strictly in isolated collection
    const cleanNotes = clampStr(ep.adminNotes || "", 4000);
    const noteRef = doc(db, "catalogEpisodeNotes", ep.id);
    const noteSnap = await getDoc(noteRef);
    if (cleanNotes) {
      if (noteSnap.exists()) {
        await updateDoc(noteRef, {
          adminNotes: cleanNotes,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(noteRef, {
          episodeId: ep.id,
          adminNotes: cleanNotes,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (noteSnap.exists()) {
      await deleteDoc(noteRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, epPath);
  }
}

export async function toggleEpisodeStatusInFirestore(
  show: Show,
  ep: Episode,
  nextStatus: "published" | "draft"
): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isStaff || !status.uid || !isValidBlueprintId(show.id) || !isValidBlueprintId(ep.id)) {
    throw new Error("CLOUD_STAFF_AUTH_REQUIRED");
  }

  const uid = status.uid;
  const epPath = `catalogShows/${show.id}/episodes/${ep.id}`;
  const epRef = doc(db, "catalogShows", show.id, "episodes", ep.id);

  try {
    const snap = await getDoc(epRef);
    if (snap.exists()) {
      await updateDoc(epRef, {
        status: nextStatus,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await upsertEpisodeInFirestore(show, { ...ep, status: nextStatus });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, epPath);
  }
}

export async function reorderShowEpisodesInFirestore(show: Show, episodes: Episode[]): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isStaff || !status.uid || !isValidBlueprintId(show.id)) {
    throw new Error("CLOUD_STAFF_AUTH_REQUIRED");
  }

  const uid = status.uid;
  await ensureShowDocInFirestore(show, uid);

  for (let i = 0; i < episodes.length; i += 400) {
    const chunk = episodes.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const ep of chunk) {
      if (!isValidBlueprintId(ep.id)) continue;
      const epRef = doc(db, "catalogShows", show.id, "episodes", ep.id);
      const snap = await getDoc(epRef);
      if (snap.exists()) {
        batch.update(epRef, {
          orderIndex: clampInt(ep.orderIndex, 0, 9_000_000_000_000_000, 0),
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(epRef, toEpisodeDocData(show.id, ep, uid, true));
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `catalogShows/${show.id}/episodes`);
    }
  }
}

export async function deleteEpisodeFromFirestore(
  showId: string,
  episodeId: string
): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isStaff || !status.uid || !isValidBlueprintId(episodeId)) {
    throw new Error("CLOUD_STAFF_AUTH_REQUIRED");
  }
  const uid = status.uid;
  const cleanShowId = isValidBlueprintId(showId) ? showId : "conan-episodes";

  const tombPath = `catalogTombstones/${episodeId}`;
  const tombRef = doc(db, "catalogTombstones", episodeId);
  try {
    const tombSnap = await getDoc(tombRef);
    if (tombSnap.exists()) {
      await updateDoc(tombRef, {
        showId: cleanShowId,
        deletedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(tombRef, {
        episodeId,
        showId: cleanShowId,
        deletedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const epRef = doc(db, "catalogShows", cleanShowId, "episodes", episodeId);
    const epSnap = await getDoc(epRef);
    if (epSnap.exists()) {
      await deleteDoc(epRef);
    }

    const noteRef = doc(db, "catalogEpisodeNotes", episodeId);
    const noteSnap = await getDoc(noteRef);
    if (noteSnap.exists()) {
      await deleteDoc(noteRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, tombPath);
  }
}

export async function seedInitialCatalogToFirestore(
  shows: Show[],
  deletedIds: string[]
): Promise<boolean> {
  const status = await checkCatalogStaffStatus();
  if (!status.isStaff || !status.uid) {
    throw new Error("CLOUD_STAFF_AUTH_REQUIRED");
  }
  const uid = status.uid;
  const deletedSet = new Set(deletedIds.filter(isValidBlueprintId));

  // Do not overwrite if catalog_v1 was already initialized on Firestore
  const metaRef = doc(db, "catalogMeta", "catalog_v1");
  const metaSnap = await getDoc(metaRef);
  if (metaSnap.exists() && metaSnap.data()?.seeded === true) {
    return false;
  }

  type BatchOp = () => {
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
  };
  const ops: BatchOp[] = [];

  for (const show of shows) {
    if (!isValidBlueprintId(show.id)) continue;
    const showRef = doc(db, "catalogShows", show.id);
    ops.push(() => ({ ref: showRef, data: toShowDocData(show, uid, true) }));
    for (const ep of show.episodes || []) {
      if (!isValidBlueprintId(ep.id) || deletedSet.has(ep.id)) continue;
      const epRef = doc(db, "catalogShows", show.id, "episodes", ep.id);
      ops.push(() => ({ ref: epRef, data: toEpisodeDocData(show.id, ep, uid, true) }));
      const cleanNotes = clampStr(ep.adminNotes || "", 4000);
      if (cleanNotes) {
        const noteRef = doc(db, "catalogEpisodeNotes", ep.id);
        ops.push(() => ({
          ref: noteRef,
          data: {
            episodeId: ep.id,
            adminNotes: cleanNotes,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        }));
      }
    }
  }

  for (const delId of deletedSet) {
    const tombRef = doc(db, "catalogTombstones", delId);
    ops.push(() => ({
      ref: tombRef,
      data: {
        episodeId: delId,
        showId: "conan-episodes",
        deletedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    }));
  }

  // Commit in chunks of 400, then mark catalogMeta/catalog_v1 seeded
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const build of chunk) {
      const { ref, data } = build();
      batch.set(ref, data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "catalogShows");
    }
  }

  try {
    await setDoc(metaRef, {
      id: "catalog_v1",
      seeded: true,
      version: 1,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "catalogMeta/catalog_v1");
  }
  return true;
}

export async function listCatalogStaffMembers(): Promise<CatalogStaffRecord[]> {
  const status = await checkCatalogStaffStatus();
  if (!status.isPrimaryAdmin) return [];
  try {
    const snap = await getDocs(query(collection(db, "catalogStaff"), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        role: data.role === "admin" ? "admin" : "moderator",
        label: typeof data.label === "string" ? data.label : "",
        grantedBy: typeof data.grantedBy === "string" ? data.grantedBy : "",
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "catalogStaff");
  }
}

export async function grantCatalogStaffMember(
  targetUid: string,
  role: "admin" | "moderator",
  label: string
): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isPrimaryAdmin || !status.uid || !isValidBlueprintId(targetUid)) {
    throw new Error("ONLY_PRIMARY_ADMIN");
  }
  const ref = doc(db, "catalogStaff", targetUid);
  const snap = await getDoc(ref);
  const cleanLabel = clampStr(label, 120) || "Moderator";
  if (snap.exists()) {
    await updateDoc(ref, {
      role,
      label: cleanLabel,
      grantedBy: status.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      uid: targetUid,
      role,
      label: cleanLabel,
      grantedBy: status.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function revokeCatalogStaffMember(targetUid: string): Promise<void> {
  const status = await checkCatalogStaffStatus();
  if (!status.isPrimaryAdmin || !isValidBlueprintId(targetUid)) {
    throw new Error("ONLY_PRIMARY_ADMIN");
  }
  await deleteDoc(doc(db, "catalogStaff", targetUid));
}
