function unwrapUrlCandidate(raw: string): string {
  if (!raw) return "";
  let s = raw.trim();
  // If the user pasted a full <iframe ... src="..."> embed code, extract the src URL
  const iframeSrcMatch = s.match(/src\s*=\s*["']([^"']+)["']/i);
  if (iframeSrcMatch && iframeSrcMatch[1]) {
    s = iframeSrcMatch[1].trim();
  }
  // Decode HTML entities like &amp; that can sneak in from copied embed snippets
  s = s.replace(/&amp;/gi, "&").trim();
  return s;
}

export function isGoogleDriveFolderUrl(url: string): boolean {
  const s = unwrapUrlCandidate(url);
  if (!s) return false;
  return /(?:^|\/|\.)drive\.google\.com\/(?:drive\/)?(?:u\/\d+\/)?folders\/[a-zA-Z0-9_-]+/i.test(s);
}

export function extractDriveResourceKey(url: string): string | null {
  const s = unwrapUrlCandidate(url);
  if (!s) return null;
  const match = s.match(/[?&]resourcekey=([a-zA-Z0-9_-]+)/i);
  return match && match[1] ? match[1] : null;
}

export function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  const trimmed = unwrapUrlCandidate(url);
  if (!trimmed) return null;

  // Folder links are NOT playable file IDs
  if (isGoogleDriveFolderUrl(trimmed)) {
    return null;
  }

  // Handle raw Google Drive file ID (19-80 chars alphanumeric, underscore, hyphen)
  if (/^[a-zA-Z0-9_-]{19,80}$/.test(trimmed)) {
    return trimmed;
  }

  // Restrict URL parsing to Google Drive / Docs / Usercontent hosts to avoid false positives
  const isGoogleHost = /(?:^|https?:\/\/|\/\/)(?:www\.)?(?:drive\.google\.com|drive\.usercontent\.google\.com|docs\.google\.com|lh3\.googleusercontent\.com)\//i.test(
    trimmed
  );
  if (!isGoogleHost) {
    return null;
  }

  // Handle /file/d/{id}, /file/u/0/d/{id}, /a/domain/file/d/{id}, /d/{id}/preview|view|edit
  const fileMatch = trimmed.match(/\/(?:file\/)?(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch && fileMatch[1]) {
    return fileMatch[1];
  }

  // Handle lh3.googleusercontent.com/d/{id}
  const lh3Match = trimmed.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
  if (lh3Match && lh3Match[1]) {
    return lh3Match[1];
  }

  // Handle /open?id={id}, /uc?id={id}, /download?id={id}, /thumbnail?id={id}
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch && idMatch[1]) {
    return idMatch[1];
  }

  return null;
}

export function isGoogleDriveUrl(url: string): boolean {
  return Boolean(extractDriveFileId(url));
}

export function isDirectVideoUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = unwrapUrlCandidate(url);
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (isGoogleDriveUrl(trimmed) || isMegaUrl(trimmed)) return false;
  return /\.(mp4|webm|m4v|mov|ogg)(\?.*)?$/i.test(trimmed);
}

export const QUALITY_TIER_OPTIONS = ["1080p", "720p", "480p", "360p"] as const;
export type QualityTierKey = (typeof QUALITY_TIER_OPTIONS)[number];

export function detectStandardQualityTier(label: string): QualityTierKey | null {
  const lower = (label || "").toLowerCase();
  if (/\b1080p?\b/.test(lower) || lower.includes("full hd") || lower.includes("fhd")) return "1080p";
  if (/\b720p?\b/.test(lower) || (/\bhd\b/.test(lower) && !lower.includes("full hd") && !lower.includes("fhd"))) return "720p";
  if (/\b480p?\b/.test(lower) || /\bsd\b/.test(lower)) return "480p";
  if (/\b360p?\b/.test(lower)) return "360p";
  return null;
}

export function getQualitySortRank(label: string): number {
  const lower = (label || "").toLowerCase();
  if (lower.includes("4k") || lower.includes("2160")) return 0;
  if (lower.includes("1440") || lower.includes("2k")) return 1;
  if (lower.includes("1080") || lower.includes("full hd") || lower.includes("fhd")) return 2;
  if (lower.includes("720")) return 3;
  if (lower.includes("480")) return 4;
  if (lower.includes("360")) return 5;
  if (lower.includes("240")) return 6;
  return 10;
}

export function getMediaSourceKind(url: string): "drive" | "mega" | "direct" | null {
  const trimmed = (url || "").trim();
  if (!trimmed) return null;
  if (isGoogleDriveFolderUrl(trimmed)) return null;
  if (isGoogleDriveUrl(trimmed)) return "drive";
  if (isMegaUrl(trimmed)) return "mega";
  if (isDirectVideoUrl(trimmed)) return "direct";
  return null;
}

export function normalizeDriveUrl(url: string): string {
  const fileId = extractDriveFileId(url);
  if (!fileId) return unwrapUrlCandidate(url);
  const rk = extractDriveResourceKey(url);
  const base = `https://drive.google.com/file/d/${fileId}/view`;
  return rk ? `${base}?resourcekey=${encodeURIComponent(rk)}` : base;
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

export function getDrivePreviewLink(url: string, options?: { minimal?: boolean }): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    const params = new URLSearchParams();
    const rk = extractDriveResourceKey(url);
    if (rk) params.set("resourcekey", rk);
    if (options?.minimal) params.set("rm", "minimal");
    const qs = params.toString();
    return `https://drive.google.com/file/d/${fileId}/preview${qs ? `?${qs}` : ""}`;
  }
  return url;
}

export function getDriveDirectStreamLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    const params = new URLSearchParams({
      id: fileId,
      export: "download",
      confirm: "t",
    });
    const rk = extractDriveResourceKey(url);
    if (rk) params.set("resourcekey", rk);
    return `https://drive.usercontent.google.com/download?${params.toString()}`;
  }
  return url;
}

export function getDriveDownloadLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    const params = new URLSearchParams({
      export: "download",
      id: fileId,
    });
    const rk = extractDriveResourceKey(url);
    if (rk) params.set("resourcekey", rk);
    return `https://drive.google.com/uc?${params.toString()}`;
  }
  return url;
}

export function getDriveViewLink(url: string): string {
  if (!url) return url;
  const fileId = extractDriveFileId(url);
  if (fileId) {
    const rk = extractDriveResourceKey(url);
    return `https://drive.google.com/file/d/${fileId}/view${
      rk ? `?resourcekey=${encodeURIComponent(rk)}` : ""
    }`;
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

