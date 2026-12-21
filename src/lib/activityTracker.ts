import { User } from "firebase/auth";
import { SiteEventType } from "../types";
import { auth } from "./auth";
import { getEffectiveMemberIdentity, sanitizeAvatarUrl } from "./memberProfile";
import { safeStorageGet, safeStorageSet } from "./storage";

const VISITOR_ID_STORAGE_KEY = "conan_visitor_id";

function getOrCreateVisitorId(): string {
  try {
    const existing = safeStorageGet(VISITOR_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    safeStorageSet(VISITOR_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `v_${Date.now().toString(36)}_tmp`;
  }
}

export interface TrackEventPayload {
  targetId?: string;
  targetLabel?: string;
  detail?: string;
  user?: User | null;
  layoutMode?: "desktop" | "phone";
}

const lastEventTimestamps = new Map<string, number>();

export function trackSiteEvent(eventType: SiteEventType, payload: TrackEventPayload = {}): void {
  try {
    if (typeof window === "undefined") return;

    const targetId = (payload.targetId || "").trim().slice(0, 140);
    const targetLabel = (payload.targetLabel || "").trim().slice(0, 180);
    const detail = (payload.detail || "").trim().slice(0, 260);

    // Lightweight burst deduplication for identical rapid events
    const dedupeKey = `${eventType}:${targetId}:${targetLabel}`;
    const now = Date.now();
    const minGapMs = eventType === "tab_view" ? 800 : eventType === "search" ? 1500 : 400;
    const prev = lastEventTimestamps.get(dedupeKey) || 0;
    if (now - prev < minGapMs) return;
    lastEventTimestamps.set(dedupeKey, now);

    const domPhone =
      typeof document !== "undefined" && document.documentElement.dataset.phoneMode === "true";
    const layoutMode =
      payload.layoutMode ||
      (domPhone || safeStorageGet("conan_phone_mode") === "true" ? "phone" : "desktop");

    const user = payload.user ?? auth.currentUser ?? null;
    const accountType = user ? "google" : "guest";
    const accountUid = user?.uid ? user.uid.slice(0, 128) : "";
    const identity = getEffectiveMemberIdentity(user);
    const accountName = identity.displayName.slice(0, 80);
    const accountEmail = user?.email ? user.email.trim().slice(0, 180) : "";
    const accountPhoto = sanitizeAvatarUrl(identity.photoURL);

    void fetch("/api/stats/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitorId: getOrCreateVisitorId(),
        layoutMode,
        accountType,
        accountUid,
        accountName,
        accountEmail,
        accountPhoto,
        eventType,
        targetId,
        targetLabel,
        detail,
      }),
      keepalive: true,
    }).catch(() => {
      /* non-blocking analytics */
    });
  } catch {
    /* non-blocking analytics */
  }
}
