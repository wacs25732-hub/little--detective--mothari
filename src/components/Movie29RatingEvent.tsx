import { useCallback, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Heart,
  Link2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  buildMovie29EventUrl,
  deleteMovie29Opinion,
  deleteMovie29Reply,
  fetchMovie29Event,
  getMovie29VoterKey,
  getScoreBarClass,
  getScoreToneClass,
  getScoreVerdict,
  getStoredGuestNickname,
  MOVIE29_CATEGORY_META,
  MOVIE29_CHARACTER_POLL_OPTIONS,
  MOVIE29_COMPARISON_OPTIONS,
  MOVIE29_POSTER_URL,
  Movie29Comparison,
  Movie29EventPayload,
  Movie29FavChar,
  Movie29Opinion,
  Movie29OpinionCategory,
  Movie29Recommend,
  postMovie29Opinion,
  postMovie29Reply,
  setStoredGuestNickname,
  submitMovie29Poll,
  submitMovie29Rating,
  toggleMovie29OpinionLike,
} from "../lib/movie29Event";
import { copyTextToClipboard } from "../utils";
import { useMemberIdentity } from "../lib/useMemberIdentity";
import { trackSiteEvent } from "../lib/activityTracker";

interface Movie29RatingEventProps {
  language: "ar" | "en";
  phoneMode?: boolean;
  memberUser: User | null;
  isMemberSigningIn?: boolean;
  isStaffAuthorized?: boolean;
  staffToken?: string | null;
  onSignInGoogle?: () => void;
  onBack?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDateTime(ms: number, language: "ar" | "en"): string {
  try {
    return new Intl.DateTimeFormat(language === "ar" ? "ar" : "en", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

function AuthorAvatar({ photoURL, name }: { photoURL: string; name: string }) {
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
      className="w-9 h-9 rounded-full bg-sky-950/80 border border-sky-400/30 text-sky-200 text-xs font-bold flex items-center justify-center shrink-0"
    >
      {getInitials(name)}
    </div>
  );
}

const SCORE_SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function Movie29RatingEvent({
  language,
  phoneMode = false,
  memberUser,
  isStaffAuthorized = false,
  staffToken = null,
  onSignInGoogle,
  onBack,
}: Movie29RatingEventProps) {
  const isAr = language === "ar";
  const memberIdentity = useMemberIdentity(memberUser, isAr ? "عضو" : "Member");
  const voterKey = useMemo(() => getMovie29VoterKey(memberUser?.uid), [memberUser?.uid]);
  const eventUrl = useMemo(() => buildMovie29EventUrl(), []);

  const [data, setData] = useState<Movie29EventPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [posterFailed, setPosterFailed] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedCardText, setCopiedCardText] = useState(false);

  // Rating Form State
  const [selectedScore, setSelectedScore] = useState<number>(8);
  const [showSubRatings, setShowSubRatings] = useState(false);
  const [storyScore, setStoryScore] = useState<number | null>(null);
  const [actionScore, setActionScore] = useState<number | null>(null);
  const [charactersScore, setCharactersScore] = useState<number | null>(null);
  const [musicScore, setMusicScore] = useState<number | null>(null);
  const [recommend, setRecommend] = useState<Movie29Recommend>("");
  const [guestName, setGuestName] = useState<string>(() => getStoredGuestNickname());
  const [isSavingRating, setIsSavingRating] = useState(false);
  const [isSavingPoll, setIsSavingPoll] = useState(false);

  // Opinion Composer State
  const [opTitle, setOpTitle] = useState("");
  const [opBody, setOpBody] = useState("");
  const [opCategory, setOpCategory] = useState<Movie29OpinionCategory>("general");
  const [opSpoiler, setOpSpoiler] = useState(false);
  const [opAttachScore, setOpAttachScore] = useState<boolean>(true);
  const [isPostingOpinion, setIsPostingOpinion] = useState(false);

  // Filter / Sort State
  const [catFilter, setCatFilter] = useState<"all" | Movie29OpinionCategory>("all");
  const [scoreFilter, setScoreFilter] = useState<string>("all"); // "all" | "high" | "mid" | "low" | "nospoiler" | "exact:0..10"
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"latest" | "highest" | "lowest" | "likes" | "replies">("latest");

  // Opinion Interactions
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [postingReplyId, setPostingReplyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const effectiveAuthorName = memberUser
    ? memberIdentity.displayName || memberUser.email?.split("@")[0] || (isAr ? "عضو" : "Member")
    : guestName.trim() || (isAr ? "زائر" : "Guest");
  const effectiveAuthorPhoto = memberUser ? memberIdentity.photoURL || "" : "";

  const loadEvent = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const payload = await fetchMovie29Event(voterKey);
      setData(payload);
      setLikedIds(new Set(payload.likedOpinionIds || []));
      if (payload.myRating) {
        setSelectedScore(payload.myRating.score);
        setStoryScore(payload.myRating.storyScore);
        setActionScore(payload.myRating.actionScore);
        setCharactersScore(payload.myRating.charactersScore);
        setMusicScore(payload.myRating.musicScore);
        setRecommend(payload.myRating.recommend || "");
        if (
          payload.myRating.storyScore !== null ||
          payload.myRating.actionScore !== null ||
          payload.myRating.charactersScore !== null ||
          payload.myRating.musicScore !== null
        ) {
          setShowSubRatings(true);
        }
      }
    } catch {
      setLoadError(
        isAr
          ? "تعذّر تحميل فعالية تقييم الفيلم 29 حالياً."
          : "Could not load the Movie 29 rating event."
      );
    } finally {
      setIsLoading(false);
    }
  }, [voterKey, isAr]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const handleCopyEventLink = async () => {
    const ok = await copyTextToClipboard(eventUrl);
    if (ok) {
      setCopiedLink(true);
      toast.success(isAr ? "تم نسخ رابط فعالية الفيلم 29!" : "Event link copied!");
      trackSiteEvent("share", {
        targetId: "movie29-event",
        targetLabel: "فعالية تقييم الفيلم 29",
        user: memberUser,
      });
      setTimeout(() => setCopiedLink(false), 2200);
    } else {
      toast.error(isAr ? "تعذّر نسخ الرابط، انسخه يدوياً من الحقل." : "Could not copy link.");
    }
  };

  const shareSummaryText = useMemo(() => {
    const avg = data?.summary.averageScore ?? 0;
    const total = data?.summary.totalRatings ?? 0;
    const my = data?.myRating;
    if (isAr) {
      const lines = [
        "فعالية تقييم الفيلم 29 من المحقق كونان (0 إلى 10)",
        my
          ? `تقييمي: ${my.score}/10 (${getScoreVerdict(my.score, "ar")})`
          : `أشارككم رأيي وتقييمي للفيلم 29!`,
      ];
      if (my) {
        const subs: string[] = [];
        if (my.storyScore !== null) subs.push(`القصة ${my.storyScore}/10`);
        if (my.actionScore !== null) subs.push(`الأكشن ${my.actionScore}/10`);
        if (my.charactersScore !== null) subs.push(`الشخصيات ${my.charactersScore}/10`);
        if (my.musicScore !== null) subs.push(`الموسيقى ${my.musicScore}/10`);
        if (subs.length > 0) lines.push(subs.join(" · "));
      }
      if (total > 0) lines.push(`متوسط المجتمع الحالي: ${avg.toFixed(1)}/10 (${total} مشارك)`);
      lines.push(`شارك بتقييمك ومناقشتك الآن:\n${eventUrl}`);
      return lines.join("\n");
    }
    const lines = [
      "Detective Conan Movie 29 Rating Event (0 to 10)",
      my
        ? `My Rating: ${my.score}/10 (${getScoreVerdict(my.score, "en")})`
        : "Join the discussion and rate Movie 29!",
    ];
    if (total > 0) lines.push(`Community Average: ${avg.toFixed(1)}/10 (${total} votes)`);
    lines.push(`Vote & discuss here:\n${eventUrl}`);
    return lines.join("\n");
  }, [data, eventUrl, isAr]);

  const handleCopyCardSummary = async () => {
    const ok = await copyTextToClipboard(shareSummaryText);
    if (ok) {
      setCopiedCardText(true);
      toast.success(isAr ? "تم نسخ بطاقة التقييم والرابط!" : "Rating card copied!");
      setTimeout(() => setCopiedCardText(false), 2200);
    }
  };

  const handleSaveRating = async () => {
    if (!memberUser && guestName.trim()) {
      setStoredGuestNickname(guestName.trim());
    }
    setIsSavingRating(true);
    try {
      const res = await submitMovie29Rating({
        voterKey,
        authorName: effectiveAuthorName,
        authorPhoto: effectiveAuthorPhoto,
        isGoogle: Boolean(memberUser),
        score: selectedScore,
        storyScore,
        actionScore,
        charactersScore,
        musicScore,
        recommend,
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              myRating: res.myRating,
              opinions: prev.opinions.map((op) =>
                op.isOwner
                  ? {
                      ...op,
                      score: res.myRating.score,
                      authorName: effectiveAuthorName,
                      authorPhoto: effectiveAuthorPhoto,
                    }
                  : op
              ),
            }
          : prev
      );
      trackSiteEvent("rate", {
        targetId: "movie29-event",
        targetLabel: "تقييم الفيلم 29",
        detail: `${selectedScore}/10`,
        user: memberUser,
      });
      toast.success(
        isAr
          ? `تم حفظ تقييمك (${selectedScore}/10) بنجاح!`
          : `Your rating (${selectedScore}/10) has been saved!`
      );
    } catch {
      toast.error(isAr ? "تعذّر حفظ التقييم، حاول مجدداً." : "Could not save rating.");
    } finally {
      setIsSavingRating(false);
    }
  };

  const handlePollVote = async (update: {
    favoriteCharacter?: Movie29FavChar;
    comparisonVote?: Movie29Comparison;
  }) => {
    setIsSavingPoll(true);
    try {
      const res = await submitMovie29Poll({ voterKey, ...update });
      setData((prev) =>
        prev ? { ...prev, summary: res.summary, myPoll: res.myPoll } : prev
      );
      toast.success(isAr ? "تم تسجيل صوتك في الاستطلاع!" : "Poll vote recorded!");
    } catch {
      toast.error(isAr ? "تعذّر تسجيل التصويت." : "Could not record vote.");
    } finally {
      setIsSavingPoll(false);
    }
  };

  const handlePostOpinion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (opBody.trim().length < 3) {
      toast.error(isAr ? "اكتب رأيك أو مراجعتك أولاً." : "Please write your opinion first.");
      return;
    }
    if (!memberUser && guestName.trim()) {
      setStoredGuestNickname(guestName.trim());
    }
    setIsPostingOpinion(true);
    try {
      const attachedScore = opAttachScore
        ? data?.myRating?.score ?? selectedScore
        : null;
      const res = await postMovie29Opinion({
        voterKey,
        authorName: effectiveAuthorName,
        authorPhoto: effectiveAuthorPhoto,
        isGoogle: Boolean(memberUser),
        score: attachedScore,
        title: opTitle,
        body: opBody,
        category: opCategory,
        spoiler: opSpoiler,
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              opinions: [res.opinion, ...prev.opinions],
            }
          : prev
      );
      setOpTitle("");
      setOpBody("");
      setOpSpoiler(false);
      trackSiteEvent("comment_post", {
        targetId: "movie29-event",
        targetLabel: "رأي حول الفيلم 29",
        detail: opBody.slice(0, 120),
        user: memberUser,
      });
      toast.success(isAr ? "تم نشر رأيك في المناقشة!" : "Your opinion is live!");
    } catch {
      toast.error(isAr ? "تعذّر نشر الرأي حالياً." : "Could not publish opinion.");
    } finally {
      setIsPostingOpinion(false);
    }
  };

  const handleToggleLike = async (opinionId: string) => {
    try {
      const res = await toggleMovie29OpinionLike(opinionId, voterKey);
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (res.liked) next.add(opinionId);
        else next.delete(opinionId);
        return next;
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              opinions: prev.opinions.map((op) =>
                op.id === opinionId ? { ...op, likesCount: res.likesCount } : op
              ),
            }
          : prev
      );
    } catch {
      toast.error(isAr ? "تعذّر تسجيل الإعجاب." : "Could not update like.");
    }
  };

  const handlePostReply = async (opinionId: string) => {
    const body = (replyDrafts[opinionId] || "").trim();
    if (body.length < 2) return;
    if (!memberUser && guestName.trim()) {
      setStoredGuestNickname(guestName.trim());
    }
    setPostingReplyId(opinionId);
    try {
      const res = await postMovie29Reply(opinionId, {
        voterKey,
        authorName: effectiveAuthorName,
        authorPhoto: effectiveAuthorPhoto,
        isGoogle: Boolean(memberUser),
        body,
      });
      setReplyDrafts((prev) => ({ ...prev, [opinionId]: "" }));
      setOpenReplies((prev) => ({ ...prev, [opinionId]: true }));
      setData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              opinions: prev.opinions.map((op) =>
                op.id === opinionId
                  ? {
                      ...op,
                      repliesCount: op.repliesCount + 1,
                      replies: [...op.replies, res.reply],
                    }
                  : op
              ),
            }
          : prev
      );
      toast.success(isAr ? "تمت إضافة ردك." : "Reply posted.");
    } catch {
      toast.error(isAr ? "تعذّر إرسال الرد." : "Could not send reply.");
    } finally {
      setPostingReplyId(null);
    }
  };

  const handleDeleteOpinion = async (op: Movie29Opinion) => {
    setDeletingId(op.id);
    try {
      const res = await deleteMovie29Opinion(op.id, voterKey, staffToken);
      setData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              opinions: prev.opinions.filter((x) => x.id !== op.id),
            }
          : prev
      );
      toast.success(isAr ? "تم حذف الرأي." : "Opinion deleted.");
    } catch {
      toast.error(isAr ? "تعذّر حذف الرأي." : "Could not delete opinion.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteReply = async (replyId: string, opinionId: string) => {
    setDeletingId(replyId);
    try {
      const res = await deleteMovie29Reply(replyId, voterKey, staffToken);
      setData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              opinions: prev.opinions.map((op) =>
                op.id === opinionId
                  ? {
                      ...op,
                      repliesCount: Math.max(0, op.repliesCount - 1),
                      replies: op.replies.filter((r) => r.id !== replyId),
                    }
                  : op
              ),
            }
          : prev
      );
      toast.success(isAr ? "تم حذف الرد." : "Reply deleted.");
    } catch {
      toast.error(isAr ? "تعذّر حذف الرد." : "Could not delete reply.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredOpinions = useMemo(() => {
    const list = data?.opinions || [];
    const q = searchQuery.trim().toLowerCase();
    const matched = list.filter((op) => {
      if (catFilter !== "all" && op.category !== catFilter) return false;
      if (scoreFilter === "nospoiler" && op.spoiler) return false;
      else if (scoreFilter === "high" && (op.score === null || op.score < 8)) return false;
      else if (scoreFilter === "mid" && (op.score === null || op.score < 5 || op.score > 7)) return false;
      else if (scoreFilter === "low" && (op.score === null || op.score > 4)) return false;
      else if (scoreFilter.startsWith("exact:")) {
        const target = Number(scoreFilter.slice("exact:".length));
        if (op.score !== target) return false;
      }
      if (!q) return true;
      return (
        op.body.toLowerCase().includes(q) ||
        op.title.toLowerCase().includes(q) ||
        op.authorName.toLowerCase().includes(q)
      );
    });
    return [...matched].sort((a, b) => {
      if (sortBy === "highest") return (b.score ?? -1) - (a.score ?? -1) || b.createdAt - a.createdAt;
      if (sortBy === "lowest") return (a.score ?? 11) - (b.score ?? 11) || b.createdAt - a.createdAt;
      if (sortBy === "likes") return b.likesCount - a.likesCount || b.createdAt - a.createdAt;
      if (sortBy === "replies") return b.repliesCount - a.repliesCount || b.createdAt - a.createdAt;
      return b.createdAt - a.createdAt;
    });
  }, [data?.opinions, catFilter, scoreFilter, searchQuery, sortBy]);

  const summary = data?.summary;
  const maxDistCount = useMemo(
    () => Math.max(1, ...(summary?.distribution || [0])),
    [summary?.distribution]
  );

  const totalCharVotes = useMemo(
    () =>
      Object.values(summary?.favoriteCharCounts || {}).reduce(
        (acc, v) => acc + (Number(v) || 0),
        0
      ),
    [summary?.favoriteCharCounts]
  );

  const totalCompVotes = useMemo(
    () =>
      Object.values(summary?.comparisonCounts || {}).reduce(
        (acc, v) => acc + (Number(v) || 0),
        0
      ),
    [summary?.comparisonCounts]
  );

  const totalRecVotes =
    (summary?.recommendCounts.yes || 0) +
    (summary?.recommendCounts.maybe || 0) +
    (summary?.recommendCounts.no || 0);

  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(eventUrl)}&text=${encodeURIComponent(
    isAr ? "شارك برأيك وتقييمك للفيلم 29 من المحقق كونان (0 إلى 10)" : "Rate Detective Conan Movie 29 (0-10)"
  )}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`${isAr ? "فعالية تقييم الفيلم 29 من 0 إلى 10" : "Movie 29 Rating Event"}\n${eventUrl}`)}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    isAr ? "شارك برأيك وتقييمك للفيلم 29 من المحقق كونان" : "Rate Detective Conan Movie 29"
  )}&url=${encodeURIComponent(eventUrl)}`;

  return (
    <div className="space-y-8">
      {/* Back + Refresh Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0D111A] hover:bg-[#161e2e] border border-white/15 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <ArrowRight className={`w-4 h-4 ${isAr ? "" : "rotate-180"}`} />
              <span>{isAr ? "العودة للمنصة" : "Back to Home"}</span>
            </button>
          )}
          <span className="text-xs text-slate-400">
            {isAr ? "الفعاليات الخاصة" : "Special Events"}
            <span className="mx-1.5" aria-hidden="true">/</span>
            <span className="text-slate-200 font-semibold">
              {isAr ? "تقييم الفيلم 29" : "Movie 29 Rating"}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadEvent()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0D111A] hover:bg-[#161e2e] border border-white/15 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>{isAr ? "تحديث النتائج" : "Refresh"}</span>
        </button>
      </div>

      {/* Hero Split Card with Poster & Direct Event Share Link */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-400/25 bg-[#0A0F1A]">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-sky-900/25 via-[#0A0F1A]/92 to-red-950/30 pointer-events-none"
        />
        <div
          className={`relative z-10 grid items-stretch ${
            phoneMode ? "grid-cols-1 gap-5 p-4" : "grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 p-5 sm:p-8"
          }`}
        >
          {/* Poster Column */}
          <div className={phoneMode ? "" : "lg:col-span-4"}>
            <div className="relative w-full h-full min-h-[280px] sm:min-h-[340px] max-h-[460px] rounded-2xl overflow-hidden border border-white/15 bg-[#07090E] shadow-2xl">
              {!posterFailed ? (
                <img
                  src={MOVIE29_POSTER_URL}
                  alt={isAr ? "بوستر الفيلم 29 من المحقق كونان" : "Detective Conan Movie 29 Poster"}
                  referrerPolicy="no-referrer"
                  onError={() => setPosterFailed(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-sky-950 to-[#07090E] p-6 text-center">
                  <Star className="w-12 h-12 text-amber-400 mb-3" />
                  <p className="text-lg font-bold text-white">
                    {isAr ? "الفيلم 29" : "Movie 29"}
                  </p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
              />
              <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-xs text-white/95">
                <span className="font-semibold">
                  {isAr ? "مقياس التقييم: 0 إلى 10" : "Scale: 0 to 10"}
                </span>
                {summary && summary.totalRatings > 0 && (
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-300 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {summary.averageScore.toFixed(1)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Info & Share Link Column */}
          <div className={`${phoneMode ? "" : "lg:col-span-8"} flex flex-col justify-between gap-6`}>
            <div className="space-y-3">
              <p className="text-xs sm:text-sm font-semibold text-sky-300">
                {isAr
                  ? "فعالية مجتمع المتحري الصغير · مفتوحة للجميع"
                  : "Community Rating Event · Open to Everyone"}
              </p>
              <h1 className="text-2xl sm:text-4xl font-bold text-white leading-tight text-balance">
                {isAr
                  ? "فعالية تقييم فيلم كونان 29 ومناقشة الآراء"
                  : "Detective Conan Movie 29 Rating & Discussion"}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                {isAr
                  ? "قيّم الفيلم من 0 إلى 10، أضف تقييمك التفصيلي للقصة والأكشن والشخصيات والموسيقى، صوّت في استطلاعات المجتمع، وناقش آراء المشاهدين بتحذيرات حرق الأحداث."
                  : "Rate Movie 29 from 0 to 10, score story, action, characters, and music separately, vote in live polls, and discuss spoiler-tagged reviews."}
              </p>
            </div>

            {/* Live KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10">
              <div className="bg-[#07090E] border border-white/10 rounded-xl p-3.5">
                <p className="text-xs text-slate-400">
                  {isAr ? "المتوسط العام" : "Average"}
                </p>
                <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                  <span className="text-2xl sm:text-3xl font-bold text-amber-300">
                    {summary && summary.totalRatings > 0
                      ? summary.averageScore.toFixed(1)
                      : "—"}
                  </span>
                  <span className="text-xs text-slate-400">/10</span>
                </div>
              </div>

              <div className="bg-[#07090E] border border-white/10 rounded-xl p-3.5">
                <p className="text-xs text-slate-400">
                  {isAr ? "عدد المصوّتين" : "Total Votes"}
                </p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums">
                  {summary?.totalRatings ?? 0}
                </p>
              </div>

              <div className="bg-[#07090E] border border-white/10 rounded-xl p-3.5">
                <p className="text-xs text-slate-400">
                  {isAr ? "نسبة الإعجاب (≥7)" : "Positive (≥7)"}
                </p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-emerald-300 font-mono tabular-nums">
                  {summary && summary.totalRatings > 0 ? `${summary.positiveRatePct}%` : "—"}
                </p>
              </div>

              <div className="bg-[#07090E] border border-white/10 rounded-xl p-3.5">
                <p className="text-xs text-slate-400">
                  {isAr ? "الآراء والردود" : "Opinions"}
                </p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-sky-300 font-mono tabular-nums">
                  {(summary?.totalOpinions ?? 0) + (summary?.totalReplies ?? 0)}
                </p>
              </div>
            </div>

            {/* Direct Shareable Event Link Box */}
            <div className="bg-[#07090E] border border-sky-400/25 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-sky-200">
                  <Link2 className="w-4 h-4 text-sky-400" />
                  <span>{isAr ? "رابط الفعالية المباشر للمشاركة" : "Direct Event Share Link"}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowShareModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs font-semibold text-amber-200 cursor-pointer transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{isAr ? "مشاركة بطاقة تقييمي" : "Share Rating Card"}</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={eventUrl}
                  dir="ltr"
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label={isAr ? "رابط الفعالية" : "Event URL"}
                  className="flex-1 bg-[#0D111A] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-200 outline-none select-all"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyEventLink()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ الرابط" : "Copy Link"}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                <a
                  href={telegramShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#0D111A] hover:bg-sky-500/15 border border-white/12 text-slate-200 hover:text-sky-200 transition-colors"
                >
                  {isAr ? "مشاركة على تيليجرام" : "Share on Telegram"}
                </a>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#0D111A] hover:bg-emerald-500/15 border border-white/12 text-slate-200 hover:text-emerald-200 transition-colors"
                >
                  {isAr ? "مشاركة على واتساب" : "Share on WhatsApp"}
                </a>
                <a
                  href={xShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#0D111A] hover:bg-white/10 border border-white/12 text-slate-200 hover:text-white transition-colors"
                >
                  {isAr ? "مشاركة على X" : "Share on X"}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-100 text-sm flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadEvent()}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
          >
            {isAr ? "إعادة المحاولة" : "Retry"}
          </button>
        </div>
      )}

      {/* Rating Studio (0 to 10) */}
      <section className="rounded-2xl border border-white/12 bg-[#0D111A] p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5">
              <Star className="w-5 h-5 text-amber-400 fill-current" />
              <span>
                {data?.myRating
                  ? isAr
                    ? `عدّل تقييمك للفيلم 29 (الحالي: ${data.myRating.score}/10)`
                    : `Update your Movie 29 rating (Current: ${data.myRating.score}/10)`
                  : isAr
                  ? "قيّم الفيلم 29 من 0 إلى 10"
                  : "Rate Movie 29 from 0 to 10"}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              {isAr
                ? "اختر الرقم المناسب أو اسحب الشريط، ويمكنك إضافة تقييم فرعي لكل جانب."
                : "Click a score from 0 to 10 or drag the slider. Optional sub-ratings available."}
            </p>
          </div>

          <div className="flex items-center gap-2.5 bg-[#07090E] border border-white/12 rounded-2xl px-4 py-2.5">
            <span className={`text-3xl font-bold font-mono tabular-nums ${getScoreToneClass(selectedScore)}`}>
              {selectedScore}
            </span>
            <div className="leading-tight">
              <p className="text-xs font-bold text-white">{getScoreVerdict(selectedScore, language)}</p>
              <p className="text-[11px] text-slate-400 font-mono">/ 10</p>
            </div>
          </div>
        </div>

        {/* 0..10 Interactive Button Strip */}
        <div className="grid grid-cols-6 sm:grid-cols-11 gap-2">
          {SCORE_SCALE.map((val) => {
            const active = selectedScore === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setSelectedScore(val)}
                className={`min-h-[44px] rounded-xl font-mono text-sm sm:text-base font-bold border transition-colors cursor-pointer tabular-nums ${
                  active
                    ? val >= 9
                      ? "bg-emerald-600 border-emerald-400 text-white"
                      : val >= 7
                      ? "bg-sky-600 border-sky-400 text-white"
                      : val >= 5
                      ? "bg-amber-500 border-amber-300 text-black"
                      : "bg-red-600 border-red-400 text-white"
                    : "bg-[#07090E] border-white/12 text-slate-300 hover:border-white/35 hover:text-white"
                }`}
              >
                {val}
              </button>
            );
          })}
        </div>

        {/* Smooth Slider */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={selectedScore}
            onChange={(e) => setSelectedScore(Number(e.target.value))}
            aria-label={isAr ? "تقييم الفيلم من 0 إلى 10" : "Movie rating slider 0 to 10"}
            className="w-full accent-sky-500 cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{isAr ? "0 · مخيب تماماً" : "0 · Disappointing"}</span>
            <span>{isAr ? "5 · متوسط" : "5 · Average"}</span>
            <span>{isAr ? "10 · تحفة خالدة" : "10 · Masterpiece"}</span>
          </div>
        </div>

        {/* Toggle Optional Sub-Ratings */}
        <div className="space-y-4 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => setShowSubRatings((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>
              {showSubRatings
                ? isAr
                  ? "إخفاء التقييم التفصيلي للعناصر"
                  : "Hide detailed category ratings"
                : isAr
                ? "إضافة تقييم تفصيلي (القصة، الأكشن، الشخصيات، الموسيقى)"
                : "Add detailed ratings (Story, Action, Characters, Music)"}
            </span>
          </button>

          {showSubRatings && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(
                [
                  {
                    key: "story",
                    label: isAr ? "القصة والغموض" : "Story & Mystery",
                    value: storyScore,
                    setter: setStoryScore,
                  },
                  {
                    key: "action",
                    label: isAr ? "الأكشن والإخراج" : "Action & Direction",
                    value: actionScore,
                    setter: setActionScore,
                  },
                  {
                    key: "chars",
                    label: isAr ? "الشخصيات والحوار" : "Characters & Dialogue",
                    value: charactersScore,
                    setter: setCharactersScore,
                  },
                  {
                    key: "music",
                    label: isAr ? "الموسيقى والأجواء" : "Music & Atmosphere",
                    value: musicScore,
                    setter: setMusicScore,
                  },
                ] as const
              ).map((cat) => (
                <div
                  key={cat.key}
                  className="bg-[#07090E] border border-white/10 rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">{cat.label}</span>
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      {cat.value !== null ? `${cat.value}/10` : "—"}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={cat.value ?? selectedScore}
                    onChange={(e) => cat.setter(Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  {cat.value !== null && (
                    <button
                      type="button"
                      onClick={() => cat.setter(null)}
                      className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {isAr ? "إلغاء هذا العنصر" : "Clear"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recommend + Name + Submit Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-3 border-t border-white/10">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-300">
              {isAr ? "هل تنصح بمشاهدة الفيلم 29؟" : "Do you recommend Movie 29?"}
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: "yes", label: isAr ? "نعم بالتأكيد" : "Definitely Yes", icon: ThumbsUp },
                  { key: "maybe", label: isAr ? "مع بعض التحفظات" : "With Reservations", icon: Users },
                  { key: "no", label: isAr ? "لا أنصح به" : "No", icon: ThumbsDown },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = recommend === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRecommend(active ? "" : opt.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? opt.key === "yes"
                          ? "bg-emerald-600/25 border-emerald-400/60 text-emerald-100"
                          : opt.key === "no"
                          ? "bg-red-600/25 border-red-400/60 text-red-100"
                          : "bg-amber-500/25 border-amber-400/60 text-amber-100"
                        : "bg-[#07090E] border-white/12 text-slate-300 hover:border-white/30"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            {!memberUser && (
              <label className="space-y-1 text-xs">
                <span className="text-slate-400 block">
                  {isAr ? "اسمك (اختياري للزوار)" : "Display name (optional)"}
                </span>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  maxLength={60}
                  placeholder={isAr ? "مثال: متحري الغموض" : "Your nickname"}
                  className="w-full sm:w-48 bg-[#07090E] border border-white/15 focus:border-sky-400 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              </label>
            )}
            <button
              type="button"
              disabled={isSavingRating}
              onClick={() => void handleSaveRating()}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>
                {isSavingRating
                  ? isAr
                    ? "جاري الحفظ..."
                    : "Saving..."
                  : data?.myRating
                  ? isAr
                    ? "تحديث التقييم"
                    : "Update Rating"
                  : isAr
                  ? "اعتماد التقييم"
                  : "Submit Rating"}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Live Distribution + Sub-Averages & Community Polls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 0-10 Score Distribution + Sub-Category Averages */}
        <section className="lg:col-span-7 rounded-2xl border border-white/12 bg-[#0D111A] p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-sky-400" />
                <span>{isAr ? "توزيع التقييمات من 0 إلى 10" : "Score Distribution (0–10)"}</span>
              </h2>
              {scoreFilter.startsWith("exact:") && (
                <button
                  type="button"
                  onClick={() => setScoreFilter("all")}
                  className="text-xs text-sky-300 hover:text-white cursor-pointer"
                >
                  {isAr ? "عرض كل التقييمات" : "Clear filter"}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {[...SCORE_SCALE].reverse().map((scoreVal) => {
                const count = summary?.distribution[scoreVal] ?? 0;
                const pct =
                  summary && summary.totalRatings > 0
                    ? Math.round((count / summary.totalRatings) * 100)
                    : 0;
                const widthPct = Math.round((count / maxDistCount) * 100);
                const isSelected = scoreFilter === `exact:${scoreVal}`;
                return (
                  <button
                    key={scoreVal}
                    type="button"
                    onClick={() =>
                      setScoreFilter(isSelected ? "all" : `exact:${scoreVal}`)
                    }
                    className={`w-full grid grid-cols-[2.5rem_1fr_4.5rem] items-center gap-3 px-2 py-1 rounded-lg transition-colors cursor-pointer text-start ${
                      isSelected ? "bg-sky-500/20 ring-1 ring-sky-400/50" : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                      {scoreVal}/10
                    </span>
                    <div className="h-2.5 rounded-full bg-[#07090E] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getScoreBarClass(scoreVal)}`}
                        style={{ width: `${count > 0 ? Math.max(4, widthPct) : 0}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 text-end tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub-Category Averages */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <h3 className="text-xs font-bold text-slate-300">
              {isAr ? "متوسط التقييم التفصيلي" : "Detailed Category Averages"}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: isAr ? "القصة" : "Story",
                  avg: summary?.subAverages.story ?? 0,
                  count: summary?.subAverages.storyCount ?? 0,
                },
                {
                  label: isAr ? "الأكشن" : "Action",
                  avg: summary?.subAverages.action ?? 0,
                  count: summary?.subAverages.actionCount ?? 0,
                },
                {
                  label: isAr ? "الشخصيات" : "Characters",
                  avg: summary?.subAverages.characters ?? 0,
                  count: summary?.subAverages.charactersCount ?? 0,
                },
                {
                  label: isAr ? "الموسيقى" : "Music",
                  avg: summary?.subAverages.music ?? 0,
                  count: summary?.subAverages.musicCount ?? 0,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="bg-[#07090E] border border-white/10 rounded-xl p-3 space-y-1.5"
                >
                  <p className="text-xs text-slate-400">{item.label}</p>
                  <p className="text-lg font-bold font-mono text-white tabular-nums">
                    {item.count > 0 ? item.avg.toFixed(1) : "—"}
                    <span className="text-[11px] text-slate-500 font-normal ms-1">/10</span>
                  </p>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${item.count > 0 ? Math.min(100, item.avg * 10) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {totalRecVotes > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                <span className="text-slate-400">{isAr ? "التوصية بالمشاهدة:" : "Recommend:"}</span>
                <span className="font-mono tabular-nums text-emerald-300">
                  {isAr ? "نعم" : "Yes"} {Math.round(((summary?.recommendCounts.yes || 0) / totalRecVotes) * 100)}%
                </span>
                <span className="font-mono tabular-nums text-amber-300">
                  {isAr ? "بتحفظ" : "Maybe"} {Math.round(((summary?.recommendCounts.maybe || 0) / totalRecVotes) * 100)}%
                </span>
                <span className="font-mono tabular-nums text-red-400">
                  {isAr ? "لا" : "No"} {Math.round(((summary?.recommendCounts.no || 0) / totalRecVotes) * 100)}%
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Live Community Polls */}
        <section className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#0D111A] p-5 sm:p-6 space-y-6">
          {/* Favorite Character Poll */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>{isAr ? "أكثر شخصية تألقت في الفيلم 29؟" : "Best Character in Movie 29?"}</span>
              </h2>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {totalCharVotes} {isAr ? "صوت" : "votes"}
              </span>
            </div>
            <div className="space-y-2">
              {MOVIE29_CHARACTER_POLL_OPTIONS.map((opt) => {
                const count = summary?.favoriteCharCounts[opt.key] ?? 0;
                const pct = totalCharVotes > 0 ? Math.round((count / totalCharVotes) * 100) : 0;
                const selected = data?.myPoll?.favoriteCharacter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isSavingPoll}
                    onClick={() => void handlePollVote({ favoriteCharacter: opt.key })}
                    className={`relative w-full overflow-hidden rounded-xl border p-2.5 text-start cursor-pointer transition-colors ${
                      selected
                        ? "border-sky-400/70 bg-sky-500/15"
                        : "border-white/10 bg-[#07090E] hover:border-white/30"
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-y-0 start-0 transition-all duration-300 ${
                        selected ? "bg-sky-500/25" : "bg-white/[0.06]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">
                        {isAr ? opt.ar : opt.en}
                        {selected ? " ✓" : ""}
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {pct}% ({count})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comparison Poll */}
          <div className="space-y-3 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white">
                {isAr ? "مقارنةً بالفيلمين 27 و28؟" : "Compared to Movies 27 & 28?"}
              </h2>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {totalCompVotes} {isAr ? "صوت" : "votes"}
              </span>
            </div>
            <div className="space-y-2">
              {MOVIE29_COMPARISON_OPTIONS.map((opt) => {
                const count = summary?.comparisonCounts[opt.key] ?? 0;
                const pct = totalCompVotes > 0 ? Math.round((count / totalCompVotes) * 100) : 0;
                const selected = data?.myPoll?.comparisonVote === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isSavingPoll}
                    onClick={() => void handlePollVote({ comparisonVote: opt.key })}
                    className={`relative w-full overflow-hidden rounded-xl border p-2.5 text-start cursor-pointer transition-colors ${
                      selected
                        ? "border-amber-400/70 bg-amber-500/15"
                        : "border-white/10 bg-[#07090E] hover:border-white/30"
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-y-0 start-0 transition-all duration-300 ${
                        selected ? "bg-amber-500/25" : "bg-white/[0.06]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">
                        {isAr ? opt.ar : opt.en}
                        {selected ? " ✓" : ""}
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {pct}% ({count})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Opinion Discussion Board */}
      <section className="space-y-5">
        <div className="rounded-2xl border border-white/12 bg-[#0D111A] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 text-red-400" />
                <span>
                  {isAr
                    ? `مناقشة آراء الناس (${summary?.totalOpinions ?? 0})`
                    : `Community Opinions & Discussion (${summary?.totalOpinions ?? 0})`}
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                {isAr
                  ? "اكتب انطباعك، ناقش النظريات، ورد على آراء الآخرين. فعّل خيار حرق الأحداث عند ذكر النهاية."
                  : "Share your thoughts, debate theories, and reply to others. Use spoiler tags for endings."}
              </p>
            </div>
            {!memberUser && onSignInGoogle && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="px-3.5 py-2 rounded-xl bg-[#07090E] hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
              >
                {isAr ? "دخول بحساب Google لتوثيق رأيك" : "Sign in with Google"}
              </button>
            )}
          </div>

          {/* New Opinion Composer */}
          <form
            onSubmit={handlePostOpinion}
            className="bg-[#07090E] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!memberUser && (
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  maxLength={60}
                  placeholder={isAr ? "اسمك المستعار (اختياري)" : "Nickname (optional)"}
                  className="bg-[#0D111A] border border-white/15 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              )}
              <input
                type="text"
                value={opTitle}
                onChange={(e) => setOpTitle(e.target.value)}
                maxLength={140}
                placeholder={isAr ? "عنوان مختصر لرأيك (اختياري)" : "Short headline (optional)"}
                className={`${memberUser ? "sm:col-span-2" : ""} bg-[#0D111A] border border-white/15 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none`}
              />
              <select
                value={opCategory}
                onChange={(e) => setOpCategory(e.target.value as Movie29OpinionCategory)}
                className="bg-[#0D111A] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
              >
                {(Object.keys(MOVIE29_CATEGORY_META) as Movie29OpinionCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {isAr ? MOVIE29_CATEGORY_META[cat].ar : MOVIE29_CATEGORY_META[cat].en}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              value={opBody}
              onChange={(e) => setOpBody(e.target.value)}
              maxLength={2500}
              rows={3}
              placeholder={
                isAr
                  ? "شارك رأيك حول الفيلم 29: ما أكثر ما أعجبك أو لم يعجبك؟"
                  : "Share your review or opinion about Movie 29..."
              }
              className="w-full bg-[#0D111A] border border-white/15 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none resize-y"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opSpoiler}
                    onChange={(e) => setOpSpoiler(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>{isAr ? "يحتوي على حرق أحداث" : "Contains spoilers"}</span>
                </label>

                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opAttachScore}
                    onChange={(e) => setOpAttachScore(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span className="font-mono">
                    {isAr
                      ? `إرفاق تقييمي (${data?.myRating?.score ?? selectedScore}/10)`
                      : `Attach score (${data?.myRating?.score ?? selectedScore}/10)`}
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isPostingOpinion || opBody.trim().length < 3}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{isPostingOpinion ? (isAr ? "جاري النشر..." : "Posting...") : isAr ? "نشر الرأي" : "Post Opinion"}</span>
              </button>
            </div>
          </form>

          {/* Filters & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              <button
                type="button"
                onClick={() => setCatFilter("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                  catFilter === "all"
                    ? "bg-red-600 border-red-500 text-white"
                    : "bg-[#07090E] border-white/12 text-slate-300 hover:text-white"
                }`}
              >
                {isAr ? "الكل" : "All"}
              </button>
              {(Object.keys(MOVIE29_CATEGORY_META) as Movie29OpinionCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                    catFilter === cat
                      ? "bg-red-600 border-red-500 text-white"
                      : "bg-[#07090E] border-white/12 text-slate-300 hover:text-white"
                  }`}
                >
                  {isAr ? MOVIE29_CATEGORY_META[cat].ar : MOVIE29_CATEGORY_META[cat].en}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isAr ? "بحث في الآراء..." : "Search opinions..."}
                  className="w-full sm:w-44 bg-[#07090E] border border-white/12 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
                />
              </div>

              <select
                value={scoreFilter}
                onChange={(e) => setScoreFilter(e.target.value)}
                className="bg-[#07090E] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none"
              >
                <option value="all">{isAr ? "كل التقييمات" : "All scores"}</option>
                <option value="high">{isAr ? "مرتفع (8–10)" : "High (8–10)"}</option>
                <option value="mid">{isAr ? "متوسط (5–7)" : "Mid (5–7)"}</option>
                <option value="low">{isAr ? "منخفض (0–4)" : "Low (0–4)"}</option>
                <option value="nospoiler">{isAr ? "بدون حرق فقط" : "No spoilers"}</option>
                {scoreFilter.startsWith("exact:") && (
                  <option value={scoreFilter}>
                    {isAr
                      ? `تقييم ${scoreFilter.slice(6)}/10 فقط`
                      : `Score ${scoreFilter.slice(6)}/10`}
                  </option>
                )}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="bg-[#07090E] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none"
              >
                <option value="latest">{isAr ? "الأحدث" : "Newest"}</option>
                <option value="highest">{isAr ? "الأعلى تقييماً" : "Highest rated"}</option>
                <option value="lowest">{isAr ? "الأدنى تقييماً" : "Lowest rated"}</option>
                <option value="likes">{isAr ? "الأكثر تأييداً" : "Most liked"}</option>
                <option value="replies">{isAr ? "الأكثر ردوداً" : "Most discussed"}</option>
              </select>
            </div>
          </div>

          {/* Opinions Feed */}
          {isLoading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {isAr ? "جاري تحميل آراء المشاركين..." : "Loading opinions..."}
            </div>
          ) : filteredOpinions.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2 border border-dashed border-white/12 rounded-2xl">
              <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-200">
                {isAr ? "لا توجد آراء مطابقة حالياً." : "No opinions match yet."}
              </p>
              <p className="text-xs text-slate-400">
                {isAr
                  ? "كن أول من يشارك برأيه ويناقش الفيلم 29 مع الجميع!"
                  : "Be the first to share your thoughts on Movie 29!"}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08] border border-white/10 rounded-2xl overflow-hidden bg-[#07090E]">
              {filteredOpinions.map((op) => {
                const catMeta = MOVIE29_CATEGORY_META[op.category] || MOVIE29_CATEGORY_META.general;
                const liked = likedIds.has(op.id);
                const spoilerHidden = op.spoiler && !revealedSpoilers[op.id];
                const repliesOpen = Boolean(openReplies[op.id]);
                const canDelete = op.isOwner || isStaffAuthorized;
                return (
                  <article key={op.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <AuthorAvatar photoURL={op.authorPhoto} name={op.authorName} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-bold text-white truncate">
                              {op.authorName}
                            </span>
                            {op.isGoogle && (
                              <span className="text-[11px] font-semibold text-emerald-400">
                                {isAr ? "حساب موثق" : "Verified"}
                              </span>
                            )}
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className={`text-xs font-semibold ${catMeta.colorClass}`}>
                              {isAr ? catMeta.ar : catMeta.en}
                            </span>
                            {op.spoiler && (
                              <>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="text-xs font-semibold text-amber-300">
                                  {isAr ? "حرق أحداث" : "Spoiler"}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {formatDateTime(op.createdAt, language)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {op.score !== null && (
                          <div className="text-end font-mono tabular-nums px-2.5 py-1 rounded-xl bg-[#0D111A] border border-white/12">
                            <span className={`text-sm font-bold ${getScoreToneClass(op.score)}`}>
                              {op.score}
                            </span>
                            <span className="text-[11px] text-slate-500">/10</span>
                          </div>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === op.id}
                            onClick={() => void handleDeleteOpinion(op)}
                            aria-label={isAr ? "حذف الرأي" : "Delete opinion"}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {op.title && (
                      <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                        {op.title}
                      </h3>
                    )}

                    {spoilerHidden ? (
                      <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-xs text-amber-200">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            {isAr
                              ? "هذا الرأي يحتوي على حرق أحداث، اضغط لإظهاره."
                              : "This review contains spoilers."}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedSpoilers((prev) => ({ ...prev, [op.id]: true }))
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-semibold text-amber-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isAr ? "إظهار المحتوى" : "Reveal"}</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                        {op.body}
                      </p>
                    )}

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleLike(op.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          liked
                            ? "bg-red-600/20 border-red-400/50 text-red-200"
                            : "bg-[#0D111A] border-white/10 text-slate-300 hover:border-white/30 hover:text-white"
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${liked ? "fill-current text-red-400" : ""}`} />
                        <span>{isAr ? "أتفق" : "Agree"}</span>
                        <span className="font-mono tabular-nums">{op.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenReplies((prev) => ({ ...prev, [op.id]: !prev[op.id] }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D111A] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                        <span>{isAr ? "الردود" : "Replies"}</span>
                        <span className="font-mono tabular-nums">{op.repliesCount}</span>
                        {repliesOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Threaded Replies */}
                    {repliesOpen && (
                      <div className="mt-2 pt-3 border-t border-white/[0.07] space-y-3 ps-2 sm:ps-6">
                        {op.replies.length > 0 && (
                          <ul className="space-y-2.5">
                            {op.replies.map((reply) => {
                              const canDelReply = reply.isOwner || isStaffAuthorized;
                              return (
                                <li
                                  key={reply.id}
                                  className="flex items-start gap-2.5 bg-[#0D111A] border border-white/[0.07] rounded-xl p-3"
                                >
                                  <AuthorAvatar
                                    photoURL={reply.authorPhoto}
                                    name={reply.authorName}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        <span className="font-bold text-white">
                                          {reply.authorName}
                                        </span>
                                        <span className="font-mono text-[10px] text-slate-500">
                                          {formatDateTime(reply.createdAt, language)}
                                        </span>
                                      </div>
                                      {canDelReply && (
                                        <button
                                          type="button"
                                          disabled={deletingId === reply.id}
                                          onClick={() => void handleDeleteReply(reply.id, op.id)}
                                          aria-label={isAr ? "حذف الرد" : "Delete reply"}
                                          className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-200 mt-1 whitespace-pre-line leading-relaxed">
                                      {reply.body}
                                    </p>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={replyDrafts[op.id] || ""}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [op.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void handlePostReply(op.id);
                              }
                            }}
                            maxLength={1200}
                            placeholder={isAr ? "اكتب ردك على هذا الرأي..." : "Write a reply..."}
                            className="flex-1 bg-[#0D111A] border border-white/15 focus:border-sky-400 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
                          />
                          <button
                            type="button"
                            disabled={
                              postingReplyId === op.id ||
                              (replyDrafts[op.id] || "").trim().length < 2
                            }
                            onClick={() => void handlePostReply(op.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{isAr ? "رد" : "Reply"}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Share Rating Card Modal */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowShareModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0D111A] border border-white/15 p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-amber-400" />
                <span>{isAr ? "بطاقة مشاركة التقييم" : "Share Rating Card"}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                aria-label={isAr ? "إغلاق" : "Close"}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-sky-400/30 bg-[#07090E] p-4 flex items-center gap-4">
              <img
                src={MOVIE29_POSTER_URL}
                alt="Movie 29"
                referrerPolicy="no-referrer"
                className="w-20 h-28 rounded-lg object-cover object-top border border-white/15 shrink-0"
              />
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs font-semibold text-sky-300">
                  {isAr ? "فيلم المحقق كونان 29" : "Detective Conan Movie 29"}
                </p>
                <p className="text-2xl font-bold font-mono text-amber-300 tabular-nums">
                  {data?.myRating ? `${data.myRating.score}/10` : `${(summary?.averageScore ?? 0).toFixed(1)}/10`}
                </p>
                <p className="text-xs text-slate-300">
                  {data?.myRating
                    ? getScoreVerdict(data.myRating.score, language)
                    : isAr
                    ? "متوسط تقييم المجتمع"
                    : "Community average"}
                </p>
              </div>
            </div>

            <textarea
              readOnly
              rows={5}
              value={shareSummaryText}
              className="w-full bg-[#07090E] border border-white/12 rounded-xl p-3 text-xs text-slate-200 leading-relaxed outline-none resize-none"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyCardSummary()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold cursor-pointer"
              >
                {copiedCardText ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCardText ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ النص والرابط" : "Copy Card"}</span>
              </button>
              <a
                href={telegramShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
              >
                <Send className="w-4 h-4" />
                <span>{isAr ? "إرسال لتيليجرام" : "Telegram"}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
