import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { Show } from "../types";
import { Language } from "../lib/i18n";
import { EpisodeProgressMap, WatchLogMap } from "../lib/useLibrary";
import {
  computeViewingAnalytics,
  formatAnalyticsDuration,
} from "../lib/viewingAnalytics";
import { Clock, CheckCircle2, Heart, BarChart3, TrendingUp, Timer } from "lucide-react";

interface ProfileStatsChartProps {
  shows: Show[];
  watched: string[];
  favorites: string[];
  watchLog: WatchLogMap;
  progressMap?: EpisodeProgressMap;
  language: Language;
}

export default function ProfileStatsChart({
  shows,
  watched,
  favorites,
  watchLog,
  progressMap = {},
  language,
}: ProfileStatsChartProps) {
  const [chartTab, setChartTab] = useState<"time" | "types" | "duration">("time");

  const analytics = useMemo(
    () =>
      computeViewingAnalytics({
        shows,
        watched,
        progressMap,
        watchLog,
        language,
        scope: "all",
        rangeDays: 7,
      }),
    [shows, watched, watchLog, progressMap, language]
  );

  const categoryChartData = useMemo(
    () =>
      analytics.typeBreakdown.map((row) => ({
        name: row.label,
        done: row.completedCount,
        total: row.totalCount,
        pct: row.completionPct,
        watchedMinutes: row.watchedMinutes,
        color: row.color,
      })),
    [analytics.typeBreakdown]
  );

  const durationChartData = useMemo(
    () =>
      analytics.durationBreakdown.map((row) => ({
        name: row.shortLabel,
        fullName: row.label,
        done: row.completedCount,
        total: row.totalCount,
        pct: row.completionPct,
        watchedMinutes: row.watchedMinutes,
        totalMinutes: row.totalMinutes,
        color: row.color,
      })),
    [analytics.durationBreakdown]
  );

  return (
    <div className="space-y-4 mb-5">
      {/* 3 Compact Viewing KPIs */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Clock className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span className="truncate">{language === "ar" ? "وقت المشاهدة" : "Watch Time"}</span>
          </div>
          <p className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-1">
            {formatAnalyticsDuration(analytics.totalWatchedMinutes, language)}
          </p>
        </div>

        <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{language === "ar" ? "التقدم" : "Progress"}</span>
          </div>
          <p className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-1">
            {analytics.completedCount}
            <span className="text-[11px] text-slate-500">/{analytics.totalCount}</span>
            <span className="text-[11px] text-red-400 ms-1">({analytics.completionPct}%)</span>
          </p>
        </div>

        <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Heart className="w-3.5 h-3.5 text-red-500 fill-current shrink-0" />
            <span className="truncate">{language === "ar" ? "المفضلة" : "Favorites"}</span>
          </div>
          <p className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-1">
            {favorites.length}
          </p>
        </div>
      </div>

      {/* Recharts Visual Statistics Panel */}
      <div className="bg-[#07090E] border border-white/10 rounded-xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold text-white">
            {language === "ar" ? "إحصائيات المشاهدة" : "Viewing Statistics"}
          </span>

          <div className="flex items-center gap-1 p-0.5 bg-[#0D111A] border border-white/10 rounded-lg">
            <button
              type="button"
              onClick={() => setChartTab("time")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartTab === "time"
                  ? "bg-red-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <TrendingUp className="w-3 h-3" />
              <span>{language === "ar" ? "الوقت" : "Time"}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartTab("types")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartTab === "types"
                  ? "bg-red-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BarChart3 className="w-3 h-3" />
              <span>{language === "ar" ? "الأنواع" : "Types"}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartTab("duration")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartTab === "duration"
                  ? "bg-red-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Timer className="w-3 h-3" />
              <span>{language === "ar" ? "المدة" : "Duration"}</span>
            </button>
          </div>
        </div>

        <div className="w-full h-44" dir="ltr">
          {chartTab === "time" ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={analytics.dailyActivity}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="watchTimeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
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
                  contentStyle={{
                    backgroundColor: "#0D111A",
                    borderColor: "rgba(255,255,255,0.15)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#f8fafc",
                  }}
                  formatter={(value: number) => [
                    `${value} ${language === "ar" ? "دقيقة" : "min"}`,
                    language === "ar" ? "وقت المشاهدة" : "Watch Time",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="minutes"
                  stroke="#ef4444"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#watchTimeFill)"
                  activeDot={{ r: 4, fill: "#ef4444", stroke: "#ffffff", strokeWidth: 1.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : chartTab === "types" ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#94a3b8", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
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
                    _value: number,
                    _name: string,
                    props: { payload?: (typeof categoryChartData)[number] }
                  ) => {
                    const p = props?.payload;
                    if (!p) return ["0%", ""];
                    return [
                      `${p.done}/${p.total} (${p.pct}%) · ${formatAnalyticsDuration(
                        p.watchedMinutes,
                        language
                      )}`,
                      language === "ar" ? "الإنجاز" : "Completed",
                    ];
                  }}
                />
                <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {categoryChartData.map((entry, idx) => (
                    <Cell key={`cell-type-${idx}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={durationChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#94a3b8", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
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
                  labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName || ""}
                  formatter={(
                    _value: number,
                    _name: string,
                    props: { payload?: (typeof durationChartData)[number] }
                  ) => {
                    const p = props?.payload;
                    if (!p) return ["0%", ""];
                    return [
                      `${p.done}/${p.total} (${p.pct}%) · ${formatAnalyticsDuration(
                        p.watchedMinutes,
                        language
                      )}`,
                      language === "ar" ? "الإنجاز" : "Completed",
                    ];
                  }}
                />
                <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {durationChartData.map((entry, idx) => (
                    <Cell key={`cell-dur-${idx}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
