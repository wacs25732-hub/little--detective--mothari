import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AnalyticsMetricMode,
  AnalyticsRangeDays,
  AnalyticsScope,
  computeViewingAnalytics,
  formatAnalyticsDuration,
} from "../lib/viewingAnalytics";
import { Language } from "../lib/i18n";
import { EpisodeProgressMap, WatchLogMap } from "../lib/useLibrary";
import { Show } from "../types";
import {
  Activity,
  BarChart3,
  Clock,
  Film,
  Layers,
  PieChart as PieChartIcon,
  RotateCcw,
  Timer,
} from "lucide-react";

interface ViewingAnalyticsBreakdownProps {
  shows: Show[];
  watched: string[];
  progressMap: EpisodeProgressMap;
  watchLog: WatchLogMap;
  language: Language;
  phoneMode?: boolean;
}

export default function ViewingAnalyticsBreakdown({
  shows,
  watched,
  progressMap,
  watchLog,
  language,
  phoneMode = false,
}: ViewingAnalyticsBreakdownProps) {
  const [scope, setScope] = useState<AnalyticsScope>("all");
  const [metric, setMetric] = useState<AnalyticsMetricMode>("minutes");
  const [typeChartStyle, setTypeChartStyle] = useState<"bar" | "donut">("bar");
  const [rangeDays, setRangeDays] = useState<AnalyticsRangeDays>(14);
  const [tableView, setTableView] = useState<"type" | "duration">("type");
  const [selectedTypeKey, setSelectedTypeKey] = useState<string | null>(null);

  const isAr = language === "ar";

  const analytics = useMemo(
    () =>
      computeViewingAnalytics({
        shows,
        watched,
        progressMap,
        watchLog,
        language,
        scope,
        rangeDays,
      }),
    [shows, watched, progressMap, watchLog, language, scope, rangeDays]
  );

  const typeChartRows = useMemo(
    () =>
      analytics.typeBreakdown.map((row) => ({
        key: row.key,
        name: row.label,
        color: row.color,
        watchedVal: metric === "minutes" ? row.watchedMinutes : row.completedCount,
        remainingVal:
          metric === "minutes"
            ? row.remainingMinutes
            : Math.max(0, row.totalCount - row.completedCount),
        totalVal: metric === "minutes" ? row.totalMinutes : row.totalCount,
        completedCount: row.completedCount,
        totalCount: row.totalCount,
        watchedMinutes: row.watchedMinutes,
        totalMinutes: row.totalMinutes,
        avgMinutes: row.avgMinutes,
        completionPct: row.completionPct,
        shareOfWatchedPct: row.shareOfWatchedPct,
        donutValue:
          metric === "minutes"
            ? row.watchedMinutes > 0
              ? row.watchedMinutes
              : row.totalMinutes
            : row.completedCount > 0
            ? row.completedCount
            : row.totalCount,
      })),
    [analytics.typeBreakdown, metric]
  );

  const durationChartRows = useMemo(
    () =>
      analytics.durationBreakdown.map((row) => ({
        key: row.key,
        name: row.shortLabel,
        fullName: row.label,
        color: row.color,
        watchedVal: metric === "minutes" ? row.watchedMinutes : row.completedCount,
        remainingVal:
          metric === "minutes"
            ? row.remainingMinutes
            : Math.max(0, row.totalCount - row.completedCount),
        totalVal: metric === "minutes" ? row.totalMinutes : row.totalCount,
        completedCount: row.completedCount,
        totalCount: row.totalCount,
        watchedMinutes: row.watchedMinutes,
        totalMinutes: row.totalMinutes,
        avgMinutes: row.avgMinutes,
        completionPct: row.completionPct,
      })),
    [analytics.durationBreakdown, metric]
  );

  const hasAnyWatchMinutesInRange = useMemo(
    () => analytics.dailyActivity.some((d) => d.minutes > 0),
    [analytics.dailyActivity]
  );

  const rangeTotalMinutes = useMemo(
    () => analytics.dailyActivity.reduce((acc, d) => acc + d.minutes, 0),
    [analytics.dailyActivity]
  );

  const activeMatrixRows = useMemo(() => {
    const source = tableView === "type" ? analytics.typeBreakdown : analytics.durationBreakdown;
    if (tableView === "type" && selectedTypeKey) {
      return source.filter((r) => r.key === selectedTypeKey);
    }
    return source;
  }, [tableView, analytics.typeBreakdown, analytics.durationBreakdown, selectedTypeKey]);

  return (
    <div className="bg-[#0D111A]/95 border border-white/10 rounded-2xl p-4 sm:p-6 space-y-6">
      {/* Header & Interactive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-red-400 mb-1">
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? "تحليلات المشاهدة المتقدمة" : "Advanced Viewing Analytics"}</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white">
            {isAr
              ? "التوزيع التفصيلي حسب نوع الحلقة والمدة الزمنية"
              : "Breakdown by Episode Type & Runtime Duration"}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
            {isAr
              ? "مقارنة دقيقة لوقت المشاهدة ونسبة الإنجاز عبر المانجا، الحلقات الخاصة، الفلر، الأفلام، وفئات المدة"
              : "Compare watched runtime, completion rate, and average duration across episode types and runtime tiers"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Scope Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-white/10 rounded-lg">
            {(
              [
                { id: "all", label: isAr ? "الكل" : "All" },
                { id: "episodes", label: isAr ? "الحلقات" : "Episodes" },
                { id: "movies", label: isAr ? "الأفلام" : "Movies" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id);
                  setSelectedTypeKey(null);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === tab.id
                    ? "bg-red-600 text-white"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Metric Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-white/10 rounded-lg">
            <button
              type="button"
              onClick={() => setMetric("minutes")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metric === "minutes"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>{isAr ? "الوقت" : "Time"}</span>
            </button>
            <button
              type="button"
              onClick={() => setMetric("count")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metric === "count"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>{isAr ? "العدد" : "Count"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty Filtered State */}
      {analytics.totalCount === 0 ? (
        <div className="py-10 px-4 text-center border border-dashed border-white/10 rounded-xl space-y-3">
          <p className="text-sm font-semibold text-white">
            {isAr
              ? "لا توجد أعمال منشورة ضمن هذا النطاق لعرض تحليلاتها حالياً"
              : "No published works match the selected analytics scope"}
          </p>
          <p className="text-xs text-slate-400">
            {isAr
              ? "جرّب التبديل إلى نطاق الكل أو أضف حلقات وأفلام جديدة لتظهر الرسوم البيانية تلقائياً."
              : "Switch back to All Works or add published episodes to populate type and duration charts."}
          </p>
          {scope !== "all" && (
            <button
              type="button"
              onClick={() => setScope("all")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? "عرض كل الأعمال" : "Reset Scope"}</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 4-Column Summary KPIs Strip */}
          <div
            className={`grid gap-3 ${
              phoneMode ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4"
            }`}
          >
            <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Clock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span className="truncate">
                  {isAr ? "المدة المشاهدة / الإجمالية" : "Watched / Catalog Time"}
                </span>
              </div>
              <p className="text-base sm:text-lg font-bold font-mono text-white tabular-nums">
                {formatAnalyticsDuration(analytics.totalWatchedMinutes, language)}
                <span className="text-xs text-slate-500 font-normal ms-1.5">
                  / {formatAnalyticsDuration(analytics.totalCatalogMinutes, language)}
                </span>
              </p>
              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                {isAr ? "متبقي" : "Remaining"}:{" "}
                {formatAnalyticsDuration(analytics.remainingMinutes, language)}
              </p>
            </div>

            <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Film className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  {isAr ? "إنجاز النطاق" : "Scope Completion"}
                </span>
              </div>
              <p className="text-base sm:text-lg font-bold font-mono text-white tabular-nums">
                {analytics.completionPct}%
                <span className="text-xs text-slate-400 font-normal ms-1.5">
                  ({analytics.completedCount}/{analytics.totalCount})
                </span>
              </p>
              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                {analytics.inProgressCount > 0
                  ? `${analytics.inProgressCount} ${
                      isAr ? "قيد المشاهدة" : "in progress"
                    }`
                  : `${analytics.unwatchedCount} ${isAr ? "لم تُشاهد" : "unwatched"}`}
              </p>
            </div>

            <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Timer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {isAr ? "متوسط مدة العمل" : "Avg Item Duration"}
                </span>
              </div>
              <p className="text-base sm:text-lg font-bold font-mono text-white tabular-nums">
                {formatAnalyticsDuration(
                  analytics.avgWatchedMinutes > 0
                    ? analytics.avgWatchedMinutes
                    : analytics.avgCatalogMinutes,
                  language
                )}
              </p>
              <p className="text-[11px] font-mono text-slate-400 truncate tabular-nums">
                {analytics.longestWatchedMinutes > 0
                  ? `${isAr ? "أطول مشاهدة" : "Longest"}: ${formatAnalyticsDuration(
                      analytics.longestWatchedMinutes,
                      language
                    )}`
                  : `${isAr ? "متوسط الأرشيف" : "Catalog avg"}: ${formatAnalyticsDuration(
                      analytics.avgCatalogMinutes,
                      language
                    )}`}
              </p>
            </div>

            <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <BarChart3 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span className="truncate">
                  {isAr ? "النوع الأكثر حضوراً" : "Dominant Type"}
                </span>
              </div>
              <p className="text-base sm:text-lg font-bold text-white truncate">
                {analytics.dominantType ? analytics.dominantType.label : "—"}
              </p>
              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                {analytics.dominantType
                  ? `${analytics.dominantType.shareOfWatchedPct}% · ${formatAnalyticsDuration(
                      analytics.dominantType.watchedMinutes,
                      language
                    )}`
                  : "—"}
              </p>
            </div>
          </div>

          {/* 2-Column Charts Grid: Episode Type Breakdown & Duration Tier Breakdown */}
          <div
            className={`grid gap-4 ${
              phoneMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"
            }`}
          >
            {/* Chart 1: Episode Type Breakdown */}
            <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    {isAr ? "التوزيع حسب نوع الحلقة" : "Breakdown by Episode Type"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {metric === "minutes"
                      ? isAr
                        ? "المشاهد مقابل المتبقي بالدقائق"
                        : "Watched vs remaining runtime (min)"
                      : isAr
                      ? "الأعمال المكتملة مقابل المتبقية"
                      : "Completed vs remaining items"}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-0.5 bg-[#0D111A] border border-white/10 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setTypeChartStyle("bar")}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      typeChartStyle === "bar"
                        ? "bg-red-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>{isAr ? "أعمدة" : "Bars"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypeChartStyle("donut")}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      typeChartStyle === "donut"
                        ? "bg-red-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <PieChartIcon className="w-3 h-3" />
                    <span>{isAr ? "توزيع" : "Share"}</span>
                  </button>
                </div>
              </div>

              <div className="w-full h-56" dir="ltr">
                {typeChartStyle === "bar" ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={typeChartRows}
                      margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(255,255,255,0.06)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        tick={{ fill: "#64748b", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        contentStyle={{
                          backgroundColor: "#0D111A",
                          borderColor: "rgba(255,255,255,0.15)",
                          borderRadius: "8px",
                          fontSize: "12px",
                          color: "#f8fafc",
                        }}
                        formatter={(
                          value: number,
                          name: string,
                          item: { payload?: (typeof typeChartRows)[number] }
                        ) => {
                          const p = item?.payload;
                          const seriesLabel =
                            name === "watchedVal"
                              ? isAr
                                ? "تمت مشاهدته"
                                : "Watched"
                              : isAr
                              ? "المتبقي"
                              : "Remaining";
                          const unit =
                            metric === "minutes"
                              ? formatAnalyticsDuration(value, language)
                              : `${value} (${p ? p.completionPct : 0}%)`;
                          return [unit, seriesLabel];
                        }}
                      />
                      <Bar
                        dataKey="watchedVal"
                        stackId="typeStack"
                        fill="#ef4444"
                        radius={[0, 0, 0, 0]}
                        maxBarSize={36}
                      />
                      <Bar
                        dataKey="remainingVal"
                        stackId="typeStack"
                        fill="rgba(148,163,184,0.2)"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={typeChartRows}
                        dataKey="donutValue"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                        stroke="rgba(7,9,14,0.9)"
                        strokeWidth={2}
                      >
                        {typeChartRows.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0D111A",
                          borderColor: "rgba(255,255,255,0.15)",
                          borderRadius: "8px",
                          fontSize: "12px",
                          color: "#f8fafc",
                        }}
                        formatter={(
                          _val: number,
                          _name: string,
                          item: { payload?: (typeof typeChartRows)[number] }
                        ) => {
                          const p = item?.payload;
                          if (!p) return ["0", ""];
                          const summary =
                            metric === "minutes"
                              ? `${formatAnalyticsDuration(
                                  p.watchedMinutes,
                                  language
                                )} / ${formatAnalyticsDuration(
                                  p.totalMinutes,
                                  language
                                )} · ${p.completionPct}%`
                              : `${p.completedCount}/${p.totalCount} · ${p.completionPct}%`;
                          return [summary, p.name];
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Unboxed Interactive Type Breakdown Legend */}
              <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                {analytics.typeBreakdown.map((row) => {
                  const isActive = selectedTypeKey === row.key;
                  return (
                    <button
                      key={`legend-${row.key}`}
                      type="button"
                      onClick={() => {
                        setTableView("type");
                        setSelectedTypeKey(isActive ? null : row.key);
                      }}
                      className={`inline-flex items-center gap-1.5 py-0.5 transition-colors cursor-pointer ${
                        isActive
                          ? "text-white font-semibold underline underline-offset-4 decoration-red-500"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span>{row.label}</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {row.completedCount}/{row.totalCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Duration Tier Breakdown */}
            <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    {isAr ? "التوزيع حسب مدة الحلقة" : "Breakdown by Duration Tier"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {isAr
                      ? "مقارنة الحلقات القصيرة، الممتدة، الخاصة الطويلة، والأفلام"
                      : "Standard episodes vs 1-hour specials vs feature-length runtimes"}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                  {isAr ? "المتوسط" : "Avg"}{" "}
                  {formatAnalyticsDuration(analytics.avgCatalogMinutes, language)}
                </span>
              </div>

              <div className="w-full h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={durationChartRows}
                    margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255,255,255,0.06)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#94a3b8", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "#64748b", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={{
                        backgroundColor: "#0D111A",
                        borderColor: "rgba(255,255,255,0.15)",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#f8fafc",
                      }}
                      labelFormatter={(_label, payload) =>
                        payload?.[0]?.payload?.fullName || ""
                      }
                      formatter={(
                        value: number,
                        name: string,
                        item: { payload?: (typeof durationChartRows)[number] }
                      ) => {
                        const p = item?.payload;
                        const seriesLabel =
                          name === "watchedVal"
                            ? isAr
                              ? "تمت مشاهدته"
                              : "Watched"
                            : isAr
                            ? "المتبقي"
                            : "Remaining";
                        const unit =
                          metric === "minutes"
                            ? formatAnalyticsDuration(value, language)
                            : `${value} (${p ? p.completionPct : 0}%)`;
                        return [unit, seriesLabel];
                      }}
                    />
                    <Bar
                      dataKey="watchedVal"
                      stackId="durStack"
                      fill="#10b981"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={38}
                    />
                    <Bar
                      dataKey="remainingVal"
                      stackId="durStack"
                      fill="rgba(148,163,184,0.2)"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={38}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Unboxed Duration Tier Summary Footer */}
              <div className="pt-2.5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                {analytics.durationBreakdown.map((tier) => (
                  <div key={`tier-foot-${tier.key}`} className="min-w-0">
                    <div className="text-slate-400 truncate">{tier.shortLabel}</div>
                    <div className="font-mono text-white font-semibold tabular-nums mt-0.5">
                      {tier.completionPct}%
                      <span className="text-slate-500 font-normal ms-1">
                        ({tier.completedCount}/{tier.totalCount})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Daily Viewing Trend Panel (7D / 14D / 30D) */}
          <div className="p-4 bg-[#07090E] border border-white/10 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">
                  {isAr ? "وتيرة المشاهدة اليومية" : "Daily Viewing Pace"}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {isAr
                    ? `إجمالي الفترة (${rangeDays} يوم): ${formatAnalyticsDuration(
                        rangeTotalMinutes,
                        language
                      )}`
                    : `${rangeDays}-day total: ${formatAnalyticsDuration(
                        rangeTotalMinutes,
                        language
                      )}`}
                  {!hasAnyWatchMinutesInRange &&
                    (isAr
                      ? " · ابدأ بمشاهدة أي حلقة لتسجيل المنحنى اليومي"
                      : " · Watch any episode to log daily runtime")}
                </p>
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#0D111A] border border-white/10 rounded-lg self-start sm:self-auto shrink-0">
                {([7, 14, 30] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setRangeDays(days)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      rangeDays === days
                        ? "bg-red-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {days}D
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full h-44" dir="ltr">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={analytics.dailyActivity}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="analyticsPaceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(255,255,255,0.06)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    interval={rangeDays === 30 ? 4 : rangeDays === 14 ? 1 : 0}
                  />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0D111A",
                      borderColor: "rgba(255,255,255,0.15)",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#f8fafc",
                    }}
                    formatter={(
                      value: number,
                      _name: string,
                      item: { payload?: { cumulativeMinutes?: number } }
                    ) => {
                      const cum = item?.payload?.cumulativeMinutes ?? value;
                      return [
                        `${formatAnalyticsDuration(value, language)} (${
                          isAr ? "التراكمي" : "Cumulative"
                        }: ${formatAnalyticsDuration(cum, language)})`,
                        isAr ? "مدة المشاهدة" : "Watch Time",
                      ];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="minutes"
                    stroke="#ef4444"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#analyticsPaceFill)"
                    activeDot={{ r: 4, fill: "#ef4444", stroke: "#ffffff", strokeWidth: 1.5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* High-Density Breakdown Data Table (By Type | By Duration Tier) */}
          <div className="pt-2 border-t border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <h3 className="text-sm font-bold text-white">
                  {isAr ? "جدول الإحصائيات التفصيلي" : "Detailed Breakdown Matrix"}
                </h3>
                {tableView === "type" && selectedTypeKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedTypeKey(null)}
                    className="text-[11px] text-red-400 hover:text-red-300 underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isAr ? "إظهار كل الأنواع" : "Show all types"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#07090E] border border-white/10 rounded-lg self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setTableView("type")}
                  className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tableView === "type"
                      ? "bg-red-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {isAr ? "حسب النوع" : "By Episode Type"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableView("duration");
                    setSelectedTypeKey(null);
                  }}
                  className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tableView === "duration"
                      ? "bg-red-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {isAr ? "حسب المدة" : "By Duration Tier"}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-white/10 rounded-xl bg-[#07090E]">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 text-[11px]">
                    <th className="py-2.5 px-3 text-start font-medium">
                      {tableView === "type"
                        ? isAr
                          ? "نوع العمل"
                          : "Type"
                        : isAr
                        ? "فئة المدة"
                        : "Duration Tier"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "المكتمل / الكل" : "Completed"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "نسبة الإنجاز" : "Progress"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "المشاهد" : "Watched Time"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "إجمالي المدة" : "Total Runtime"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "المتوسط" : "Avg Duration"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "المتبقي" : "Remaining"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeMatrixRows.map((row) => (
                    <tr
                      key={`matrix-${tableView}-${row.key}`}
                      className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="py-2.5 px-3 text-start font-semibold text-white whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-slate-200 whitespace-nowrap">
                        {row.completedCount} / {row.totalCount}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden hidden sm:block">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${row.completionPct}%`,
                                backgroundColor:
                                  row.completionPct === 100 ? "#10b981" : row.color,
                              }}
                            />
                          </div>
                          <span
                            className={
                              row.completionPct === 100
                                ? "text-emerald-400 font-bold"
                                : "text-slate-200"
                            }
                          >
                            {row.completionPct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                        {formatAnalyticsDuration(row.watchedMinutes, language)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {formatAnalyticsDuration(row.totalMinutes, language)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {row.totalCount > 0
                          ? formatAnalyticsDuration(row.avgMinutes, language)
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {formatAnalyticsDuration(row.remainingMinutes, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
