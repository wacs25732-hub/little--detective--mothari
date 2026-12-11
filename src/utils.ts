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

export function isDirectVideoUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("/api/media/") || trimmed.startsWith("idb-media://")) {
    return true;
  }
  return /\.(mp4|webm|mkv|mov|m4v|ogg|m3u8)(\?.*)?$/i.test(trimmed);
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

