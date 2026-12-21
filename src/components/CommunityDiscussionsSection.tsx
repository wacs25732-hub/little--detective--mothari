import { useCallback, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  LogIn,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  createDiscussionReply,
  createDiscussionTopic,
  deleteDiscussionReply,
  deleteDiscussionTopic,
  DISCUSSION_MAX_BODY,
  DISCUSSION_MAX_REPLY,
  DISCUSSION_MAX_TITLE,
  DiscussionCategory,
  DiscussionReply,
  DiscussionTopic,
  fetchDiscussionReplies,
  fetchDiscussionTopics,
} from "../lib/firestoreDiscussions";
import { trackSiteEvent } from "../lib/activityTracker";
import { useMemberIdentity } from "../lib/useMemberIdentity";

interface CommunityDiscussionsSectionProps {
  language: "ar" | "en";
  memberUser: User | null;
  isMemberSigningIn: boolean;
  isStaffAuthorized: boolean;
  onSignInGoogle: () => void;
}

const CATEGORY_META: Record<
  DiscussionCategory,
  { ar: string; en: string; className: string }
> = {
  general: {
    ar: "نقاش عام",
    en: "General",
    className: "text-sky-300 border-sky-500/30 bg-sky-500/10",
  },
  theory: {
    ar: "نظريات واستنتاجات",
    en: "Theories",
    className: "text-amber-300 border-amber-500/30 bg-amber-500/10",
  },
  episode: {
    ar: "حلقات",
    en: "Episodes",
    className: "text-red-300 border-red-500/30 bg-red-500/10",
  },
  movie: {
    ar: "أفلام",
    en: "Movies",
    className: "text-purple-300 border-purple-500/30 bg-purple-500/10",
  },
  character: {
    ar: "شخصيات",
    en: "Characters",
    className: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatTime(ms: number, language: "ar" | "en"): string {
  try {
    return new Intl.DateTimeFormat(language === "ar" ? "ar" : "en", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

function MemberAvatar({ photoURL, name }: { photoURL: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0 bg-[#07090E]"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="w-9 h-9 rounded-full bg-red-950/70 border border-red-500/30 text-red-200 text-xs font-bold flex items-center justify-center shrink-0"
    >
      {getInitials(name)}
    </div>
  );
}

export default function CommunityDiscussionsSection({
  language,
  memberUser,
  isMemberSigningIn,
  isStaffAuthorized,
  onSignInGoogle,
}: CommunityDiscussionsSectionProps) {
  const isAr = language === "ar";
  const memberIdentity = useMemberIdentity(memberUser, "عضو");
  const [topics, setTopics] = useState<DiscussionTopic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<"all" | DiscussionCategory>("all");
  const [sortBy, setSortBy] = useState<"latest" | "replies">("latest");
  const [searchQuery, setSearchQuery] = useState("");

  // New topic composer
  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [newCategory, setNewCategory] = useState<DiscussionCategory>("theory");
  const [newSpoiler, setNewSpoiler] = useState(false);
  const [isPostingTopic, setIsPostingTopic] = useState(false);

  // Active topic detail + replies
  const [activeTopic, setActiveTopic] = useState<DiscussionTopic | null>(null);
  const [replies, setReplies] = useState<DiscussionReply[]>([]);
  const [isLoadingReplies, setIsLoadingReplies] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [isPostingReply, setIsPostingReply] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadTopics = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await fetchDiscussionTopics(50);
      setTopics(list);
    } catch {
      toast.error(isAr ? "تعذّر تحميل المناقشات الآن." : "Failed to load discussions.");
    } finally {
      setIsLoading(false);
    }
  }, [isAr]);

  useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

  const openTopic = useCallback(
    async (topic: DiscussionTopic) => {
      setActiveTopic(topic);
      setReplyText("");
      setIsLoadingReplies(true);
      try {
        const list = await fetchDiscussionReplies(topic.topicId, 100);
        setReplies(list);
      } catch {
        toast.error(isAr ? "تعذّر تحميل الردود." : "Failed to load replies.");
      } finally {
        setIsLoadingReplies(false);
      }
    },
    [isAr]
  );

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = topics.filter((tp) => {
      if (categoryFilter !== "all" && tp.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tp.title.toLowerCase().includes(q) ||
        tp.body.toLowerCase().includes(q) ||
        tp.displayName.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sortBy === "replies"
        ? b.replyCount - a.replyCount || b.updatedAtMs - a.updatedAtMs
        : b.updatedAtMs - a.updatedAtMs
    );
  }, [topics, categoryFilter, searchQuery, sortBy]);

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberUser) {
      onSignInGoogle();
      return;
    }
    if (newTitle.trim().length < 2 || newBody.trim().length < 2) {
      toast.error(isAr ? "يرجى كتابة عنوان ومحتوى للمناقشة." : "Please enter a title and body.");
      return;
    }
    setIsPostingTopic(true);
    try {
      const created = await createDiscussionTopic(memberUser, {
        title: newTitle,
        body: newBody,
        category: newCategory,
        spoiler: newSpoiler,
      });
      setTopics((prev) => [created, ...prev]);
      setNewTitle("");
      setNewBody("");
      setNewSpoiler(false);
      setShowComposer(false);
      trackSiteEvent("discussion_create", {
        targetId: created.topicId,
        targetLabel: created.title,
        detail: CATEGORY_META[created.category].ar,
        user: memberUser,
      });
      toast.success(isAr ? "تم نشر موضوع النقاش بنجاح!" : "Discussion topic posted!");
      void openTopic(created);
    } catch {
      toast.error(isAr ? "فشل نشر المناقشة، تأكد من تسجيل الدخول بحساب Google." : "Could not post discussion.");
    } finally {
      setIsPostingTopic(false);
    }
  };

  const handleCreateReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic) return;
    if (!memberUser) {
      onSignInGoogle();
      return;
    }
    if (!replyText.trim()) return;
    setIsPostingReply(true);
    try {
      const created = await createDiscussionReply(memberUser, activeTopic.topicId, replyText);
      setReplies((prev) => [...prev, created]);
      setReplyText("");
      setActiveTopic((prev) =>
        prev ? { ...prev, replyCount: prev.replyCount + 1, updatedAtMs: Date.now() } : prev
      );
      setTopics((prev) =>
        prev.map((tp) =>
          tp.topicId === activeTopic.topicId
            ? { ...tp, replyCount: tp.replyCount + 1, updatedAtMs: Date.now() }
            : tp
        )
      );
      trackSiteEvent("discussion_reply", {
        targetId: activeTopic.topicId,
        targetLabel: activeTopic.title,
        detail: created.content.slice(0, 120),
        user: memberUser,
      });
      toast.success(isAr ? "تمت إضافة ردّك بنجاح." : "Reply posted.");
    } catch {
      toast.error(isAr ? "تعذّر إرسال الرد حالياً." : "Could not send reply.");
    } finally {
      setIsPostingReply(false);
    }
  };

  const handleDeleteTopic = async (topic: DiscussionTopic) => {
    setDeletingId(topic.topicId);
    try {
      await deleteDiscussionTopic(topic.topicId);
      setTopics((prev) => prev.filter((tp) => tp.topicId !== topic.topicId));
      if (activeTopic?.topicId === topic.topicId) {
        setActiveTopic(null);
        setReplies([]);
      }
      trackSiteEvent("discussion_delete", {
        targetId: topic.topicId,
        targetLabel: topic.title,
        detail: "حذف موضوع نقاش",
        user: memberUser,
      });
      toast.success(isAr ? "تم حذف الموضوع." : "Topic deleted.");
    } catch {
      toast.error(isAr ? "تعذّر حذف الموضوع." : "Could not delete topic.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteReply = async (reply: DiscussionReply) => {
    if (!activeTopic) return;
    setDeletingId(reply.replyId);
    try {
      await deleteDiscussionReply(activeTopic.topicId, reply.replyId);
      setReplies((prev) => prev.filter((r) => r.replyId !== reply.replyId));
      setActiveTopic((prev) =>
        prev ? { ...prev, replyCount: Math.max(0, prev.replyCount - 1) } : prev
      );
      setTopics((prev) =>
        prev.map((tp) =>
          tp.topicId === activeTopic.topicId
            ? { ...tp, replyCount: Math.max(0, tp.replyCount - 1) }
            : tp
        )
      );
      trackSiteEvent("discussion_delete", {
        targetId: reply.replyId,
        targetLabel: activeTopic.title,
        detail: "حذف رد في نقاش",
        user: memberUser,
      });
      toast.success(isAr ? "تم حذف الرد." : "Reply deleted.");
    } catch {
      toast.error(isAr ? "تعذّر حذف الرد." : "Could not delete reply.");
    } finally {
      setDeletingId(null);
    }
  };

  // Single Topic Detail View
  if (activeTopic) {
    const meta = CATEGORY_META[activeTopic.category];
    const canDeleteTopic =
      Boolean(memberUser && memberUser.uid === activeTopic.ownerId) || isStaffAuthorized;
    const isSpoilerHidden = activeTopic.spoiler && !revealedSpoilers[activeTopic.topicId];

    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTopic(null);
              setReplies([]);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#151c2c] hover:bg-[#1e273b] border border-white/15 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <ArrowRight className={`w-4 h-4 ${isAr ? "" : "rotate-180"}`} />
            <span>{isAr ? "العودة إلى المناقشات" : "Back to discussions"}</span>
          </button>

          {canDeleteTopic && (
            <button
              type="button"
              disabled={deletingId === activeTopic.topicId}
              onClick={() => void handleDeleteTopic(activeTopic)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600/15 hover:bg-red-600 border border-red-500/30 text-xs font-semibold text-red-200 hover:text-white cursor-pointer transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAr ? "حذف الموضوع" : "Delete topic"}</span>
            </button>
          )}
        </div>

        {/* Topic Post */}
        <article className="bg-[#0D111A] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <MemberAvatar photoURL={activeTopic.photoURL} name={activeTopic.displayName} />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">{activeTopic.displayName}</span>
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.className}`}>
                  {isAr ? meta.ar : meta.en}
                </span>
                {activeTopic.spoiler && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-semibold">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{isAr ? "حرق أحداث" : "Spoiler"}</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                {formatTime(activeTopic.createdAtMs, language)}
              </p>
            </div>
          </div>

          <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
            {activeTopic.title}
          </h2>

          {isSpoilerHidden ? (
            <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{isAr ? "هذا الموضوع يحتوي على حرق أحداث، اضغط لإظهار المحتوى." : "This topic contains spoilers. Click to reveal."}</span>
              </p>
              <button
                type="button"
                onClick={() =>
                  setRevealedSpoilers((prev) => ({ ...prev, [activeTopic.topicId]: true }))
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 text-xs font-semibold cursor-pointer shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{isAr ? "إظهار المحتوى" : "Reveal"}</span>
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
              {activeTopic.body}
            </p>
          )}
        </article>

        {/* Replies List */}
        <div className="bg-[#0D111A] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-red-400" />
              <span>{isAr ? `الردود (${replies.length})` : `Replies (${replies.length})`}</span>
            </h3>
            <button
              type="button"
              onClick={() => void openTopic(activeTopic)}
              className="p-1.5 rounded-lg bg-[#151c2c] hover:bg-[#1e273b] border border-white/15 text-slate-200 hover:text-white cursor-pointer"
              title={isAr ? "تحديث الردود" : "Refresh"}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReplies ? "animate-spin" : ""}`} />
            </button>
          </div>

          {isLoadingReplies ? (
            <p className="p-6 text-center text-xs text-slate-400">
              {isAr ? "جاري تحميل الردود..." : "Loading replies..."}
            </p>
          ) : replies.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              {isAr ? "لا توجد ردود بعد. كن أول من يشارك برأيه!" : "No replies yet. Be the first to reply!"}
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {replies.map((reply) => {
                const canDeleteReply =
                  Boolean(memberUser && memberUser.uid === reply.ownerId) || isStaffAuthorized;
                return (
                  <li key={reply.replyId} className="p-4 sm:px-5 flex items-start gap-3">
                    <MemberAvatar photoURL={reply.photoURL} name={reply.displayName} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-white">
                            {reply.displayName}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {formatTime(reply.createdAtMs, language)}
                          </span>
                        </div>
                        {canDeleteReply && (
                          <button
                            type="button"
                            disabled={deletingId === reply.replyId}
                            onClick={() => void handleDeleteReply(reply)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                            title={isAr ? "حذف الرد" : "Delete reply"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 mt-1 whitespace-pre-line leading-relaxed">
                        {reply.content}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Reply Composer */}
          <div className="p-4 sm:p-5 border-t border-white/10 bg-[#07090E]">
            {memberUser ? (
              <form onSubmit={handleCreateReply} className="space-y-2.5">
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  maxLength={DISCUSSION_MAX_REPLY}
                  rows={3}
                  placeholder={isAr ? "اكتب ردّك الحقيقي هنا..." : "Write your reply..."}
                  className="w-full bg-[#0D111A] border border-white/15 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 font-mono">
                    {replyText.length}/{DISCUSSION_MAX_REPLY}
                  </span>
                  <button
                    type="submit"
                    disabled={isPostingReply || !replyText.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isPostingReply ? (isAr ? "جاري الإرسال..." : "Sending...") : isAr ? "إرسال الرد" : "Post Reply"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-300">
                  {isAr ? "سجّل الدخول بحساب Google للمشاركة في المناقشة باسمك الحقيقي." : "Sign in with Google to join the discussion."}
                </p>
                <button
                  type="button"
                  disabled={isMemberSigningIn}
                  onClick={onSignInGoogle}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{isAr ? "دخول بحساب Google" : "Sign in with Google"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Main Forum List View
  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="bg-[#0D111A] border border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5">
            <MessageSquare className="w-5 h-5 text-red-500" />
            <span>{isAr ? "مجتمع المناقشات الحقيقية" : "Community Discussions"}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            {isAr
              ? "شارك نظرياتك وآراءك حول حلقات وأفلام المحقق كونان مع الأعضاء الحقيقيين بحسابات Google."
              : "Share theories and discuss Detective Conan episodes and movies with real members."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadTopics()}
            className="p-2.5 rounded-xl bg-[#151c2c] hover:bg-[#1e273b] border border-white/15 text-slate-200 hover:text-white cursor-pointer"
            title={isAr ? "تحديث" : "Refresh"}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>

          {memberUser ? (
            <button
              type="button"
              onClick={() => setShowComposer((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              {showComposer ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showComposer ? (isAr ? "إغلاق" : "Close") : isAr ? "موضوع جديد" : "New Topic"}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isMemberSigningIn}
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{isAr ? "دخول للمشاركة" : "Sign in to Post"}</span>
            </button>
          )}
        </div>
      </div>

      {/* New Topic Composer */}
      {showComposer && memberUser && (
        <form
          onSubmit={handleCreateTopic}
          className="bg-[#0D111A] border border-red-500/30 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <MemberAvatar
              photoURL={memberIdentity.photoURL}
              name={memberIdentity.displayName}
            />
            <div>
              <p className="text-xs font-bold text-white">
                {memberIdentity.displayName}
              </p>
              <p className="text-[11px] text-slate-400">
                {isAr ? "نشر موضوع نقاش جديد يظهر لجميع الأعضاء" : "Publish a new discussion topic for everyone"}
              </p>
            </div>
          </div>

          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={DISCUSSION_MAX_TITLE}
            placeholder={isAr ? "عنوان النقاش (مثال: نظرية حول هوية زعيم المنظمة)" : "Discussion title"}
            className="w-full bg-[#07090E] border border-white/20 focus:border-red-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none"
          />

          <textarea
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            maxLength={DISCUSSION_MAX_BODY}
            rows={4}
            placeholder={isAr ? "اكتب تفاصيل الموضوع أو استنتاجك أو سؤالك..." : "Share your thoughts, theory, or question..."}
            className="w-full bg-[#07090E] border border-white/20 focus:border-red-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as DiscussionCategory)}
                className="bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none"
              >
                {(Object.keys(CATEGORY_META) as DiscussionCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {isAr ? CATEGORY_META[cat].ar : CATEGORY_META[cat].en}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#07090E] border border-white/15 text-xs text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newSpoiler}
                  onChange={(e) => setNewSpoiler(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>{isAr ? "يحتوي حرق أحداث" : "Contains spoilers"}</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isPostingTopic}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{isPostingTopic ? (isAr ? "جاري النشر..." : "Posting...") : isAr ? "نشر المناقشة" : "Publish Topic"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
              categoryFilter === "all"
                ? "bg-red-600 border-red-500 text-white"
                : "bg-[#151c2c] border-white/15 text-slate-100 hover:bg-[#1e273b]"
            }`}
          >
            {isAr ? "الكل" : "All"}
          </button>
          {(Object.keys(CATEGORY_META) as DiscussionCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                categoryFilter === cat
                  ? "bg-red-600 border-red-500 text-white"
                  : "bg-[#151c2c] border-white/15 text-slate-100 hover:bg-[#1e273b]"
              }`}
            >
              {isAr ? CATEGORY_META[cat].ar : CATEGORY_META[cat].en}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:flex-initial">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isAr ? "ابحث في المناقشات أو الأسماء..." : "Search discussions..."}
              className="w-full md:w-52 bg-[#0D111A] border border-white/12 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-red-500/60"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "latest" | "replies")}
            className="bg-[#0D111A] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none"
          >
            <option value="latest">{isAr ? "الأحدث" : "Latest"}</option>
            <option value="replies">{isAr ? "الأكثر ردوداً" : "Most replies"}</option>
          </select>
        </div>
      </div>

      {/* Topics List */}
      {isLoading ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-[#0D111A] border border-white/10 rounded-2xl">
          {isAr ? "جاري تحميل المناقشات..." : "Loading discussions..."}
        </div>
      ) : filteredTopics.length === 0 ? (
        <div className="p-10 text-center space-y-3 bg-[#0D111A] border border-dashed border-white/10 rounded-2xl">
          <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-300">
            {isAr ? "لا توجد مناقشات مطابقة حالياً." : "No discussions yet."}
          </p>
          <p className="text-xs text-slate-500">
            {isAr
              ? "ابدأ أول موضوع نقاش حقيقي وشارك رأيك مع أعضاء المنصة!"
              : "Start the first real discussion with the community!"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTopics.map((topic) => {
            const meta = CATEGORY_META[topic.category];
            const canDelete =
              Boolean(memberUser && memberUser.uid === topic.ownerId) || isStaffAuthorized;
            return (
              <div
                key={topic.topicId}
                className="bg-[#0D111A] border border-white/10 hover:border-red-500/40 rounded-2xl p-4 sm:p-5 transition-colors flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void openTopic(topic)}
                    className="flex-1 min-w-0 text-start cursor-pointer group"
                  >
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.className}`}>
                        {isAr ? meta.ar : meta.en}
                      </span>
                      {topic.spoiler && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{isAr ? "حرق" : "Spoiler"}</span>
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-slate-500">
                        {formatTime(topic.updatedAtMs, language)}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-red-400 transition-colors line-clamp-2">
                      {topic.title}
                    </h3>
                    {!topic.spoiler && (
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                        {topic.body}
                      </p>
                    )}
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      disabled={deletingId === topic.topicId}
                      onClick={() => void handleDeleteTopic(topic)}
                      className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0 disabled:opacity-50"
                      title={isAr ? "حذف الموضوع" : "Delete topic"}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-white/[0.06]">
                  <div className="flex items-center gap-2 min-w-0">
                    <MemberAvatar photoURL={topic.photoURL} name={topic.displayName} />
                    <span className="text-xs font-semibold text-slate-200 truncate">
                      {topic.displayName}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void openTopic(topic)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151c2c] hover:bg-red-600/25 border border-white/15 hover:border-red-500/50 text-xs font-semibold text-slate-100 hover:text-white cursor-pointer shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-red-400" />
                    <span className="font-mono tabular-nums">{topic.replyCount}</span>
                    <span>{isAr ? "رد" : "replies"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
