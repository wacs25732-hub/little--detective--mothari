// Client storage & importer engine for the `moqtada` player.
// Supports 3 unified sources:
//   1. "server" — Persistent Express disk storage with HTTP 206 Range Streaming (/api/moqtada/*)
//   2. "local"  — Browser IndexedDB Blob storage (instant, offline, no login required)
//   3. "url"    — Imported direct video URLs (.mp4, .webm, .mov, etc.) or batch M3U/JSON lists

export type MoqtadaSourceType = "server" | "local" | "url";

export interface MoqtadaVideoItem {
  id: string;
  title: string;
  originalName?: string;
  mimeType: string;
  sizeBytes: number;
  sourceType: MoqtadaSourceType;
  streamUrl: string;
  episodeId?: string;
  createdAt: number;
  /** True when IndexedDB was blocked/full and the file is playable for this session only. */
  sessionOnly?: boolean;
}

const DB_NAME = "moqtada_player_db";
const DB_VERSION = 1;
const STORE_VIDEOS = "videos";

let staffBearerToken: string | null = null;

// Live in-memory cache of local video files selected during this browser session.
// Guarantees instant playback even if IndexedDB is blocked (e.g. iframes/incognito),
// hits quota on large episodes, or returns a stale/corrupted Blob on mobile browsers.
const sessionLocalFiles = new Map<string, { item: MoqtadaVideoItem; file: Blob }>();

export function inferPlayableVideoMime(fileName?: string, rawType?: string): string {
  const cleanType = (rawType || "").trim().toLowerCase().split(";")[0];
  if (
    cleanType &&
    cleanType.startsWith("video/") &&
    cleanType !== "video/x-m4v"
  ) {
    return cleanType;
  }
  const ext = (fileName || "").split("?")[0].split(".").pop()?.toLowerCase() || "";
  switch (ext) {
    case "mp4":
    case "m4v":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "ogg":
    case "ogv":
      return "video/ogg";
    case "mov":
      return "video/quicktime";
    case "mkv":
      return "video/x-matroska";
    case "3gp":
    case "3gpp":
      return "video/3gpp";
    case "mpeg":
    case "mpg":
      return "video/mpeg";
    case "avi":
      return "video/x-msvideo";
    default:
      return "video/mp4";
  }
}

function createBlobUrlForMedia(blob: Blob, fileName?: string, rawMime?: string, forceMime?: string): string {
  const targetMime = forceMime || inferPlayableVideoMime(fileName, rawMime || blob.type);
  const currentType = (blob.type || "").trim().toLowerCase();
  if (forceMime || !currentType || currentType === "application/octet-stream" || currentType === "video/x-m4v") {
    return URL.createObjectURL(blob.slice(0, blob.size, targetMime));
  }
  return URL.createObjectURL(blob);
}

export function setMoqtadaAuthToken(token: string | null): void {
  staffBearerToken = token || null;
}

export function hasMoqtadaServerWriteAccess(): boolean {
  return Boolean(staffBearerToken);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
        db.createObjectStore(STORE_VIDEOS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

interface StoredLocalRecord {
  id: string;
  title: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sourceType: "local" | "url";
  externalUrl?: string;
  blob?: Blob;
  episodeId?: string;
  createdAt: number;
}

export async function listLocalMoqtadaItems(): Promise<MoqtadaVideoItem[]> {
  let idbItems: MoqtadaVideoItem[] = [];
  try {
    const db = await openDb();
    idbItems = await new Promise<MoqtadaVideoItem[]>((resolve) => {
      const tx = db.transaction(STORE_VIDEOS, "readonly");
      const store = tx.objectStore(STORE_VIDEOS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredLocalRecord[];
        resolve(
          rows.map((r) => ({
            id: r.id,
            title: r.title,
            originalName: r.originalName,
            mimeType: inferPlayableVideoMime(r.originalName, r.mimeType),
            sizeBytes: r.sizeBytes || 0,
            sourceType: r.sourceType,
            streamUrl: r.sourceType === "url" ? r.externalUrl || "" : `moqtada-idb://${r.id}`,
            episodeId: r.episodeId,
            createdAt: r.createdAt || 0,
          }))
        );
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    idbItems = [];
  }

  const byId = new Map<string, MoqtadaVideoItem>();
  for (const item of idbItems) {
    byId.set(item.id, item);
  }
  for (const [id, entry] of sessionLocalFiles.entries()) {
    // Prefer live session entry metadata when present
    if (!byId.has(id)) {
      byId.set(id, entry.item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function getLocalMoqtadaBlobUrl(
  id: string,
  opts?: { forceMime?: string }
): Promise<string | null> {
  // 1. Always prefer live in-memory File/Blob when available (fastest & never corrupted by IDB)
  const cached = sessionLocalFiles.get(id);
  if (cached && cached.file && cached.file.size > 0) {
    try {
      return createBlobUrlForMedia(
        cached.file,
        cached.item.originalName,
        cached.item.mimeType,
        opts?.forceMime
      );
    } catch {
      /* fall through to IndexedDB */
    }
  }

  // 2. Fallback to persisted IndexedDB record
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_VIDEOS, "readonly");
      const req = tx.objectStore(STORE_VIDEOS).get(id);
      req.onsuccess = () => {
        const record = req.result as StoredLocalRecord | undefined;
        if (!record) return resolve(null);
        if (record.sourceType === "url" && record.externalUrl) {
          return resolve(record.externalUrl);
        }
        if (record.blob && record.blob.size > 0) {
          try {
            return resolve(
              createBlobUrlForMedia(
                record.blob,
                record.originalName,
                record.mimeType,
                opts?.forceMime
              )
            );
          } catch {
            return resolve(null);
          }
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveLocalMoqtadaFile(
  file: File,
  opts?: { title?: string; episodeId?: string }
): Promise<MoqtadaVideoItem> {
  const id = `mq_local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanTitle =
    opts?.title?.trim() || file.name.replace(/\.[^.]+$/, "") || "Imported Video";
  const normalizedMime = inferPlayableVideoMime(file.name, file.type);
  const record: StoredLocalRecord = {
    id,
    title: cleanTitle,
    originalName: file.name,
    mimeType: normalizedMime,
    sizeBytes: file.size,
    sourceType: "local",
    blob: file,
    episodeId: opts?.episodeId || "",
    createdAt: Date.now(),
  };

  const baseItem: MoqtadaVideoItem = {
    id: record.id,
    title: record.title,
    originalName: record.originalName,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    sourceType: "local",
    streamUrl: `moqtada-idb://${record.id}`,
    episodeId: record.episodeId,
    createdAt: record.createdAt,
  };

  // Register live File in memory FIRST so immediate playback always works
  sessionLocalFiles.set(id, { item: baseItem, file });

  // Attempt persistent IndexedDB storage (gracefully fall back to session-only if blocked/full)
  let persisted = false;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_VIDEOS, "readwrite");
      tx.objectStore(STORE_VIDEOS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
    });
    persisted = true;
  } catch (err) {
    console.warn("moqtada IndexedDB persist failed, keeping file in session memory:", err);
  }

  const finalItem: MoqtadaVideoItem = persisted ? baseItem : { ...baseItem, sessionOnly: true };
  sessionLocalFiles.set(id, { item: finalItem, file });
  return finalItem;
}

export async function saveLocalMoqtadaUrl(
  url: string,
  opts?: { title?: string; episodeId?: string }
): Promise<MoqtadaVideoItem> {
  const trimmed = url.trim();
  const id = `mq_lurl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const fallbackName = trimmed.split("?")[0].split("/").pop() || "Imported Stream";
  const record: StoredLocalRecord = {
    id,
    title: opts?.title?.trim() || fallbackName,
    originalName: fallbackName,
    mimeType: "video/mp4",
    sizeBytes: 0,
    sourceType: "url",
    externalUrl: trimmed,
    episodeId: opts?.episodeId || "",
    createdAt: Date.now(),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_VIDEOS, "readwrite");
    tx.objectStore(STORE_VIDEOS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
  });

  return {
    id: record.id,
    title: record.title,
    originalName: record.originalName,
    mimeType: record.mimeType,
    sizeBytes: 0,
    sourceType: "url",
    streamUrl: trimmed,
    episodeId: record.episodeId,
    createdAt: record.createdAt,
  };
}

export async function listServerMoqtadaItems(): Promise<MoqtadaVideoItem[]> {
  try {
    const res = await fetch("/api/moqtada/files");
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.files) ? (data.files as MoqtadaVideoItem[]) : [];
  } catch {
    return [];
  }
}

const CHUNK_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024; // Use chunked upload above 4 MB to avoid proxy 413 limits

export function isMoqtadaServerManaged(item: MoqtadaVideoItem): boolean {
  return (
    item.sourceType === "server" ||
    (item.sourceType === "url" && !item.id.startsWith("mq_lurl_"))
  );
}

function uploadSingleFileToMoqtadaServer(
  file: File,
  opts: { title?: string; episodeId?: string },
  onProgress?: (pct: number) => void
): Promise<{ ok: true; item: MoqtadaVideoItem } | { ok: false; status: number; error: string }> {
  return new Promise((resolve) => {
    const params = new URLSearchParams({
      filename: file.name,
      title: opts.title?.trim() || file.name.replace(/\.[^.]+$/, "") || "moqtada video",
      episodeId: opts.episodeId || "",
    });
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/moqtada/upload?${params.toString()}`, true);
    if (staffBearerToken) {
      xhr.setRequestHeader("Authorization", `Bearer ${staffBearerToken}`);
    }
    xhr.setRequestHeader("Content-Type", file.type || "video/mp4");

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && payload.file) {
          resolve({ ok: true, item: payload.file as MoqtadaVideoItem });
        } else {
          resolve({
            ok: false,
            status: xhr.status,
            error: payload.error || `Upload failed (${xhr.status})`,
          });
        }
      } catch {
        resolve({ ok: false, status: xhr.status, error: `Upload failed (${xhr.status})` });
      }
    };

    xhr.onerror = () => {
      resolve({ ok: false, status: 0, error: "Network error during upload" });
    };

    xhr.send(file);
  });
}

function sendChunkXhr(
  uploadId: string,
  index: number,
  chunk: Blob,
  onChunkProgress: (loaded: number) => void
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `/api/moqtada/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${index}`,
      true
    );
    if (staffBearerToken) {
      xhr.setRequestHeader("Authorization", `Bearer ${staffBearerToken}`);
    }
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) onChunkProgress(evt.loaded);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true });
        return;
      }
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        resolve({ ok: false, status: xhr.status, error: data.error || `Chunk failed (${xhr.status})` });
      } catch {
        resolve({ ok: false, status: xhr.status, error: `Chunk failed (${xhr.status})` });
      }
    };
    xhr.onerror = () => resolve({ ok: false, status: 0, error: "Network error during chunk upload" });
    xhr.send(chunk);
  });
}

export async function uploadFileToMoqtadaServer(
  file: File,
  opts: { title?: string; episodeId?: string },
  onProgress?: (pct: number) => void
): Promise<{ ok: true; item: MoqtadaVideoItem } | { ok: false; status: number; error: string }> {
  if (!staffBearerToken) {
    return {
      ok: false,
      status: 401,
      error: "Staff authentication required to publish episodes to the server.",
    };
  }

  if (file.size <= CHUNK_UPLOAD_THRESHOLD_BYTES) {
    return uploadSingleFileToMoqtadaServer(file, opts, onProgress);
  }

  const cleanTitle =
    opts.title?.trim() || file.name.replace(/\.[^.]+$/, "") || "moqtada video";

  let uploadId = "";
  try {
    const initRes = await fetch("/api/moqtada/upload/init", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${staffBearerToken}`,
      },
      body: JSON.stringify({
        filename: file.name,
        title: cleanTitle,
        episodeId: opts.episodeId || "",
        mimeType: file.type || "video/mp4",
        totalSize: file.size,
      }),
    });
    const initData = await initRes.json().catch(() => ({}));
    if (!initRes.ok || !initData.uploadId) {
      return {
        ok: false,
        status: initRes.status,
        error: initData.error || `Failed to initialize upload (${initRes.status})`,
      };
    }

    uploadId = String(initData.uploadId);
    const chunkSize =
      typeof initData.chunkSize === "number" && initData.chunkSize >= 512 * 1024
        ? initData.chunkSize
        : CHUNK_UPLOAD_THRESHOLD_BYTES;

    const totalChunks = Math.ceil(file.size / chunkSize);
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const blob = file.slice(start, end);

      let lastErr: { ok: false; status: number; error: string } | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await sendChunkXhr(uploadId, i, blob, (loaded) => {
          if (onProgress) {
            const pct = Math.min(99, Math.round(((start + loaded) / file.size) * 100));
            onProgress(pct);
          }
        });
        if (res.ok === false) {
          lastErr = res;
          if (res.status === 401 || res.status === 403 || res.status === 413 || res.status === 400) {
            break;
          }
          await new Promise((r) => window.setTimeout(r, 400 * (attempt + 1)));
        } else {
          lastErr = null;
          break;
        }
      }
      if (lastErr) {
        void fetch(`/api/moqtada/upload/${encodeURIComponent(uploadId)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${staffBearerToken}` },
        }).catch(() => {});
        return lastErr;
      }
    }

    const completeRes = await fetch("/api/moqtada/upload/complete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${staffBearerToken}`,
      },
      body: JSON.stringify({ uploadId }),
    });
    const completeData = await completeRes.json().catch(() => ({}));
    if (completeRes.ok && completeData.file) {
      if (onProgress) onProgress(100);
      return { ok: true, item: completeData.file as MoqtadaVideoItem };
    }
    return {
      ok: false,
      status: completeRes.status,
      error: completeData.error || `Failed to finalize upload (${completeRes.status})`,
    };
  } catch {
    if (uploadId) {
      void fetch(`/api/moqtada/upload/${encodeURIComponent(uploadId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${staffBearerToken}` },
      }).catch(() => {});
    }
    return { ok: false, status: 0, error: "Network error during chunked upload" };
  }
}

export async function importUrlToMoqtadaServer(
  url: string,
  opts?: { title?: string; episodeId?: string }
): Promise<{ ok: true; item: MoqtadaVideoItem } | { ok: false; status: number; error: string }> {
  try {
    const res = await fetch("/api/moqtada/import-url", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(staffBearerToken ? { Authorization: `Bearer ${staffBearerToken}` } : {}),
      },
      body: JSON.stringify({
        url: url.trim(),
        title: opts?.title?.trim() || "",
        episodeId: opts?.episodeId || "",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.file) {
      return { ok: true, item: data.file as MoqtadaVideoItem };
    }
    return { ok: false, status: res.status, error: data.error || `Import failed (${res.status})` };
  } catch {
    return { ok: false, status: 0, error: "Network error" };
  }
}

export async function updateServerMoqtadaItem(
  id: string,
  patch: { title?: string; episodeId?: string }
): Promise<{ ok: true; item: MoqtadaVideoItem } | { ok: false; status: number; error: string }> {
  try {
    const res = await fetch(`/api/moqtada/files/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(staffBearerToken ? { Authorization: `Bearer ${staffBearerToken}` } : {}),
      },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.file) {
      return { ok: true, item: data.file as MoqtadaVideoItem };
    }
    return {
      ok: false,
      status: res.status,
      error: data.error || `Update failed (${res.status})`,
    };
  } catch {
    return { ok: false, status: 0, error: "Network error" };
  }
}

export async function updateLocalMoqtadaItem(
  id: string,
  patch: { title?: string; episodeId?: string }
): Promise<{ ok: true; item: MoqtadaVideoItem } | { ok: false; error: string }> {
  const cached = sessionLocalFiles.get(id);
  if (cached) {
    const nextItem: MoqtadaVideoItem = {
      ...cached.item,
      title: patch.title?.trim() ? patch.title.trim() : cached.item.title,
      episodeId: typeof patch.episodeId === "string" ? patch.episodeId : cached.item.episodeId,
    };
    sessionLocalFiles.set(id, { ...cached, item: nextItem });
  }

  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_VIDEOS, "readwrite");
      const store = tx.objectStore(STORE_VIDEOS);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredLocalRecord | undefined;
        if (!rec) {
          if (cached) {
            resolve({ ok: true, item: sessionLocalFiles.get(id)!.item });
            return;
          }
          resolve({ ok: false, error: "Local video not found" });
          return;
        }
        const updated: StoredLocalRecord = {
          ...rec,
          title: patch.title?.trim() ? patch.title.trim() : rec.title,
          episodeId: typeof patch.episodeId === "string" ? patch.episodeId : rec.episodeId,
        };
        const putReq = store.put(updated);
        putReq.onsuccess = () => {
          resolve({
            ok: true,
            item: {
              id: updated.id,
              title: updated.title,
              originalName: updated.originalName,
              mimeType: inferPlayableVideoMime(updated.originalName, updated.mimeType),
              sizeBytes: updated.sizeBytes || 0,
              sourceType: updated.sourceType,
              streamUrl:
                updated.sourceType === "url"
                  ? updated.externalUrl || ""
                  : `moqtada-idb://${updated.id}`,
              episodeId: updated.episodeId,
              createdAt: updated.createdAt || 0,
            },
          });
        };
        putReq.onerror = () => resolve({ ok: false, error: "Failed to update local video" });
      };
      getReq.onerror = () => resolve({ ok: false, error: "Failed to read local video" });
    });
  } catch {
    if (cached) {
      return { ok: true, item: sessionLocalFiles.get(id)!.item };
    }
    return { ok: false, error: "IndexedDB unavailable" };
  }
}

export async function loadAllMoqtadaItems(): Promise<MoqtadaVideoItem[]> {
  const [serverItems, localItems] = await Promise.all([
    listServerMoqtadaItems(),
    listLocalMoqtadaItems(),
  ]);
  return [...localItems, ...serverItems].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function deleteMoqtadaItem(
  item: MoqtadaVideoItem
): Promise<{ ok: boolean; error?: string }> {
  if (item.sourceType === "local" || item.id.startsWith("mq_local_") || item.id.startsWith("mq_lurl_")) {
    const hadSession = sessionLocalFiles.delete(item.id);
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_VIDEOS, "readwrite");
        tx.objectStore(STORE_VIDEOS).delete(item.id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return { ok: true };
    } catch {
      return hadSession ? { ok: true } : { ok: false, error: "Failed to delete local video" };
    }
  }

  try {
    const res = await fetch(`/api/moqtada/files/${encodeURIComponent(item.id)}`, {
      method: "DELETE",
      headers: staffBearerToken ? { Authorization: `Bearer ${staffBearerToken}` } : undefined,
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || `Delete failed (${res.status})` };
  } catch {
    return { ok: false, error: "Network error" };
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "URL";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// Parse batch playlist text: supports JSON array, M3U playlists, or "Title | https://..." lines
export function parseBatchImportText(text: string): Array<{ title: string; url: string }> {
  const trimmed = text.trim();
  if (!trimmed) return [];

  // 1. JSON array format
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && typeof item.url === "string" && /^https?:\/\//i.test(item.url.trim()))
          .map((item, idx) => ({
            title: String(item.title || item.name || `Imported #${idx + 1}`).trim(),
            url: String(item.url).trim(),
          }));
      }
    } catch {
      /* fall through to line parser */
    }
  }

  // 2. M3U or Title | URL lines
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: Array<{ title: string; url: string }> = [];
  let pendingTitle = "";

  for (const line of lines) {
    if (line.startsWith("#EXTINF")) {
      const commaIdx = line.lastIndexOf(",");
      pendingTitle = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : "";
      continue;
    }
    if (line.startsWith("#")) continue;

    if (line.includes("|")) {
      const [tPart, uPart] = line.split("|").map((p) => p.trim());
      if (uPart && /^https?:\/\//i.test(uPart)) {
        results.push({ title: tPart || `Imported #${results.length + 1}`, url: uPart });
        continue;
      }
    }
    if (/^https?:\/\//i.test(line)) {
      results.push({
        title: pendingTitle || line.split("?")[0].split("/").pop() || `Imported #${results.length + 1}`,
        url: line,
      });
      pendingTitle = "";
    }
  }

  return results;
}

// Convert .srt subtitles to WebVTT in-memory so HTML5 <track> renders Arabic & English subtitles cleanly
export function srtToVttBlobUrl(rawText: string, fileName: string): string {
  const isVtt = fileName.toLowerCase().endsWith(".vtt") || rawText.trimStart().startsWith("WEBVTT");
  const vttContent = isVtt
    ? rawText
    : "WEBVTT\n\n" +
      rawText
        .replace(/\r+/g, "")
        .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  const blob = new Blob([vttContent], { type: "text/vtt;charset=utf-8" });
  return URL.createObjectURL(blob);
}
