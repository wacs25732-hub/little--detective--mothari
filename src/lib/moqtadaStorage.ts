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
}

const DB_NAME = "moqtada_player_db";
const DB_VERSION = 1;
const STORE_VIDEOS = "videos";

let staffBearerToken: string | null = null;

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
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_VIDEOS, "readonly");
      const store = tx.objectStore(STORE_VIDEOS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredLocalRecord[];
        const sorted = rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(
          sorted.map((r) => ({
            id: r.id,
            title: r.title,
            originalName: r.originalName,
            mimeType: r.mimeType || "video/mp4",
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
    return [];
  }
}

export async function getLocalMoqtadaBlobUrl(id: string): Promise<string | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_VIDEOS, "readonly");
      const req = tx.objectStore(STORE_VIDEOS).get(id);
      req.onsuccess = () => {
        const record = req.result as StoredLocalRecord | undefined;
        if (!record) return resolve(null);
        if (record.sourceType === "url" && record.externalUrl) {
          return resolve(record.externalUrl);
        }
        if (record.blob) {
          return resolve(URL.createObjectURL(record.blob));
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
  const record: StoredLocalRecord = {
    id,
    title: cleanTitle,
    originalName: file.name,
    mimeType: file.type || "video/mp4",
    sizeBytes: file.size,
    sourceType: "local",
    blob: file,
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
    sizeBytes: record.sizeBytes,
    sourceType: "local",
    streamUrl: `moqtada-idb://${record.id}`,
    episodeId: record.episodeId,
    createdAt: record.createdAt,
  };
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

export function uploadFileToMoqtadaServer(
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
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_VIDEOS, "readwrite");
      const store = tx.objectStore(STORE_VIDEOS);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredLocalRecord | undefined;
        if (!rec) {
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
              mimeType: updated.mimeType || "video/mp4",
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
      return { ok: false, error: "Failed to delete local video" };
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
