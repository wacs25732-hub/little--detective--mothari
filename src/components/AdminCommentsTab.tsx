import { useCallback, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import {
  CheckCircle2,
  Copy,
  LogIn,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  CloudComment,
  deleteComment,
  fetchComments,
} from "../lib/firestoreComments";
import { trackSiteEvent } from "../lib/activityTracker";

interface AdminCommentsTabProps {
  memberUser?: User | null;
  isMemberSigningIn?: boolean;
  isStaffAuthorized: boolean;
  onSignInGoogle?: () => Promise<boolean>;
  showToast: (message: string, type?: "success" | "error") => void;
  onCountChange?: (count: number) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat("ar", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms));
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
        className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0 bg-[#07090E]"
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

export default function AdminCommentsTab({
  memberUser,
  isMemberSigningIn = false,
  isStaffAuthorized,
  onSignInGoogle,
  showToast,
  onCountChange,
}: AdminCommentsTabProps) {
  const [comments, setComments] = useState<CloudComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterScope, setFilterScope] = useState<"all" | "media" | "general">("all");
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
        const list = await fetchComments(50);
        setComments(list);
        onCountChange?.(list.length);
      } catch {
        setErrorMsg("تعذر جلب التعليقات من Firestore حالياً.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onCountChange]
  );

  useEffect(() => {
    void loadComments(false);
  }, [loadComments]);

  const counts = useMemo(() => {
    const general = comments.filter((c) => c.targetId === "general").length;
    return {
      total: comments.length,
      general,
      media: comments.length - general,
    };
  }, [comments]);

  const filteredComments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return comments.filter((c) => {
      if (filterScope === "general" && c.targetId !== "general") return false;
      if (filterScope === "media" && c.targetId === "general") return false;
      if (!q) return true;
      return (
        c.content.toLowerCase().includes(q) ||
        c.displayName.toLowerCase().includes(q) ||
        c.targetLabel.toLowerCase().includes(q)
      );
    });
  }, [comments, filterScope, searchQuery]);

  const handleDelete = async (comment: CloudComment) => {
    if (deletingId) return;
    if (!isStaffAuthorized) {
      showToast(
        "لحذف التعليق نهائياً من Firestore يجب تسجيل الدخول بحساب مشرف/مدير معتمد في Google.",
        "error"
      );
      return;
    }

    setDeletingId(comment.commentId);
    try {
      await deleteComment(comment.commentId);
      setComments((prev) => {
        const next = prev.filter((c) => c.commentId !== comment.commentId);
        onCountChange?.(next.length);
        return next;
      });
      setConfirmDeleteId(null);
      trackSiteEvent("comment_delete", {
        targetId: comment.targetId,
        targetLabel: comment.targetLabel,
        detail: `حذف إشرافي لتعليق ${comment.displayName}`,
        user: memberUser,
      });
      showToast("تم حذف التعليق نهائياً من قاعدة البيانات.");
    } catch {
      showToast(
        "فشل حذف التعليق. تأكد أن حساب Google الحالي مضاف ضمن مشرفي الكتالوج.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-red-400" />
            <span>غرفة إدارة وحذف التعليقات</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            عرض جميع تعليقات المشاهدين في المشغّل والصفحة الرئيسية مع إمكانية الحذف الفوري للمشرفين.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadComments(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>تحديث القائمة</span>
        </button>
      </div>

      {/* Staff Authorization Status */}
      {isStaffAuthorized ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-100">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            حساب المشرف موثّق في Firebase ({memberUser?.email}) — يمكنك حذف أي تعليق نهائياً من قاعدة البيانات.
          </span>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-100 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold text-white">
                يلزم ربط حساب مشرف معتمد في Firebase لحذف التعليقات
              </p>
              <p className="text-[11px] text-amber-200/85">
                {!memberUser
                  ? "سجّل الدخول بحساب Google المعتمد للإدارة أو المشرفين حتى تسمح قواعد Firestore بالحذف."
                  : `الحساب الحالي (${memberUser.email}) غير مضاف ضمن مشرفي الكتالوج. أضف المعرّف (UID) من إعدادات الأمان أو سجّل بحساب الإدارة.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {memberUser && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(memberUser.uid);
                  showToast("تم نسخ معرّف حسابك (UID).");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ UID</span>
              </button>
            )}
            {onSignInGoogle && (
              <button
                type="button"
                disabled={isMemberSigningIn}
                onClick={() => void onSignInGoogle()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isMemberSigningIn ? "جارٍ الدخول..." : "دخول Google"}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بنص التعليق، اسم العضو، أو اسم الحلقة/الفيلم..."
            className="w-full bg-[#07090E] border border-white/12 rounded-lg ps-9 pe-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-red-500/60"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {[
            { id: "all" as const, label: `الكل (${counts.total})` },
            { id: "media" as const, label: `الحلقات والأفلام (${counts.media})` },
            { id: "general" as const, label: `نقاش عام (${counts.general})` },
          ].map((tab) => {
            const active = filterScope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterScope(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer font-mono tabular-nums ${
                  active
                    ? "bg-red-600 text-white"
                    : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Comments List */}
      <div className="bg-[#0D111A] border border-white/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-start gap-3 animate-pulse">
                <div className="w-9 h-9 rounded-full bg-white/10 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-48 rounded bg-white/10" />
                  <div className="h-3 w-full max-w-2xl rounded bg-white/[0.07]" />
                </div>
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-red-300">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadComments(false)}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : filteredComments.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <MessageSquare className="w-7 h-7 text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-300">لا توجد تعليقات مطابقة</p>
            <p className="text-xs text-slate-500">
              عندما يضيف الزوار تعليقات في المشغّل أو الرئيسية ستظهر هنا للإشراف عليها.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.07]">
            {filteredComments.map((comment) => {
              const isConfirming = confirmDeleteId === comment.commentId;
              const isDeleting = deletingId === comment.commentId;

              return (
                <li
                  key={comment.commentId}
                  className="p-4 hover:bg-white/[0.02] transition-colors flex items-start gap-3"
                >
                  <AvatarBadge
                    photoURL={comment.photoURL}
                    displayName={comment.displayName}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs min-w-0">
                        <span className="font-bold text-white truncate max-w-[180px]">
                          {comment.displayName}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-red-400 font-medium truncate max-w-[280px]">
                          {comment.targetLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
                          {formatDateTime(comment.createdAtMs)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isConfirming ? (
                          <button
                            type="button"
                            disabled={!isStaffAuthorized || isDeleting}
                            onClick={() => setConfirmDeleteId(comment.commentId)}
                            title={
                              isStaffAuthorized
                                ? "حذف التعليق نهائياً"
                                : "سجّل الدخول بحساب مشرف معتمد أولاً"
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/30 border border-red-500/30 text-xs font-semibold text-red-300 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDelete(comment)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {isDeleting ? "جارٍ الحذف..." : "تأكيد الحذف"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                      {comment.content}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
