import { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Brain,
  Clock,
  Download,
  FileText,
  Film,
  Flame,
  Heart,
  LogIn,
  MessageSquare,
  Monitor,
  MousePointerClick,
  Newspaper,
  Play,
  RefreshCw,
  Search,
  Share2,
  Smartphone,
  Star,
  Tv,
  Users,
} from "lucide-react";
import {
  CommunityStatsSummary,
  SiteActivityEvent,
  SiteEventType,
  TrackedVisitorAccount,
} from "../types";

interface AdminStatsCenterProps {
  communityStats: CommunityStatsSummary | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  publishedEpisodes: number;
  publishedMovies: number;
  drafts: number;
  charactersCount: number;
  triviaCount: number;
  newsCount: number;
  topCommunityRatedWorks: Array<{
    id: string;
    title: string;
    label: string;
    average: number;
    count: number;
  }>;
  showToast: (msg: string, type?: "success" | "error") => void;
}

const EVENT_META: Record<
  SiteEventType,
  { label: string; color: string; category: string }
> = {
  visit: { label: "زيارة موقع", color: "text-slate-300", category: "visits" },
  login: { label: "دخول بحساب Google", color: "text-emerald-400", category: "auth" },
  tab_view: { label: "تصفح قسم", color: "text-sky-400", category: "browse" },
  play_episode: { label: "تشغيل حلقة", color: "text-red-400", category: "play" },
  play_movie: { label: "تشغيل فيلم", color: "text-rose-400", category: "play" },
  comment_post: { label: "نشر تعليق", color: "text-amber-300", category: "comments" },
  comment_delete: { label: "حذف تعليق", color: "text-red-300", category: "comments" },
  discussion_create: { label: "موضوع نقاش جديد", color: "text-emerald-300", category: "discussions" },
  discussion_reply: { label: "رد في نقاش", color: "text-teal-300", category: "discussions" },
  discussion_delete: { label: "حذف نقاش/رد", color: "text-red-300", category: "discussions" },
  rate: { label: "تقييم عمل", color: "text-amber-400", category: "rate" },
  search: { label: "بحث", color: "text-purple-300", category: "search" },
  favorite_toggle: { label: "مفضلة", color: "text-pink-400", category: "browse" },
  watchlist_toggle: { label: "قائمة مشاهدة", color: "text-amber-200", category: "browse" },
  character_open: { label: "فتح شخصية", color: "text-cyan-300", category: "browse" },
  news_open: { label: "قراءة خبر", color: "text-indigo-300", category: "browse" },
  quiz_open: { label: "اختبار / ألعاب", color: "text-violet-400", category: "tools" },
  agasa_open: { label: "مساعد أغاسا", color: "text-amber-400", category: "tools" },
  download: { label: "تحميل", color: "text-emerald-300", category: "download" },
  share: { label: "مشاركة رابط", color: "text-blue-300", category: "browse" },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDateTime(ms: number): string {
  if (!ms) return "—";
  try {
    return new Intl.DateTimeFormat("ar", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(ms));
  } catch {
    return "—";
  }
}

function formatShortDay(dateKey: string): string {
  try {
    const d = new Date(`${dateKey}T12:00:00Z`);
    return new Intl.DateTimeFormat("ar", { weekday: "short", day: "numeric" }).format(d);
  } catch {
    return dateKey.slice(5);
  }
}

function ActorAvatar({
  photoURL,
  name,
  isGoogle,
}: {
  photoURL: string;
  name: string;
  isGoogle: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0 bg-[#07090E]"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`w-8 h-8 rounded-full border border-white/15 text-[11px] font-bold flex items-center justify-center shrink-0 ${
        isGoogle ? "bg-emerald-950/60 text-emerald-200" : "bg-slate-800 text-slate-300"
      }`}
    >
      {isGoogle ? getInitials(name || "G") : "ز"}
    </div>
  );
}

function getEventIcon(type: SiteEventType) {
  switch (type) {
    case "login":
      return <LogIn className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case "play_episode":
    case "play_movie":
      return <Play className="w-3.5 h-3.5 text-red-400 shrink-0 fill-current" />;
    case "comment_post":
    case "comment_delete":
    case "discussion_create":
    case "discussion_reply":
    case "discussion_delete":
      return <MessageSquare className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
    case "rate":
      return <Star className="w-3.5 h-3.5 text-amber-400 shrink-0 fill-current" />;
    case "search":
      return <Search className="w-3.5 h-3.5 text-purple-300 shrink-0" />;
    case "download":
      return <Download className="w-3.5 h-3.5 text-emerald-300 shrink-0" />;
    case "share":
      return <Share2 className="w-3.5 h-3.5 text-blue-300 shrink-0" />;
    case "favorite_toggle":
      return <Heart className="w-3.5 h-3.5 text-pink-400 shrink-0" />;
    case "quiz_open":
    case "agasa_open":
      return <Brain className="w-3.5 h-3.5 text-violet-400 shrink-0" />;
    default:
      return <MousePointerClick className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
  }
}

export default function AdminStatsCenter({
  communityStats,
  isRefreshing,
  onRefresh,
  publishedEpisodes,
  publishedMovies,
  drafts,
  charactersCount,
  triviaCount,
  newsCount,
  topCommunityRatedWorks,
  showToast,
}: AdminStatsCenterProps) {
  const [accountFilter, setAccountFilter] = useState<"all" | "google" | "guest">("all");
  const [accountQuery, setAccountQuery] = useState("");

  const [eventFilter, setEventFilter] = useState<string>("all");
  const [eventQuery, setEventQuery] = useState("");

  const accounts = communityStats?.recentAccounts || [];
  const realAccounts = useMemo(() => {
    if (communityStats?.realAccounts && communityStats.realAccounts.length > 0) {
      return communityStats.realAccounts;
    }
    return accounts.filter((a) => a.accountType === "google");
  }, [communityStats?.realAccounts, accounts]);
  const events = communityStats?.recentEvents || [];
  const trend = communityStats?.dailyTrend || [];
  const breakdown = communityStats?.eventBreakdown || [];
  const topWatched = communityStats?.topWatched || [];

  const filteredAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    return accounts.filter((a: TrackedVisitorAccount) => {
      if (accountFilter === "google" && a.accountType !== "google") return false;
      if (accountFilter === "guest" && a.accountType !== "guest") return false;
      if (!q) return true;
      return (
        a.accountName.toLowerCase().includes(q) ||
        a.accountEmail.toLowerCase().includes(q) ||
        a.accountUid.toLowerCase().includes(q) ||
        a.visitorId.toLowerCase().includes(q)
      );
    });
  }, [accounts, accountFilter, accountQuery]);

  const filteredEvents = useMemo(() => {
    const q = eventQuery.trim().toLowerCase();
    return events.filter((ev: SiteActivityEvent) => {
      if (eventFilter !== "all") {
        const meta = EVENT_META[ev.eventType];
        if (!meta || meta.category !== eventFilter) return false;
      }
      if (!q) return true;
      return (
        ev.accountName.toLowerCase().includes(q) ||
        ev.accountEmail.toLowerCase().includes(q) ||
        ev.targetLabel.toLowerCase().includes(q) ||
        ev.detail.toLowerCase().includes(q) ||
        ev.visitorId.toLowerCase().includes(q)
      );
    });
  }, [events, eventFilter, eventQuery]);

  const maxTrendEvents = Math.max(1, ...trend.map((t) => t.events));
  const maxBreakdownCount = Math.max(1, ...breakdown.map((b) => b.count));

  const handleExportEventsCsv = () => {
    if (events.length === 0) {
      showToast("لا توجد أحداث لتصديرها حالياً.", "error");
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "الوقت",
      "الحدث",
      "نوع الحساب",
      "الاسم",
      "البريد الإلكتروني",
      "الجهاز",
      "الهدف",
      "التفاصيل",
      "معرّف الزائر",
    ];
    const rows = events.map((ev) =>
      [
        formatDateTime(ev.createdAt),
        EVENT_META[ev.eventType]?.label || ev.eventType,
        ev.accountType === "google" ? "Google" : "ضيف",
        ev.accountName || "",
        ev.accountEmail || "",
        ev.layoutMode === "phone" ? "هاتف" : "حاسوب",
        ev.targetLabel || ev.targetId,
        ev.detail || "",
        ev.visitorId,
      ]
        .map(esc)
        .join(",")
    );
    const csv = "\uFEFF" + [headers.map(esc).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mothari-site-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("تم تنزيل سجل أحداث الموقع بصيغة CSV.");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#0D111A] border border-white/10 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-red-500" />
            <span>مركز إحصائيات الحسابات وكل أحداث الموقع</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            متابعة شاملة لجميع الحسابات والزوار، المشاهدات، التعليقات، البحث، التقييمات، وسجل النشاط الكامل داخل غرفة المشرفين فقط.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleExportEventsCsv}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>تصدير CSV</span>
          </button>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={onRefresh}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>تحديث الإحصائيات</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 sm:p-5">
          <span className="text-xs text-slate-400 block">إجمالي الزوار والحسابات</span>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-white mt-1.5 tabular-nums">
            {communityStats?.totalVisitors ?? "—"}
          </p>
          <span className="text-[11px] font-mono text-slate-500 mt-1 block tabular-nums">
            إجمالي الزيارات: {communityStats?.totalSessions ?? "—"}
          </span>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 sm:p-5">
          <span className="text-xs text-slate-400 block">النشطون خلال 24 ساعة</span>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 mt-1.5 tabular-nums">
            {communityStats?.activeToday ?? "—"}
          </p>
          <span className="text-[11px] font-mono text-slate-500 mt-1 block tabular-nums">
            أحداث اليوم: {communityStats?.eventsToday ?? 0}
          </span>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 sm:p-5">
          <span className="text-xs text-slate-400 block">إجمالي الأحداث المسجّلة</span>
          <p className="text-2xl sm:text-3xl font-bold font-mono text-sky-400 mt-1.5 tabular-nums">
            {communityStats?.totalEvents ?? 0}
          </p>
          <span className="text-[11px] font-mono text-slate-500 mt-1 block tabular-nums">
            تشغيل: {communityStats?.totalPlays ?? 0} · بحث: {communityStats?.totalSearches ?? 0}
          </span>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-4 sm:p-5">
          <span className="text-xs text-slate-400 block">المتوسط العام للتقييم</span>
          <div className="flex items-center gap-2 mt-1.5">
            <Star className="w-5 h-5 text-amber-400 fill-current shrink-0" />
            <p className="text-2xl sm:text-3xl font-bold font-mono text-amber-300 tabular-nums">
              {communityStats && communityStats.totalRatings > 0
                ? communityStats.globalAverage.toFixed(1)
                : "—"}
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500 mt-1 block tabular-nums">
            تقييمات: {communityStats?.totalRatings ?? 0} · تعليقات: {communityStats?.totalCommentsPosted ?? 0}
          </span>
        </div>
      </div>

      {/* Accounts & Device Breakdown Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>حسابات Google</span>
            <Users className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <p className="text-xl font-bold font-mono text-white mt-1 tabular-nums">
            {communityStats?.googleVisitors ?? 0}
          </p>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>الزوار كضيف</span>
            <Users className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p className="text-xl font-bold font-mono text-white mt-1 tabular-nums">
            {communityStats?.guestVisitors ?? 0}
          </p>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>وضع الهاتف</span>
            <Smartphone className="w-3.5 h-3.5 text-red-400" />
          </div>
          <p className="text-xl font-bold font-mono text-white mt-1 tabular-nums">
            {communityStats?.phoneModeUsers ?? 0}
          </p>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>وضع الحاسوب</span>
            <Monitor className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <p className="text-xl font-bold font-mono text-white mt-1 tabular-nums">
            {communityStats?.desktopModeUsers ?? 0}
          </p>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>مرات الدخول</span>
            <LogIn className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <p className="text-xl font-bold font-mono text-white mt-1 tabular-nums">
            {communityStats?.totalLogins ?? 0}
          </p>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>التعليقات المرسلة</span>
            <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
          </div>
          <p className="text-xl font-bold font-mono text-white mt-1 tabular-nums">
            {communityStats?.totalCommentsPosted ?? 0}
          </p>
        </div>
      </div>

      {/* 7-Day Activity Trend & Action Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-400" />
            <span>النشاط اليومي (آخر 7 أيام)</span>
          </h3>
          <div className="grid grid-cols-7 gap-2 items-end h-36 pt-3">
            {trend.map((day) => {
              const heightPct = Math.max(6, Math.round((day.events / maxTrendEvents) * 100));
              return (
                <div
                  key={day.dateKey}
                  className="flex flex-col items-center justify-end h-full gap-1.5"
                  title={`${day.dateKey}: ${day.events} حدث · ${day.uniqueVisitors} زائر · ${day.plays} تشغيل`}
                >
                  <span className="text-[10px] font-mono text-slate-300 tabular-nums">
                    {day.events}
                  </span>
                  <div className="w-full flex-1 flex items-end bg-white/[0.04] rounded-md overflow-hidden p-0.5">
                    <div
                      className="w-full rounded bg-gradient-to-t from-red-600 to-sky-400 transition-all duration-500"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 truncate max-w-full">
                    {formatShortDay(day.dateKey)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-red-400" />
            <span>توزيع جميع التفاعلات في الموقع</span>
          </h3>
          {breakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              سيبدأ التوزيع بالظهور فور تسجيل أول تفاعل على الموقع.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-40 overflow-y-auto pe-1">
              {breakdown.map((item) => {
                const meta = EVENT_META[item.type as SiteEventType];
                const pct = Math.max(4, Math.round((item.count / maxBreakdownCount) * 100));
                return (
                  <div key={item.type} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                        {getEventIcon(item.type as SiteEventType)}
                        <span>{meta?.label || item.type}</span>
                      </span>
                      <span className="font-mono text-white tabular-nums">{item.count}</span>
                    </div>
                    <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-500 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Real Google Accounts Directory Strip */}
      <div className="bg-[#0D111A] border border-emerald-500/25 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              <span>أسماء الحسابات الحقيقية المسجّلة ({realAccounts.length})</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              اضغط على أي حساب لتصفية سجل الأحداث المباشر وعرض كل ما قام به في الموقع.
            </p>
          </div>
          {eventQuery && (
            <button
              type="button"
              onClick={() => setEventQuery("")}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
            >
              عرض كل الحسابات
            </button>
          )}
        </div>

        {realAccounts.length === 0 ? (
          <p className="py-5 text-center text-xs text-slate-400 border border-dashed border-white/10 rounded-lg">
            لم يسجّل أي حساب Google دخوله بعد منذ تفعيل التتبع. بمجرد دخول الأعضاء بحساب Google ستظهر أسماؤهم الحقيقية وصورهم وبريدهم هنا فوراً.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {realAccounts.map((acc) => {
              const displayName =
                acc.accountName ||
                (acc.accountEmail ? acc.accountEmail.split("@")[0] : "") ||
                "عضو Google";
              const filterToken = acc.accountEmail || acc.accountName || acc.visitorId;
              const isActive = eventQuery === filterToken;
              return (
                <button
                  key={`real-${acc.accountUid || acc.visitorId}`}
                  type="button"
                  onClick={() => setEventQuery(isActive ? "" : filterToken)}
                  className={`p-3 rounded-xl border text-start transition-colors flex items-center gap-3 cursor-pointer ${
                    isActive
                      ? "bg-emerald-500/15 border-emerald-400/60"
                      : "bg-[#07090E] border-white/10 hover:border-emerald-500/40"
                  }`}
                >
                  <ActorAvatar
                    photoURL={acc.accountPhoto}
                    name={displayName}
                    isGoogle={true}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-white truncate">
                      {displayName}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate" dir="ltr">
                      {acc.accountEmail || acc.accountUid || acc.visitorId}
                    </p>
                    <p className="text-[10px] text-emerald-300/90 mt-0.5 tabular-nums font-mono">
                      {acc.visitCount} زيارة · {acc.totalActions} حدث · {acc.playCount} تشغيل
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Accounts & Visitors Directory */}
      <div className="bg-[#0D111A] border border-white/10 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              <span>سجل الحسابات والزوار ({filteredAccounts.length})</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              يعرض كل حساب Google أو زائر دخل الموقع مع عدد زياراته، تشغيلاته، تعليقاته، تقييماته، وآخر ظهور.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
              <input
                type="text"
                value={accountQuery}
                onChange={(e) => setAccountQuery(e.target.value)}
                placeholder="ابحث بالاسم أو البريد أو UID..."
                className="bg-[#07090E] border border-white/12 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-red-500/60 w-52"
              />
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: "الكل" },
                  { id: "google", label: "Google" },
                  { id: "guest", label: "ضيوف" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAccountFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    accountFilter === tab.id
                      ? "bg-red-600 text-white"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredAccounts.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">
            لا توجد حسابات مطابقة للبحث الحالي.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-white/[0.03] text-slate-400 border-b border-white/[0.08]">
                <tr>
                  <th className="px-4 py-2.5 text-start font-semibold">الحساب / الزائر</th>
                  <th className="px-3 py-2.5 text-center font-semibold">الجهاز</th>
                  <th className="px-3 py-2.5 text-center font-semibold">زيارات</th>
                  <th className="px-3 py-2.5 text-center font-semibold">أحداث</th>
                  <th className="px-3 py-2.5 text-center font-semibold">تشغيل</th>
                  <th className="px-3 py-2.5 text-center font-semibold">تعليقات</th>
                  <th className="px-3 py-2.5 text-center font-semibold">تقييم</th>
                  <th className="px-3 py-2.5 text-center font-semibold">بحث</th>
                  <th className="px-4 py-2.5 text-start font-semibold">آخر نشاط</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredAccounts.map((acc) => {
                  const isGoogle = acc.accountType === "google";
                  return (
                    <tr key={acc.visitorId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <ActorAvatar
                            photoURL={acc.accountPhoto}
                            name={acc.accountName || acc.visitorId}
                            isGoogle={isGoogle}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate max-w-[210px]">
                              {isGoogle
                                ? acc.accountName || acc.accountEmail || "حساب Google"
                                : `زائر · ${acc.visitorId.slice(0, 10)}`}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono truncate max-w-[210px]" dir="ltr">
                              {isGoogle
                                ? acc.accountEmail || acc.accountUid || acc.visitorId
                                : acc.visitorId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center text-slate-300">
                        {acc.layoutMode === "phone" ? (
                          <span className="inline-flex items-center gap-1 text-red-300">
                            <Smartphone className="w-3.5 h-3.5" />
                            <span>هاتف</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <Monitor className="w-3.5 h-3.5" />
                            <span>حاسوب</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-white tabular-nums">
                        {acc.visitCount}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-sky-300 tabular-nums">
                        {acc.totalActions}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-red-300 tabular-nums">
                        {acc.playCount}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-amber-200 tabular-nums">
                        {acc.commentCount}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-amber-300 tabular-nums">
                        {acc.rateCount}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-purple-300 tabular-nums">
                        {acc.searchCount}
                      </td>
                      <td className="px-4 py-3 text-slate-400 font-mono tabular-nums whitespace-nowrap">
                        {formatDateTime(acc.lastSeen)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Everything-That-Happens Activity Feed */}
      <div className="bg-[#0D111A] border border-white/10 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-red-400" />
              <span>سجل كل أحداث الموقع المباشر (آخر {filteredEvents.length} حدث)</span>
            </h3>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
              <input
                type="text"
                value={eventQuery}
                onChange={(e) => setEventQuery(e.target.value)}
                placeholder="ابحث داخل السجل..."
                className="bg-[#07090E] border border-white/12 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-red-500/60 w-52"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: "all", label: "الكل" },
                { id: "play", label: "مشاهدة" },
                { id: "auth", label: "دخول Google" },
                { id: "visits", label: "زيارات" },
                { id: "comments", label: "تعليقات" },
                { id: "discussions", label: "مناقشات" },
                { id: "rate", label: "تقييم" },
                { id: "search", label: "بحث" },
                { id: "browse", label: "تصفح" },
                { id: "tools", label: "اختبار وأغاسا" },
                { id: "download", label: "تحميل" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setEventFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  eventFilter === f.id
                    ? "bg-red-600 text-white"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">
            لا توجد أحداث مسجّلة مطابقة للتصفية الحالية.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06] max-h-[440px] overflow-y-auto">
            {filteredEvents.map((ev) => {
              const meta = EVENT_META[ev.eventType] || {
                label: ev.eventType,
                color: "text-slate-300",
                category: "browse",
              };
              const isGoogle = ev.accountType === "google";
              return (
                <li key={ev.id} className="px-4 py-3 hover:bg-white/[0.02] flex items-start gap-3">
                  <ActorAvatar
                    photoURL={ev.accountPhoto}
                    name={ev.accountName || ev.visitorId}
                    isGoogle={isGoogle}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                        <span className="font-bold text-white truncate max-w-[200px]">
                          {isGoogle
                            ? ev.accountName ||
                              (ev.accountEmail ? ev.accountEmail.split("@")[0] : "") ||
                              "حساب Google"
                            : `زائر · ${ev.visitorId.slice(0, 8)}`}
                        </span>
                        {isGoogle && ev.accountEmail && (
                          <span className="text-[10px] font-mono text-emerald-300/80 truncate max-w-[180px]" dir="ltr">
                            {ev.accountEmail}
                          </span>
                        )}
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className={`inline-flex items-center gap-1 font-semibold ${meta.color}`}>
                          {getEventIcon(ev.eventType)}
                          <span>{meta.label}</span>
                        </span>
                        {ev.layoutMode === "phone" ? (
                          <span className="text-[11px] text-slate-500">· هاتف</span>
                        ) : (
                          <span className="text-[11px] text-slate-500">· حاسوب</span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                    {(ev.targetLabel || ev.detail) && (
                      <p className="text-xs text-slate-300 mt-1 truncate">
                        {ev.targetLabel}
                        {ev.targetLabel && ev.detail ? " — " : ""}
                        <span className="text-slate-400">{ev.detail}</span>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Top Watched & Content Inventory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-400" />
            <span>الأكثر مشاهدة (حسب تشغيل المشغّل)</span>
          </h3>
          {topWatched.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              لم يتم تسجيل تشغيلات بعد.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {topWatched.map((w, idx) => (
                <li
                  key={`${w.eventType}-${w.targetId}`}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded bg-white/5 font-mono text-slate-400 flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="text-white font-medium truncate">
                      {w.targetLabel || w.targetId}
                    </span>
                  </div>
                  <span className="font-mono text-red-400 font-bold tabular-nums shrink-0">
                    {w.playCount} تشغيل
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#0D111A] border border-white/10 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white">جرد محتويات المنصة</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-red-400" />
                <span>الحلقات</span>
              </span>
              <strong className="font-mono text-white tabular-nums">{publishedEpisodes}</strong>
            </div>

            <div className="p-3 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-red-400" />
                <span>الأفلام</span>
              </span>
              <strong className="font-mono text-white tabular-nums">{publishedMovies}</strong>
            </div>

            <div className="p-3 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-amber-400" />
                <span>المسودات</span>
              </span>
              <strong className="font-mono text-amber-300 tabular-nums">{drafts}</strong>
            </div>

            <div className="p-3 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-red-400" />
                <span>الشخصيات</span>
              </span>
              <strong className="font-mono text-white tabular-nums">
                {communityStats?.totalCharacters ?? charactersCount}
              </strong>
            </div>

            <div className="p-3 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Brain className="w-3.5 h-3.5 text-red-400" />
                <span>الأسئلة</span>
              </span>
              <strong className="font-mono text-white tabular-nums">
                {communityStats?.totalTriviaQuestions ?? triviaCount}
              </strong>
            </div>

            <div className="p-3 rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Newspaper className="w-3.5 h-3.5 text-red-400" />
                <span>الأخبار</span>
              </span>
              <strong className="font-mono text-white tabular-nums">
                {communityStats?.totalNews ?? newsCount}
              </strong>
            </div>
          </div>

          {topCommunityRatedWorks.length > 0 && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-current" />
                <span>الأعلى تقييماً من المجتمع</span>
              </h4>
              <ul className="space-y-1.5">
                {topCommunityRatedWorks.slice(0, 5).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-300"
                  >
                    <span className="truncate">
                      <span className="text-slate-500 font-mono">{item.label} · </span>
                      {item.title}
                    </span>
                    <span className="font-mono text-amber-300 shrink-0 tabular-nums">
                      ★ {item.average.toFixed(1)} ({item.count})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
