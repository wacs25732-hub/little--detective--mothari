import { Episode } from "../types";
import { Language } from "./i18n";

export interface GmailEpisodePayload {
  id: string;
  showId?: string;
  title: string;
  episodeNumber: number;
  type?: string;
  description?: string;
}

export interface GmailSubscribersPreview {
  totalEnabled: number;
  matchingCount: number;
  maskedRecipients: string[];
}

export interface GmailBroadcastResult {
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  totalSubscribers: number;
  senderEmail: string;
  errors?: string[];
}

export function toGmailEpisodePayload(ep: Episode): GmailEpisodePayload {
  return {
    id: ep.id,
    showId: ep.showId,
    title: ep.title,
    episodeNumber: ep.episodeNumber,
    type: ep.type,
    description: ep.description,
  };
}

export async function sendTestAlertViaGmail(params: {
  gmailToken: string;
  email: string;
  language: Language;
}): Promise<{ sent: boolean; senderEmail?: string; error?: string }> {
  const res = await fetch("/api/notifications/gmail-send-test", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.gmailToken}`,
    },
    body: JSON.stringify({
      email: params.email,
      language: params.language,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Gmail send failed");
  }
  return data;
}

export async function fetchGmailSubscribersPreview(params: {
  roomToken: string;
  episodes: GmailEpisodePayload[];
}): Promise<GmailSubscribersPreview> {
  const res = await fetch("/api/notifications/gmail-subscribers-preview", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.roomToken}`,
    },
    body: JSON.stringify({ episodes: params.episodes }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to load subscribers preview");
  }
  return data as GmailSubscribersPreview;
}

export async function broadcastEpisodesViaGmail(params: {
  gmailToken: string;
  roomToken: string;
  episodes: GmailEpisodePayload[];
}): Promise<GmailBroadcastResult> {
  const res = await fetch("/api/notifications/gmail-broadcast", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.gmailToken}`,
      "X-Room-Token": params.roomToken,
    },
    body: JSON.stringify({ episodes: params.episodes }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to broadcast Gmail alerts");
  }
  return data as GmailBroadcastResult;
}
