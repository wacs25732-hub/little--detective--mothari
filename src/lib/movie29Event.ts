import { safeStorageGet, safeStorageSet } from "./storage";

export const MOVIE29_POSTER_URL = "/assets/aistudio/image_3b00f249.png";
export const MOVIE29_EVENT_PARAM = "movie29";

export type Movie29OpinionCategory = "general" | "praise" | "critique" | "theory" | "comparison";
export type Movie29Recommend = "yes" | "maybe" | "no" | "";
export type Movie29FavChar = "conan" | "ran" | "chihaya" | "jugo" | "masumi" | "other" | "";
export type Movie29Comparison = "better" | "similar" | "lower" | "unseen" | "";

export interface Movie29SubAverages {
  story: number;
  storyCount: number;
  action: number;
  actionCount: number;
  characters: number;
  charactersCount: number;
  music: number;
  musicCount: number;
}

export interface Movie29Summary {
  totalRatings: number;
  averageScore: number;
  medianScore: number;
  positiveRatePct: number;
  distribution: number[];
  subAverages: Movie29SubAverages;
  recommendCounts: { yes: number; maybe: number; no: number };
  favoriteCharCounts: Record<string, number>;
  comparisonCounts: Record<string, number>;
  totalOpinions: number;
  totalReplies: number;
}

export interface Movie29MyRating {
  score: number;
  storyScore: number | null;
  actionScore: number | null;
  charactersScore: number | null;
  musicScore: number | null;
  recommend: Movie29Recommend;
  authorName: string;
  updatedAt: number;
}

export interface Movie29MyPoll {
  favoriteCharacter: Movie29FavChar;
  comparisonVote: Movie29Comparison;
  recommend: Movie29Recommend;
}

export interface Movie29Reply {
  id: string;
  opinionId: string;
  isOwner: boolean;
  authorName: string;
  authorPhoto: string;
  isGoogle: boolean;
  body: string;
  createdAt: number;
}

export interface Movie29Opinion {
  id: string;
  isOwner: boolean;
  authorName: string;
  authorPhoto: string;
  isGoogle: boolean;
  score: number | null;
  title: string;
  body: string;
  category: Movie29OpinionCategory;
  spoiler: boolean;
  likesCount: number;
  repliesCount: number;
  createdAt: number;
  updatedAt: number;
  replies: Movie29Reply[];
}

export interface Movie29EventPayload {
  summary: Movie29Summary;
  myRating: Movie29MyRating | null;
  myPoll: Movie29MyPoll | null;
  likedOpinionIds: string[];
  opinions: Movie29Opinion[];
}

const GUEST_VOTER_STORAGE_KEY = "conan_movie29_guest_voter_v1";
const GUEST_NAME_STORAGE_KEY = "conan_movie29_guest_name_v1";

function randomId(len = 16): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "";
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
    return out;
  }
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function getMovie29VoterKey(googleUid?: string | null): string {
  if (googleUid && /^[a-zA-Z0-9_-]{6,120}$/.test(googleUid)) {
    return `u:${googleUid}`;
  }
  const existing = safeStorageGet(GUEST_VOTER_STORAGE_KEY);
  if (existing && /^g:[a-zA-Z0-9_-]{6,120}$/.test(existing)) {
    return existing;
  }
  const created = `g:${randomId(20)}`;
  safeStorageSet(GUEST_VOTER_STORAGE_KEY, created);
  return created;
}

export function getStoredGuestNickname(): string {
  return safeStorageGet(GUEST_NAME_STORAGE_KEY) || "";
}

export function setStoredGuestNickname(name: string): void {
  safeStorageSet(GUEST_NAME_STORAGE_KEY, name.trim().slice(0, 60));
}

export function buildMovie29EventUrl(): string {
  if (typeof window === "undefined") return "/?event=movie29";
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("event", MOVIE29_EVENT_PARAM);
  return url.toString();
}

export function getScoreVerdict(score: number, language: "ar" | "en"): string {
  const s = Math.max(0, Math.min(10, Math.round(score)));
  if (language === "ar") {
    if (s === 10) return "تحفة خالدة";
    if (s === 9) return "أسطوري";
    if (s === 8) return "رائع جداً";
    if (s === 7) return "جيد جداً";
    if (s === 6) return "جيد وممتع";
    if (s === 5) return "متوسط";
    if (s === 4) return "أقل من المتوقع";
    if (s === 3) return "ضعيف";
    if (s === 2) return "ضعيف جداً";
    if (s === 1) return "سيء";
    return "مخيب تماماً";
  }
  if (s === 10) return "Masterpiece";
  if (s === 9) return "Legendary";
  if (s === 8) return "Great";
  if (s === 7) return "Very Good";
  if (s === 6) return "Enjoyable";
  if (s === 5) return "Average";
  if (s === 4) return "Below Expectations";
  if (s === 3) return "Weak";
  if (s === 2) return "Very Weak";
  if (s === 1) return "Poor";
  return "Disappointing";
}

export function getScoreToneClass(score: number): string {
  if (score >= 9) return "text-emerald-300";
  if (score >= 7) return "text-sky-300";
  if (score >= 5) return "text-amber-300";
  if (score >= 3) return "text-orange-300";
  return "text-red-400";
}

export function getScoreBarClass(score: number): string {
  if (score >= 9) return "bg-emerald-500";
  if (score >= 7) return "bg-sky-500";
  if (score >= 5) return "bg-amber-500";
  if (score >= 3) return "bg-orange-500";
  return "bg-red-500";
}

export const MOVIE29_CATEGORY_META: Record<
  Movie29OpinionCategory,
  { ar: string; en: string; colorClass: string }
> = {
  general: { ar: "رأي عام", en: "General", colorClass: "text-sky-300" },
  praise: { ar: "إشادة", en: "Praise", colorClass: "text-emerald-300" },
  critique: { ar: "انتقاد", en: "Critique", colorClass: "text-orange-300" },
  theory: { ar: "نظرية", en: "Theory", colorClass: "text-amber-300" },
  comparison: { ar: "مقارنة", en: "Comparison", colorClass: "text-purple-300" },
};

export const MOVIE29_CHARACTER_POLL_OPTIONS: Array<{
  key: Exclude<Movie29FavChar, "">;
  ar: string;
  en: string;
}> = [
  { key: "conan", ar: "كونان إدوغاوا", en: "Conan Edogawa" },
  { key: "chihaya", ar: "تشيهايا هاغيوارا", en: "Chihaya Hagiwara" },
  { key: "ran", ar: "ران موري", en: "Ran Mouri" },
  { key: "jugo", ar: "يوغو يوكوميزو", en: "Jugo Yokomizo" },
  { key: "masumi", ar: "ماسومي سيرا", en: "Masumi Sera" },
  { key: "other", ar: "شخصية أخرى", en: "Other" },
];

export const MOVIE29_COMPARISON_OPTIONS: Array<{
  key: Exclude<Movie29Comparison, "">;
  ar: string;
  en: string;
}> = [
  { key: "better", ar: "أفضل من الفيلمين 27 و28", en: "Better than M27 & M28" },
  { key: "similar", ar: "بمستوى مشابه لهما", en: "On a similar level" },
  { key: "lower", ar: "أقل من الفيلمين السابقين", en: "Lower than previous films" },
  { key: "unseen", ar: "لم أشاهدهما بعد", en: "Haven't seen them yet" },
];

export async function fetchMovie29Event(voterKey: string): Promise<Movie29EventPayload> {
  const qs = voterKey ? `?voterKey=${encodeURIComponent(voterKey)}` : "";
  const res = await fetch(`/api/events/movie29${qs}`);
  if (!res.ok) throw new Error("Failed to load Movie 29 event");
  return res.json();
}

export async function submitMovie29Rating(payload: {
  voterKey: string;
  authorName: string;
  authorPhoto: string;
  isGoogle: boolean;
  score: number;
  storyScore: number | null;
  actionScore: number | null;
  charactersScore: number | null;
  musicScore: number | null;
  recommend: Movie29Recommend;
}): Promise<{ summary: Movie29Summary; myRating: Movie29MyRating }> {
  const res = await fetch("/api/events/movie29/rating", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || "Failed to save rating");
  }
  return res.json();
}

export async function submitMovie29Poll(payload: {
  voterKey: string;
  favoriteCharacter?: Movie29FavChar;
  comparisonVote?: Movie29Comparison;
  recommend?: Movie29Recommend;
}): Promise<{ summary: Movie29Summary; myPoll: Movie29MyPoll }> {
  const res = await fetch("/api/events/movie29/poll", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to save poll vote");
  return res.json();
}

export async function postMovie29Opinion(payload: {
  voterKey: string;
  authorName: string;
  authorPhoto: string;
  isGoogle: boolean;
  score: number | null;
  title: string;
  body: string;
  category: Movie29OpinionCategory;
  spoiler: boolean;
}): Promise<{ opinion: Movie29Opinion; summary: Movie29Summary }> {
  const res = await fetch("/api/events/movie29/opinions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || "Failed to publish opinion");
  }
  return res.json();
}

export async function deleteMovie29Opinion(
  opinionId: string,
  voterKey: string,
  staffToken?: string | null
): Promise<{ summary: Movie29Summary }> {
  const headers: Record<string, string> = {};
  if (staffToken) headers.Authorization = `Bearer ${staffToken}`;
  const res = await fetch(
    `/api/events/movie29/opinions/${encodeURIComponent(opinionId)}?voterKey=${encodeURIComponent(voterKey)}`,
    { method: "DELETE", headers }
  );
  if (!res.ok) throw new Error("Failed to delete opinion");
  return res.json();
}

export async function toggleMovie29OpinionLike(
  opinionId: string,
  voterKey: string
): Promise<{ liked: boolean; likesCount: number }> {
  const res = await fetch(`/api/events/movie29/opinions/${encodeURIComponent(opinionId)}/like`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voterKey }),
  });
  if (!res.ok) throw new Error("Failed to update like");
  return res.json();
}

export async function postMovie29Reply(
  opinionId: string,
  payload: {
    voterKey: string;
    authorName: string;
    authorPhoto: string;
    isGoogle: boolean;
    body: string;
  }
): Promise<{ reply: Movie29Reply; summary: Movie29Summary }> {
  const res = await fetch(`/api/events/movie29/opinions/${encodeURIComponent(opinionId)}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to post reply");
  return res.json();
}

export async function deleteMovie29Reply(
  replyId: string,
  voterKey: string,
  staffToken?: string | null
): Promise<{ opinionId: string; summary: Movie29Summary }> {
  const headers: Record<string, string> = {};
  if (staffToken) headers.Authorization = `Bearer ${staffToken}`;
  const res = await fetch(
    `/api/events/movie29/replies/${encodeURIComponent(replyId)}?voterKey=${encodeURIComponent(voterKey)}`,
    { method: "DELETE", headers }
  );
  if (!res.ok) throw new Error("Failed to delete reply");
  return res.json();
}
