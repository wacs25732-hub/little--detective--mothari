import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  Check,
  LogIn,
  MessageSquare,
  Monitor,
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
  createComment,
  deleteComment,
  fetchComments,
  updateComment,
} from "../lib/firestoreComments";
import { trackSiteEvent } from "../lib/activityTracker";
import { useMemberIdentity } from "../lib/useMemberIdentity";

interface DesktopCommentsSectionProps {
  language: Language;
  phoneMode: boolean;
  memberUser: User | null;
  isMemberSigningIn: boolean;
  onSignInGoogle: () => Promise<void> | void;
  canModerate: boolean;
  episodes: Episode[];
  movies: Episode[];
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
        className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0 bg-[#090D16]"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-9 h-9 rounded-full border border-white/15 bg-red-950/50 text-red-200 text-xs font-bold flex items-center justify-center shrink-0"
    >
      {getInitials(displayName)}
    </div>
  );
}

export default function DesktopCommentsSection({
  language,
  phoneMode,
  memberUser,
  isMemberSigningIn,
  onSignInGoogle,
  canModerate,
  episodes,
  movies,
}: DesktopCommentsSectionProps) {
  const isAr = language === "ar";
  const isVerifiedMember = Boolean(memberUser && memberUser.emailVerified);
  const memberIdentity = useMemberIdentity(memberUser, isAr ? "عضو المحقق" : "Member");

  const [comments, setComments] = useState<CloudComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [filterMode, setFilterMode] = useState<"all" | "general" | "media">("all");
  const [targetId, setTargetId] = useState<string>("general");
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const targetOptions = useMemo(() => {
    const generalLabel = isAr ? "نقاش عام" : "General Discussion";
    const items: Array<{ id: string; label: string }> = [
      { id: "general", label: generalLabel },
    ];

    const sortedMovies = [...movies].sort((a, b) => a.episodeNumber - b.episodeNumber).slice(0, 40);
    for (const m of sortedMovies) {
      const label = isAr
        ? `فيلم ${m.episodeNumber}: ${m.title}`
        : `Movie ${m.episodeNumber}: ${m.title}`;
      items.push({ id: m.id, label: label.slice(0, 120) });
    }

    const sortedEpisodes = [...episodes].sort((a, b) => b.episodeNumber - a.episodeNumber).slice(0, 60);
    for (const ep of sortedEpisodes) {
      const label = isAr
        ? `حلقة ${ep.episodeNumber}: ${ep.title}`
        : `Ep ${ep.episodeNumber}: ${ep.title}`;
      items.push({ id: ep.id, label: label.slice(0, 120) });
    }

    return items;
  }, [episodes, movies, isAr]);

  const loadComments = useCallback(
    async (isManualRefresh = false) => {
      if (phoneMode) return;
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const list = await fetchComments(50);
        setComments(list);
      } catch {
        setErrorMsg(
          isAr
            ? "تعذر تحميل التعليقات حالياً. حاول مرة أخرى."
            : "Could not load comments right now. Please try again."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [phoneMode, isAr]
  );

  useEffect(() => {
    if (phoneMode) return;
    void loadComments(false);
  }, [phoneMode, loadComments]);

  const filteredComments = useMemo(() => {
    if (filterMode === "general") {
      return comments.filter((c) => c.targetId === "general");
    }
    if (filterMode === "media") {
      return comments.filter((c) => c.targetId !== "general");
    }
    return comments;
  }, [comments, filterMode]);

  // Strict desktop-only guard
  if (phoneMode) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!memberUser || !memberUser.emailVerified || submitting) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      toast.error(isAr ? "اكتب تعليقك أولاً" : "Write a comment first");
      return;
    }

    const selectedOption =
      targetOptions.find((opt) => opt.id === targetId) || targetOptions[0];

    setSubmitting(true);
    try {
      const created = await createComment(memberUser, {
        targetId: selectedOption.id,
        targetLabel: selectedOption.label,
        content: trimmed,
      });
      setComments((prev) => [created, ...prev]);
      setDraft("");
      trackSiteEvent("comment_post", {
        targetId: selectedOption.id,
        targetLabel: selectedOption.label,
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
        targetId: commentId,
        targetLabel: "تعليق مجتمع",
        user: memberUser,
      });
      toast.success(isAr ? "تم حذف التعليق" : "Comment deleted");
    } catch {
      toast.error(isAr ? "تعذر حذف التعليق" : "Failed to delete comment");
    } finally {
      setDeletingId(null);
    }
  };

  const generalCount = comments.filter((c) => c.targetId === "general").length;
  const mediaCount = comments.length - generalCount;

  return (
    <section
      aria-label={isAr ? "تعليقات المجتمع" : "Community Comments"}
      className="glass-surface border border-white/12 rounded-2xl p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="w-5 h-5 text-red-400 shrink-0" />
            <h2 className="text-xl font-bold text-white truncate">
              {isAr ? "تعليقات المجتمع" : "Community Comments"}
            </h2>
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1 text-slate-300">
              <Monitor className="w-3.5 h-3.5 text-red-400/80" />
              <span>{isAr ? "وضع الحاسوب فقط" : "Desktop mode only"}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {isAr ? `${comments.length} تعليق` : `${comments.length} comments`}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadComments(true)}
          disabled={refreshing || loading}
          className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>{isAr ? "تحديث" : "Refresh"}</span>
        </button>
      </div>

      {/* Composer */}
      {isVerifiedMember && memberUser ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="flex items-start gap-3">
            <AvatarBadge
              photoURL={memberIdentity.photoURL}
              displayName={memberIdentity.displayName}
            />
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  {memberIdentity.displayName}
                </span>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  aria-label={isAr ? "موضوع التعليق" : "Comment topic"}
                  className="bg-[#090D16] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-red-500/60 max-w-[280px]"
                >
                  {targetOptions.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#090D16] text-slate-200">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, COMMENT_MAX_CONTENT))}
                placeholder={
                  isAr
                    ? "شارك رأيك حول الحلقات، الأفلام، أو نظرياتك حول القضية..."
                    : "Share your thoughts on an episode, movie, or theory..."
                }
                rows={3}
                maxLength={COMMENT_MAX_CONTENT}
                className="w-full rounded-xl bg-[#090D16]/90 border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500/60 resize-y"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {draft.length} / {COMMENT_MAX_CONTENT}
                </span>
                <button
                  type="submit"
                  disabled={submitting || !draft.trim()}
                  className="glass-btn-active inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? isAr
                        ? "جارٍ النشر..."
                        : "Posting..."
                      : isAr
                      ? "نشر التعليق"
                      : "Post Comment"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#090D16]/70 px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">
              {isAr ? "سجّل دخولك للمشاركة بالتعليقات" : "Sign in to join the discussion"}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? "يمكنك تصفح كل التعليقات الآن، أو تسجيل الدخول بحساب Google الموثق لإضافة تعليقك."
                : "Browse all comments freely, or sign in with a verified Google account to post."}
            </p>
          </div>
          <button
            type="button"
            disabled={isMemberSigningIn}
            onClick={() => void onSignInGoogle()}
            className="glass-btn-active inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white shrink-0 whitespace-nowrap disabled:opacity-50 cursor-pointer"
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
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-1 border-b border-white/[0.08]">
        {[
          {
            id: "all" as const,
            label: isAr ? `الكل (${comments.length})` : `All (${comments.length})`,
          },
          {
            id: "general" as const,
            label: isAr ? `نقاش عام (${generalCount})` : `General (${generalCount})`,
          },
          {
            id: "media" as const,
            label: isAr ? `الحلقات والأفلام (${mediaCount})` : `Episodes & Movies (${mediaCount})`,
          },
        ].map((tab) => {
          const active = filterMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer font-mono tabular-nums ${
                active
                  ? "border-red-500 text-white"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* States: Loading / Error / Empty / List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-start gap-3 animate-pulse">
              <div className="w-9 h-9 rounded-full bg-white/10 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 rounded bg-white/10" />
                <div className="h-3 w-full max-w-xl rounded bg-white/[0.07]" />
              </div>
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="rounded-xl border border-red-500/30 bg-red-950/20 px-4 py-5 text-center space-y-3">
          <p className="text-sm text-red-200">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadComments(false)}
            className="glass-btn px-4 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
          >
            {isAr ? "إعادة المحاولة" : "Retry"}
          </button>
        </div>
      ) : filteredComments.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#090D16]/60 px-4 py-10 text-center space-y-1.5">
          <MessageSquare className="w-6 h-6 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-300">
            {isAr ? "لا توجد تعليقات بعد" : "No comments yet"}
          </p>
          <p className="text-xs text-slate-500">
            {isAr ? "كن أول من يفتح النقاش هنا." : "Be the first to start the discussion."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.07]">
          {filteredComments.map((comment) => {
            const isOwner = Boolean(memberUser && memberUser.uid === comment.ownerId);
            const canDelete = isOwner || (isVerifiedMember && canModerate);
            const isEditing = editingId === comment.commentId;
            const isConfirmingDelete = confirmDeleteId === comment.commentId;
            const wasEdited = comment.updatedAtMs - comment.createdAtMs > 5000;

            return (
              <li key={comment.commentId} className="py-4 first:pt-1 last:pb-1">
                <div className="flex items-start gap-3">
                  <AvatarBadge
                    photoURL={comment.photoURL}
                    displayName={comment.displayName}
                  />

                  <div className="flex-1 min-w-0">
                    {/* Unboxed inline metadata row separated by middots */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs min-w-0">
                        <span className="font-bold text-white truncate max-w-[200px]">
                          {comment.displayName}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-red-400/90 font-medium truncate max-w-[280px]">
                          {comment.targetLabel}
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
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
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
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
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
                                className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {isAr ? "تأكيد الحذف" : "Delete"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer"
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
                          rows={3}
                          maxLength={COMMENT_MAX_CONTENT}
                          className="w-full rounded-xl bg-[#090D16] border border-red-500/50 px-3 py-2 text-sm text-white focus:outline-none resize-y"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {editDraft.length} / {COMMENT_MAX_CONTENT}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft("");
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-200 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{isAr ? "إلغاء" : "Cancel"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit || !editDraft.trim()}
                              onClick={() => void handleSaveEdit(comment.commentId)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{isAr ? "حفظ" : "Save"}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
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
    </section>
  );
}
