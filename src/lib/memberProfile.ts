import { User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./auth";
import {
  AGASA_PORTRAIT_IMAGE,
  AKAI_IMAGE,
  AMURO_IMAGE,
  CONAN_CLOSEUP_IMAGE,
  CONAN_IMAGE,
  GIN_IMAGE,
  HAIBARA_IMAGE,
  KAITO_KID_IMAGE,
  KOGORO_IMAGE,
  RAN_IMAGE,
} from "./initialData";
import { safeStorageGetJson, safeStorageSetJson } from "./storage";

export const MEMBER_PROFILE_EVENT = "conan-member-profile-updated";
export const MEMBER_DISPLAY_NAME_MAX = 60;
export const MEMBER_PHOTO_URL_MAX = 500;
const PROFILE_STORAGE_PREFIX = "conan_member_profile_";

export interface CustomMemberProfile {
  displayName?: string;
  photoURL?: string;
  updatedAt?: number;
}

export interface EffectiveMemberIdentity {
  displayName: string;
  photoURL: string;
  email: string;
  isCustomName: boolean;
  isCustomPhoto: boolean;
}

export interface BuiltinAvatarOption {
  id: string;
  labelAr: string;
  labelEn: string;
  url: string;
}

export const BUILTIN_AVATARS: BuiltinAvatarOption[] = [
  { id: "conan", labelAr: "كونان", labelEn: "Conan", url: CONAN_IMAGE },
  { id: "shinichi", labelAr: "سينشي", labelEn: "Shinichi", url: CONAN_CLOSEUP_IMAGE },
  { id: "haibara", labelAr: "هايبارا", labelEn: "Haibara", url: HAIBARA_IMAGE },
  { id: "ran", labelAr: "ران", labelEn: "Ran", url: RAN_IMAGE },
  { id: "akai", labelAr: "أكاي", labelEn: "Akai", url: AKAI_IMAGE },
  { id: "amuro", labelAr: "أمورو", labelEn: "Amuro", url: AMURO_IMAGE },
  { id: "kid", labelAr: "كايتو كيد", labelEn: "Kaito Kid", url: KAITO_KID_IMAGE },
  { id: "gin", labelAr: "جين", labelEn: "Gin", url: GIN_IMAGE },
  { id: "kogoro", labelAr: "كوغورو", labelEn: "Kogoro", url: KOGORO_IMAGE },
  { id: "agasa", labelAr: "أغاسا", labelEn: "Agasa", url: AGASA_PORTRAIT_IMAGE },
];

export function isValidAvatarUrl(raw: string | null | undefined): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MEMBER_PHOTO_URL_MAX) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^\/api\/account\/avatar\/[a-zA-Z0-9_-]{1,128}(\?v=\d{1,16})?$/.test(trimmed)) return true;
  if (/^\/assets\/aistudio\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/i.test(trimmed)) return true;
  return false;
}

export function sanitizeAvatarUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  return isValidAvatarUrl(trimmed) ? trimmed : "";
}

function storageKey(uid: string): string {
  return `${PROFILE_STORAGE_PREFIX}${uid}`;
}

export function getCachedMemberProfile(uid: string | null | undefined): CustomMemberProfile | null {
  if (!uid) return null;
  try {
    const parsed = safeStorageGetJson<CustomMemberProfile | null>(storageKey(uid), null);
    if (!parsed || typeof parsed !== "object") return null;
    const displayName =
      typeof parsed.displayName === "string"
        ? parsed.displayName.trim().slice(0, MEMBER_DISPLAY_NAME_MAX)
        : undefined;
    const photoURL =
      typeof parsed.photoURL === "string" ? sanitizeAvatarUrl(parsed.photoURL) : undefined;
    return {
      displayName: displayName || undefined,
      photoURL: photoURL || undefined,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function setCachedMemberProfile(uid: string, profile: CustomMemberProfile | null): void {
  if (!uid) return;
  try {
    if (!profile || (!profile.displayName && !profile.photoURL)) {
      window.localStorage.removeItem(storageKey(uid));
      return;
    }
    safeStorageSetJson(storageKey(uid), {
      displayName: profile.displayName
        ? profile.displayName.trim().slice(0, MEMBER_DISPLAY_NAME_MAX)
        : undefined,
      photoURL: profile.photoURL ? sanitizeAvatarUrl(profile.photoURL) || undefined : undefined,
      updatedAt: profile.updatedAt || Date.now(),
    });
  } catch {
    /* ignore storage errors */
  }
}

export function emitMemberProfileUpdated(uid: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(MEMBER_PROFILE_EVENT, { detail: { uid, ts: Date.now() } }));
}

export function hydrateCachedProfileFromCloud(
  user: User,
  cloudDisplayName?: string,
  cloudPhotoURL?: string
): void {
  if (!user?.uid) return;
  const googleName = (user.displayName || "").trim();
  const googlePhoto = (user.photoURL || "").trim();
  const cleanCloudName = (cloudDisplayName || "").trim().slice(0, MEMBER_DISPLAY_NAME_MAX);
  const cleanCloudPhoto = sanitizeAvatarUrl(cloudPhotoURL);

  const isCustomName = Boolean(cleanCloudName && cleanCloudName !== googleName);
  const isCustomPhoto = Boolean(cleanCloudPhoto && cleanCloudPhoto !== googlePhoto);

  if (isCustomName || isCustomPhoto) {
    const nextDisplayName = isCustomName ? cleanCloudName : undefined;
    const nextPhotoURL = isCustomPhoto ? cleanCloudPhoto : undefined;
    const existing = getCachedMemberProfile(user.uid);
    if (
      existing?.displayName === nextDisplayName &&
      existing?.photoURL === nextPhotoURL
    ) {
      return;
    }
    setCachedMemberProfile(user.uid, {
      displayName: nextDisplayName,
      photoURL: nextPhotoURL,
      updatedAt: Date.now(),
    });
    emitMemberProfileUpdated(user.uid);
  }
}

export function getEffectiveMemberIdentity(
  user: User | null | undefined,
  fallbackLabel = ""
): EffectiveMemberIdentity {
  if (!user) {
    return {
      displayName: fallbackLabel,
      photoURL: "",
      email: "",
      isCustomName: false,
      isCustomPhoto: false,
    };
  }

  const cached = getCachedMemberProfile(user.uid);
  const googleName = (user.displayName || "").trim();
  const googlePhoto = sanitizeAvatarUrl(user.photoURL);
  const email = (user.email || "").trim();
  const emailPrefix = email ? email.split("@")[0].trim() : "";

  const effectiveName = (
    cached?.displayName ||
    googleName ||
    emailPrefix ||
    fallbackLabel ||
    "عضو المحقق"
  ).slice(0, MEMBER_DISPLAY_NAME_MAX);

  const effectivePhoto = cached?.photoURL || googlePhoto || "";

  return {
    displayName: effectiveName,
    photoURL: effectivePhoto,
    email,
    isCustomName: Boolean(cached?.displayName && cached.displayName !== googleName),
    isCustomPhoto: Boolean(cached?.photoURL && cached.photoURL !== googlePhoto),
  };
}

export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Image file is too large.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
    const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);

    ctx.fillStyle = "#07090E";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    const webp = canvas.toDataURL("image/webp", 0.84);
    if (webp.startsWith("data:image/webp;base64,") && webp.length < 340_000) {
      return webp;
    }
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadAvatarToServer(user: User, dataUrl: string): Promise<string> {
  const idToken = await user.getIdToken();
  const res = await fetch("/api/account/avatar", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ dataUrl }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Failed to upload avatar.");
  }
  const data = (await res.json()) as { url?: string };
  if (!data.url || !isValidAvatarUrl(data.url)) {
    throw new Error("Server returned an invalid avatar URL.");
  }
  return data.url;
}

async function deleteServerAvatarBestEffort(user: User): Promise<void> {
  try {
    const idToken = await user.getIdToken();
    await fetch("/api/account/avatar", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
    });
  } catch {
    /* best effort cleanup */
  }
}

async function writeUserIdentityToFirestore(
  uid: string,
  displayName: string,
  photoURL: string
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      displayName: displayName.trim().slice(0, MEMBER_DISPLAY_NAME_MAX),
      photoURL: photoURL.trim().slice(0, MEMBER_PHOTO_URL_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveMemberProfileCustomization(
  user: User,
  input: {
    displayName: string;
    photoURL?: string;
    uploadedAvatarDataUrl?: string | null;
  }
): Promise<EffectiveMemberIdentity> {
  if (!user || !user.emailVerified) {
    throw new Error("Verified Google account required.");
  }

  const googleName = (user.displayName || "").trim();
  const googlePhoto = sanitizeAvatarUrl(user.photoURL);
  const emailPrefix = (user.email || "").split("@")[0].trim();

  const cleanName = (input.displayName.trim() || googleName || emailPrefix || "عضو المحقق").slice(
    0,
    MEMBER_DISPLAY_NAME_MAX
  );

  let nextPhoto = googlePhoto;
  if (input.uploadedAvatarDataUrl) {
    nextPhoto = await uploadAvatarToServer(user, input.uploadedAvatarDataUrl);
  } else if (typeof input.photoURL === "string") {
    const candidate = input.photoURL.trim();
    if (!candidate) {
      nextPhoto = "";
    } else if (isValidAvatarUrl(candidate)) {
      nextPhoto = candidate;
    } else {
      throw new Error("Invalid avatar URL.");
    }
  }

  await writeUserIdentityToFirestore(user.uid, cleanName, nextPhoto);

  // Clean up old uploaded avatar on server if user switched to external/built-in URL
  if (
    !input.uploadedAvatarDataUrl &&
    !nextPhoto.startsWith("/api/account/avatar/")
  ) {
    void deleteServerAvatarBestEffort(user);
  }

  const isCustomName = cleanName !== googleName;
  const isCustomPhoto = nextPhoto !== googlePhoto;

  setCachedMemberProfile(user.uid, {
    displayName: isCustomName ? cleanName : undefined,
    photoURL: isCustomPhoto ? nextPhoto : undefined,
    updatedAt: Date.now(),
  });
  emitMemberProfileUpdated(user.uid);

  return {
    displayName: cleanName,
    photoURL: nextPhoto,
    email: user.email || "",
    isCustomName,
    isCustomPhoto,
  };
}

export async function resetMemberProfileToGoogle(user: User): Promise<EffectiveMemberIdentity> {
  if (!user || !user.emailVerified) {
    throw new Error("Verified Google account required.");
  }

  const googleName = (user.displayName || user.email?.split("@")[0] || "عضو المحقق")
    .trim()
    .slice(0, MEMBER_DISPLAY_NAME_MAX);
  const googlePhoto = sanitizeAvatarUrl(user.photoURL);

  await writeUserIdentityToFirestore(user.uid, googleName, googlePhoto);
  void deleteServerAvatarBestEffort(user);
  setCachedMemberProfile(user.uid, null);
  emitMemberProfileUpdated(user.uid);

  return {
    displayName: googleName,
    photoURL: googlePhoto,
    email: user.email || "",
    isCustomName: false,
    isCustomPhoto: false,
  };
}
