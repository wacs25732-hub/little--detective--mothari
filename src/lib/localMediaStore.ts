const DB_NAME = "mothari_local_media_db";
const STORE_NAME = "videos";
const DB_VERSION = 1;

export function isLocalMediaRef(url?: string): boolean {
  return Boolean(url && url.trim().startsWith("idb-media://"));
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open local media DB"));
  });
}

export async function saveLocalMediaBlob(file: File): Promise<string> {
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put({
      id,
      name: file.name,
      type: file.type || "video/mp4",
      size: file.size,
      blob: file,
      createdAt: Date.now(),
    });
    tx.oncomplete = () => resolve(`idb-media://${id}`);
    tx.onerror = () => reject(tx.error || new Error("Failed to save local video"));
  });
}

export async function getLocalMediaObjectUrl(ref: string): Promise<string | null> {
  if (!isLocalMediaRef(ref)) return null;
  const id = ref.trim().slice("idb-media://".length);
  if (!id) return null;
  try {
    const db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const record = req.result as { blob?: Blob } | undefined;
        if (record?.blob) {
          resolve(URL.createObjectURL(record.blob));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function formatVideoDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "";
  const secs = Math.floor(totalSeconds);
  const hours = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const rem = secs % 60;
  if (hours > 0) {
    return `${hours * 60 + mins}:${rem.toString().padStart(2, "0")}`;
  }
  return `${mins.toString().padStart(2, "0")}:${rem.toString().padStart(2, "0")}`;
}

export function extractVideoFileMetadata(file: File): Promise<{
  durationFormatted: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const finish = (durationFormatted = "", width = 0, height = 0) => {
      URL.revokeObjectURL(tempUrl);
      resolve({ durationFormatted, width, height });
    };
    const timer = window.setTimeout(() => finish(), 4000);
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(
        formatVideoDuration(video.duration),
        video.videoWidth || 0,
        video.videoHeight || 0
      );
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      finish();
    };
    video.src = tempUrl;
  });
}
