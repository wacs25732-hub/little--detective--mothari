import { FormEvent, useCallback, useEffect, useState } from "react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  Check,
  LogIn,
  MessageSquare,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Episode } from "../types";
import { Language } from "../lib/i18n";
import {
  CloudComment,
  COMMENT_MAX_CONTENT,
  COMMENT_MAX_TARGET_LABEL,
  createComment,
  deleteComment,
  fetchCommentsForTarget,
  updateComment,
} from "../lib/firestoreComments";
import { trackSiteEvent } from "../lib/activityTracker";
import { useMemberIdentity } from "../lib/useMemberIdentity";

interface PlayerCommentsPanelProps {
  episode: Episode;
  language: Language;
  memberUser: User | null;
  isMemberSigningIn?: boolean;
  onSignInGoogle?: () => Promise<boolean | void> | void;
  canModerate?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatRelativeTime(timestampMs: number, language: Language): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) {
    return language === "ar" ? "الآن" : "just now";
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === "ar" ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return language === "ar" ? `منذ ${diffHour} س` : `${diffHour}h ago`;
  }
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) {
    return language === "ar" ? `منذ ${diffDay} يوم` : `${diffDay}d ago`;
  }
  try {
    return new Intl.DateTimeFormat(language === "ar" ? "ar" : "en", {
      month: "short",
      day: "numeric",
    }).format(new Date(timestampMs));
  } catch {
    return "";
  }
}

function AvatarBadge({
  photoURL,
  displayName,
}: {
  photoURL: string;
  displayName: string;
}) {
  const [failed, setFailed] = useState(false);

  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0 bg-[#07090E]"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-8 h-8 rounded-full border border-white/15 bg-red-950/50 text-red-200 text-[11px] font-bold flex items-center justify-center shrink-0"
    >
      {getInitials(displayName)}
    </div>
  );
}

export default function PlayerCommentsPanel({
  episode,
  language,
  memberUser,
  isMemberSigningIn = false,
  onSignInGoogle,
  canModerate = false,
}: PlayerCommentsPanelProps) {
  const isAr = language === "ar";
  const isMovie = episode.type === "movie" || episode.showId === "conan-movies";
  const targetLabel = (
    isAr
      ? `${isMovie ? "فيلم" : "حلقة"} ${episode.episodeNumber}: ${episode.title}`
      : `${isMovie ? "Movie" : "Ep"} ${episode.episodeNumber}: ${episode.title}`
  ).slice(0, COMMENT_MAX_TARGET_LABEL);

  const isVerifiedMember = Boolean(memberUser && memberUser.emailVerified);
  const memberIdentity = useMemberIdentity(memberUser, isAr ? "عضو" : "Member");

  const [comments, setComments] = useState<CloudComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadComments = useCallback(
    async (manual = false) => {
      if (manual) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const list = await fetchCommentsForTarget(episode.id, 50);
        setComments(list);
      } catch {
        setErrorMsg(
          isAr
            ? "تعذر تحميل تعليقات هذه الحلقة حالياً."
            : "Could not load comments for this episode right now."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [episode.id, isAr]
  );

  useEffect(() => {
    setDraft("");
    setEditingId(null);
    setConfirmDeleteId(null);
    void loadComments(false);
  }, [episode.id, loadComments]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!memberUser || !memberUser.emailVerified || submitting) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      toast.error(isAr ? "اكتب تعليقك أولاً" : "Write a comment first");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createComment(memberUser, {
        targetId: episode.id,
        targetLabel,
        content: trimmed,
      });
      setComments((prev) => [created, ...prev]);
      setDraft("");
      trackSiteEvent("comment_post", {
        targetId: episode.id,
        targetLabel,
        detail: trimmed.slice(0, 120),
        user: memberUser,
      });
      toast.success(isAr ? "تم نشر تعليقك بنجاح" : "Comment posted");
    } catch {
      toast.error(
        isAr
          ? "فشل نشر التعليق. تأكد من صلاحية الحساب واتصالك."
          : "Failed to post comment. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (comment: CloudComment) => {
    setConfirmDeleteId(null);
    setEditingId(comment.commentId);
    setEditDraft(comment.content);
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!memberUser || !memberUser.emailVerified || savingEdit) return;
    const trimmed = editDraft.trim();
    if (!trimmed) {
      toast.error(isAr ? "لا يمكن حفظ تعليق فارغ" : "Comment cannot be empty");
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateComment(memberUser, commentId, trimmed);
      setComments((prev) =>
        prev.map((c) =>
          c.commentId === commentId
            ? {
                ...c,
                content: updated.content,
                displayName: updated.displayName,
                photoURL: updated.photoURL,
                updatedAtMs: updated.updatedAtMs,
              }
            : c
        )
      );
      setEditingId(null);
      setEditDraft("");
      toast.success(isAr ? "تم تعديل التعليق" : "Comment updated");
    } catch {
      toast.error(isAr ? "تعذر تعديل التعليق" : "Failed to update comment");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (deletingId) return;
    setDeletingId(commentId);
    try {
      await deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.commentId !== commentId));
      setConfirmDeleteId(null);
      trackSiteEvent("comment_delete", {
        targetId: episode.id,
        targetLabel,
        detail: `حذف من المشغّل (${commentId})`,
        user: memberUser,
      });
      toast.success(isAr ? "تم حذف التعليق" : "Comment deleted");
    } catch {
      toast.error(isAr ? "تعذر حذف التعليق" : "Failed to delete comment");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-red-500 shrink-0" />
          <h3 className="text-sm font-bold text-white truncate">
            {isAr ? "تعليقات المشاهدين" : "Viewer Comments"}
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            ({comments.length})
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadComments(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>{isAr ? "تحديث" : "Refresh"}</span>
        </button>
      </div>

      {/* Composer */}
      {isVerifiedMember && memberUser ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AvatarBadge
              photoURL={memberIdentity.photoURL}
              displayName={memberIdentity.displayName}
            />
            <div className="flex-1 min-w-0 space-y-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, COMMENT_MAX_CONTENT))}
                placeholder={
                  isAr
                    ? `اكتب تعليقك حول ${isMovie ? "هذا الفيلم" : "هذه الحلقة"}...`
                    : `Share your thoughts about this ${isMovie ? "movie" : "episode"}...`
                }
                rows={2}
                maxLength={COMMENT_MAX_CONTENT}
                className="w-full rounded-lg bg-[#07090E] border border-white/12 px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500/60 resize-y"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {draft.length} / {COMMENT_MAX_CONTENT}
                </span>
                <button
                  type="submit"
                  disabled={submitting || !draft.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? isAr
                        ? "جارٍ النشر..."
                        : "Posting..."
                      : isAr
                      ? "إرسال"
                      : "Post"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-lg border border-white/10 bg-[#07090E]/80 px-3.5 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-300">
            {isAr
              ? "سجّل دخولك بحساب Google الموثق لإضافة تعليقك على هذه الحلقة."
              : "Sign in with a verified Google account to comment on this episode."}
          </p>
          {onSignInGoogle && (
            <button
              type="button"
              disabled={isMemberSigningIn}
              onClick={() => void onSignInGoogle()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>
                {isMemberSigningIn
                  ? isAr
                    ? "جارٍ الاتصال..."
                    : "Signing in..."
                  : isAr
                  ? "دخول Google"
                  : "Sign in"}
              </span>
            </button>
          )}
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="space-y-3 py-2">
          {[1, 2].map((row) => (
            <div key={row} className="flex items-start gap-2.5 animate-pulse">
              <div className="w-8 h-8 rounded-full bg-white/10 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-36 rounded bg-white/10" />
                <div className="h-3 w-full rounded bg-white/[0.07]" />
              </div>
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="rounded-lg border border-red-500/30 bg-red-950/20 px-3.5 py-4 text-center space-y-2">
          <p className="text-xs text-red-200">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadComments(false)}
            className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            {isAr ? "إعادة المحاولة" : "Retry"}
          </button>
        </div>
      ) : comments.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-4">
          {isAr
            ? "لا توجد تعليقات على هذه الحلقة بعد. كن أول من يشارك رأيه."
            : "No comments for this episode yet. Be the first to share your thoughts."}
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.07]">
          {comments.map((comment) => {
            const isOwner = Boolean(memberUser && memberUser.uid === comment.ownerId);
            const canDelete = isOwner || (isVerifiedMember && canModerate);
            const isEditing = editingId === comment.commentId;
            const isConfirmingDelete = confirmDeleteId === comment.commentId;
            const wasEdited = comment.updatedAtMs - comment.createdAtMs > 5000;

            return (
              <li key={comment.commentId} className="py-3 first:pt-1 last:pb-0">
                <div className="flex items-start gap-2.5">
                  <AvatarBadge
                    photoURL={comment.photoURL}
                    displayName={comment.displayName}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs min-w-0">
                        <span className="font-bold text-white truncate max-w-[180px]">
                          {comment.displayName}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
                          {formatRelativeTime(comment.createdAtMs, language)}
                          {wasEdited ? (isAr ? " (معدّل)" : " (edited)") : ""}
                        </span>
                      </div>

                      {!isEditing && (isOwner || canDelete) && (
                        <div className="flex items-center gap-1 shrink-0">
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(comment)}
                              aria-label={isAr ? "تعديل التعليق" : "Edit comment"}
                              title={isAr ? "تعديل" : "Edit"}
                              className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && !isConfirmingDelete && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(comment.commentId)}
                              aria-label={isAr ? "حذف التعليق" : "Delete comment"}
                              title={isAr ? "حذف" : "Delete"}
                              className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isConfirmingDelete && (
                            <div className="inline-flex items-center gap-1 text-[11px]">
                              <button
                                type="button"
                                disabled={deletingId === comment.commentId}
                                onClick={() => void handleDelete(comment.commentId)}
                                className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {isAr ? "تأكيد" : "Delete"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer"
                              >
                                {isAr ? "إلغاء" : "Cancel"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          value={editDraft}
                          onChange={(e) =>
                            setEditDraft(e.target.value.slice(0, COMMENT_MAX_CONTENT))
                          }
                          rows={2}
                          maxLength={COMMENT_MAX_CONTENT}
                          className="w-full rounded-lg bg-[#07090E] border border-red-500/50 px-3 py-2 text-xs text-white focus:outline-none resize-y"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-xs text-slate-200 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>{isAr ? "إلغاء" : "Cancel"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit || !editDraft.trim()}
                            onClick={() => void handleSaveEdit(comment.commentId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>{isAr ? "حفظ" : "Save"}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                        {comment.content}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
