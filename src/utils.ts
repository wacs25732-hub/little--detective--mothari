export function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();

  // Handle raw Google Drive file ID (typically 25-50 chars alphanumeric, underscore, hyphen)
  if (/^[a-zA-Z0-9_-]{25,50}$/.test(trimmed)) {
    return trimmed;
  }

  // Handle /file/d/{id}
  const fileMatch = trimmed.match(/https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch && fileMatch[1]) {
    return fileMatch[1];
  }

  // Handle /open?id={id} or /uc?id={id} or ?id={id}
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) {
    return idMatch[1];
  }

  return null;
}

export function isGoogleDriveUrl(url: string): boolean {
  return Boolean(extractDriveFileId(url));
}

export interface MegaUrlInfo {
  kind: "file" | "folder";
  id: string;
  key: string;
  subFileId?: string;
  legacyBang?: boolean;
}

export function extractMegaUrlInfo(url: string): MegaUrlInfo | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^https?:\/\/(?:www\.)?(?:mega\.nz|mega\.co\.nz)\//i.test(trimmed)) {
    return null;
  }

  // Folder + nested file: https://mega.nz/folder/<FID>#<FKEY>/file/<ID>
  const folderFileMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?mega(?:\.co)?\.nz\/folder\/([a-zA-Z0-9_-]{4,32})#([a-zA-Z0-9_-]{8,96})\/file\/([a-zA-Z0-9_-]{4,32})/i
  );
  if (folderFileMatch) {
    return {
      kind: "folder",
      id: folderFileMatch[1],
      key: folderFileMatch[2],
      subFileId: folderFileMatch[3],
    };
  }

  // Folder: https://mega.nz/folder/<FID>#<FKEY>
  const folderMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?mega(?:\.co)?\.nz\/folder\/([a-zA-Z0-9_-]{4,32})#([a-zA-Z0-9_-]{8,96})/i
  );
  if (folderMatch) {
    return {
      kind: "folder",
      id: folderMatch[1],
      key: folderMatch[2],
    };
  }

  // Modern file or embed: https://mega.nz/file/<ID>#<KEY> or https://mega.nz/embed/<ID>#<KEY>
  const modernFileMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?mega(?:\.co)?\.nz\/(?:file|embed)\/([a-zA-Z0-9_-]{4,32})#([a-zA-Z0-9_-]{8,96})/i
  );
  if (modernFileMatch) {
    return {
      kind: "file",
      id: modernFileMatch[1],
      key: modernFileMatch[2],
    };
  }

  // Legacy bang file or embed: https://mega.nz/#!<ID>!<KEY> or https://mega.nz/embed#!<ID>!<KEY>
  const legacyFileMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?mega(?:\.co)?\.nz\/(?:embed)?#!([a-zA-Z0-9_-]{4,32})!([a-zA-Z0-9_-]{8,96})/i
  );
  if (legacyFileMatch) {
    return {
      kind: "file",
      id: legacyFileMatch[1],
      key: legacyFileMatch[2],
      legacyBang: true,
    };
  }

  // Legacy folder: https://mega.nz/#F!<FID>!<FKEY>
  const legacyFolderMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?mega(?:\.co)?\.nz\/#F!([a-zA-Z0-9_-]{4,32})!([a-zA-Z0-9_-]{8,96})/i
  );
  if (legacyFolderMatch) {
    return {
      kind: "folder",
      id: legacyFolderMatch[1],
      key: legacyFolderMatch[2],
      legacyBang: true,
    };
  }

  return null;
}

export function isMegaUrl(url: string): boolean {
  return Boolean(extractMegaUrlInfo(url));
}

export function isSupportedPlayerUrl(url: string): boolean {
  return isGoogleDriveUrl(url) || isMegaUrl(url);
}

export function getMegaEmbedLink(url: string): string {
  if (!url) return "";
  const info = extractMegaUrlInfo(url);
  if (!info) return "";
  if (info.kind === "folder") {
    if (info.subFileId) {
      return `https://mega.nz/embed/${info.subFileId}#${info.key}`;
    }
    return `https://mega.nz/embed/${info.id}#${info.key}`;
  }
  if (info.legacyBang) {
    return `https://mega.nz/embed#!${info.id}!${info.key}`;
  }
  return `https://mega.nz/embed/${info.id}#${info.key}`;
}

export function getMegaViewLink(url: string): string {
  if (!url) return url;
  const info = extractMegaUrlInfo(url);
  if (!info) return url;
  if (info.kind === "folder") {
    if (info.subFileId) {
      return `https://mega.nz/folder/${info.id}#${info.key}/file/${info.subFileId}`;
    }
    return `https://mega.nz/folder/${info.id}#${info.key}`;
  }
  if (info.legacyBang) {
    return `https://mega.nz/#!${info.id}!${info.key}`;
  }
  return `https://mega.nz/file/${info.id}#${info.key}`;
}

export function getDriveDirectLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    return `https://lh3.googleusercontent.com/d/${fileId}=w1000`;
  }
  return url;
}

export function getDrivePreviewLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/preview`;
  }
  return url;
}

export function getDriveDownloadLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    return `https://drive.google.com/uc?export=download&id=${fileId}`;
  }
  return url;
}

export function getDriveViewLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/view`;
  }
  return url;
}

const EXPLICIT_IMAGE_KEY_MAP: Record<string, string> = {
  "conan-main": "/assets/aistudio/image_d6cf86e0.png",
  "image_d6cf86e0": "/assets/aistudio/image_d6cf86e0.png",
  "conan-closeup": "/assets/aistudio/image_3b0568f4.png",
  "image_3b0568f4": "/assets/aistudio/image_3b0568f4.png",
  "conan-portrait": "/assets/aistudio/image_d765ba86.png",
  "image_d765ba86": "/assets/aistudio/image_d765ba86.png",
  "kaito-kid": "/assets/aistudio/image_c847637f.png",
  "image_c847637f": "/assets/aistudio/image_c847637f.png",
  "mothari-logo": "/assets/aistudio/image_71736792.png",
  "image_71736792": "/assets/aistudio/image_71736792.png",
};

export function sanitizeImageRef(url?: string): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  // Strip any removed generated asset paths
  if (trimmed.includes("/src/assets/images/")) {
    return "";
  }
  return trimmed;
}

export function resolveImageKey(
  keyOrUrl?: string,
  customLibrary?: Array<{ key: string; url: string }>
): string {
  const clean = sanitizeImageRef(keyOrUrl);
  if (!clean) return "";

  const lower = clean.toLowerCase();

  if (customLibrary && customLibrary.length > 0) {
    const matched = customLibrary.find((item) => item.key.toLowerCase() === lower);
    if (matched?.url) {
      return resolveImageKey(matched.url);
    }
  }

  if (EXPLICIT_IMAGE_KEY_MAP[lower]) {
    return EXPLICIT_IMAGE_KEY_MAP[lower];
  }

  // Only allow explicitly provided local paths, data URLs, Drive keys, or explicit http(s) URLs
  if (clean.startsWith("/assets/aistudio/") || clean.startsWith("data:image/")) {
    return clean;
  }

  const driveId = extractDriveFileId(clean);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w1000`;
  }

  if (/^https?:\/\//i.test(clean)) {
    return clean;
  }

  return "";
}

export function buildEpisodeShareUrl(episodeId: string): string {
  const url = new URL(window.location.href);
  url.hash = "";
  url.searchParams.set("watch", episodeId);
  return url.toString();
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is blocked
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

