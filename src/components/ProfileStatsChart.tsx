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
import { EpisodeProgressMap, WatchLogMap, getLocalDateKey } from "../lib/useLibrary";
import { getEpisodeWatchState } from "../lib/watchProgress";
import { Clock, CheckCircle2, Heart, BarChart3, TrendingUp } from "lucide-react";

interface ProfileStatsChartProps {
  shows: Show[];
  watched: string[];
  favorites: string[];
  watchLog: WatchLogMap;
  progressMap?: EpisodeProgressMap;
  language: Language;
}

function formatWatchDuration(totalMinutes: number, language: Language): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (language === "ar") {
    if (h === 0) return `${m} د`;
    return m > 0 ? `${h} س ${m} د` : `${h} س`;
  }
  if (h === 0) return `${m}m`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function ProfileStatsChart({
  shows,
  watched,
  favorites,
  watchLog,
  progressMap = {},
  language,
}: ProfileStatsChartProps) {
  const [chartTab, setChartTab] = useState<"time" | "progress">("time");

  const {
    totalItems,
    watchedItemsCount,
    completionPct,
    totalWatchMinutes,
    dailyChartData,
    categoryChartData,
  } = useMemo(() => {
    const episodesShow = shows.find((s) => s.id === "conan-episodes") || shows[0];
    const moviesShow = shows.find((s) => s.id === "conan-movies");

    const allEpisodes = (episodesShow?.episodes || []).filter((e) => e.status !== "draft");
    const allMovies = (moviesShow?.episodes || []).filter((m) => m.status !== "draft");
    const allItems = [...allEpisodes, ...allMovies];

    const watchedSet = new Set(watched);
    const states = allItems.map((item) => ({
      item,
      state: getEpisodeWatchState(item, watchedSet, progressMap),
    }));

    const watchedList = states.filter((s) => s.state.completed);
    const computedMinutes = states.reduce((sum, s) => sum + s.state.watchedMinutes, 0);

    const logTotal = Object.values(watchLog).reduce((sum, val) => sum + (Number(val) || 0), 0);
    const effectiveTotalMinutes = Math.max(computedMinutes, logTotal);

    // Build 7-day watch time series using real local watchLog + any pre-existing watched duration anchored to today
    const unloggedMinutes = Math.max(0, computedMinutes - logTotal);
    const todayKey = getLocalDateKey();
    const days: Array<{ dateKey: string; label: string; minutes: number }> = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const key = getLocalDateKey(d);
      const dayLabel =
        offset === 0
          ? language === "ar"
            ? "اليوم"
            : "Today"
          : d.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", {
              weekday: "short",
            });
      const baseMins = Number(watchLog[key] || 0);
      const mins = key === todayKey ? baseMins + unloggedMinutes : baseMins;
      days.push({
        dateKey: key,
        label: dayLabel,
        minutes: mins,
      });
    }

    const mangaList = allEpisodes.filter((e) => e.type === "manga");
    const specialsList = allEpisodes.filter((e) => e.type === "special");

    const makeCat = (name: string, list: typeof allItems, color: string) => {
      let done = 0;
      let weighted = 0;
      for (const e of list) {
        const st = getEpisodeWatchState(e, watchedSet, progressMap);
        if (st.completed) {
          done += 1;
          weighted += 1;
        } else {
          weighted += st.progressPct / 100;
        }
      }
      const total = list.length;
      const pct = total > 0 ? Math.min(100, Math.round((weighted / total) * 100)) : 0;
      return { name, done, total, pct, color };
    };

    const categories = [
      makeCat(language === "ar" ? "الحلقات" : "Episodes", allEpisodes, "#ef4444"),
      makeCat(language === "ar" ? "الأفلام" : "Movies", allMovies, "#dc2626"),
      makeCat(language === "ar" ? "المانجا" : "Manga", mangaList, "#f87171"),
      makeCat(language === "ar" ? "الخاصة" : "Specials", specialsList, "#b91c1c"),
    ];

    const total = allItems.length;
    const doneTotal = watchedList.length;
    const totalWeighted = states.reduce(
      (sum, s) => sum + (s.state.completed ? 1 : s.state.progressPct / 100),
      0
    );
    const pct = total > 0 ? Math.min(100, Math.round((totalWeighted / total) * 100)) : 0;

    return {
      totalItems: total,
      watchedItemsCount: doneTotal,
      completionPct: pct,
      totalWatchMinutes: effectiveTotalMinutes,
      dailyChartData: days,
      categoryChartData: categories,
    };
  }, [shows, watched, watchLog, progressMap, language]);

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
            {formatWatchDuration(totalWatchMinutes, language)}
          </p>
        </div>

        <div className="p-3 bg-[#07090E] border border-white/10 rounded-lg">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{language === "ar" ? "التقدم" : "Progress"}</span>
          </div>
          <p className="text-sm sm:text-base font-bold text-white font-mono tabular-nums mt-1">
            {watchedItemsCount}
            <span className="text-[11px] text-slate-500">/{totalItems}</span>
            <span className="text-[11px] text-red-400 ms-1">({completionPct}%)</span>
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
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold text-white">
            {language === "ar" ? "إحصائيات المشاهدة" : "Viewing Statistics"}
          </span>

          <div className="flex items-center gap-1 p-0.5 bg-[#0D111A] border border-white/10 rounded-lg">
            <button
              type="button"
              onClick={() => setChartTab("time")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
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
              onClick={() => setChartTab("progress")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                chartTab === "progress"
                  ? "bg-red-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BarChart3 className="w-3 h-3" />
              <span>{language === "ar" ? "التقدم" : "Progress"}</span>
            </button>
          </div>
        </div>

        <div className="w-full h-44" dir="ltr">
          {chartTab === "time" ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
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
          ) : (
            <ResponsiveContainer width="100%" height="100%">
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
                  formatter={(_value: number, _name: string, props: { payload?: { done: number; total: number; pct: number } }) => {
                    const p = props?.payload;
                    if (!p) return ["0%", ""];
                    return [
                      `${p.done} / ${p.total} (${p.pct}%)`,
                      language === "ar" ? "المكتمل" : "Completed",
                    ];
                  }}
                />
                <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {categoryChartData.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={entry.color} />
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
