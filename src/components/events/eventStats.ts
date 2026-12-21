export interface EventsHubStats {
  totalXp: number;
  gamesPlayed: number;
  bestStreak: number;
  casesSolved: number;
  gameBest: Record<string, number>;
}

const HUB_STATS_KEY = "conan_events_hub_stats_v1";

const DEFAULT_HUB_STATS: EventsHubStats = {
  totalXp: 0,
  gamesPlayed: 0,
  bestStreak: 0,
  casesSolved: 0,
  gameBest: {},
};

export function readEventsHubStats(): EventsHubStats {
  try {
    const raw = JSON.parse(localStorage.getItem(HUB_STATS_KEY) || "{}");
    const gameBest = raw.gameBest && typeof raw.gameBest === "object" ? raw.gameBest : {};
    const inferredCases = typeof gameBest.case === "number" && gameBest.case > 0 ? 1 : 0;
    return {
      totalXp: typeof raw.totalXp === "number" ? Math.max(0, raw.totalXp) : 0,
      gamesPlayed: typeof raw.gamesPlayed === "number" ? Math.max(0, raw.gamesPlayed) : 0,
      bestStreak: typeof raw.bestStreak === "number" ? Math.max(0, raw.bestStreak) : 0,
      casesSolved:
        typeof raw.casesSolved === "number" ? Math.max(0, raw.casesSolved) : inferredCases,
      gameBest,
    };
  } catch {
    return DEFAULT_HUB_STATS;
  }
}

export function awardEventXp(
  gameId: string,
  xpEarned: number,
  score: number,
  streak = 0
): EventsHubStats {
  const current = readEventsHubStats();
  const prevBest = typeof current.gameBest[gameId] === "number" ? current.gameBest[gameId] : 0;
  const solvedIncrement = gameId === "case" && score > 0 ? 1 : 0;
  const next: EventsHubStats = {
    totalXp: current.totalXp + Math.max(0, Math.round(xpEarned)),
    gamesPlayed: current.gamesPlayed + 1,
    bestStreak: Math.max(current.bestStreak, streak),
    casesSolved: current.casesSolved + solvedIncrement,
    gameBest: {
      ...current.gameBest,
      [gameId]: Math.max(prevBest, Math.round(score)),
    },
  };
  try {
    localStorage.setItem(HUB_STATS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
  return next;
}

export function mergeCloudEventsStats(cloud: {
  totalXp?: number;
  gamesPlayed?: number;
  bestStreak?: number;
  casesSolved?: number;
}): EventsHubStats {
  const current = readEventsHubStats();
  const next: EventsHubStats = {
    totalXp: Math.max(current.totalXp, Math.max(0, Math.round(cloud.totalXp || 0))),
    gamesPlayed: Math.max(current.gamesPlayed, Math.max(0, Math.round(cloud.gamesPlayed || 0))),
    bestStreak: Math.max(current.bestStreak, Math.max(0, Math.round(cloud.bestStreak || 0))),
    casesSolved: Math.max(current.casesSolved, Math.max(0, Math.round(cloud.casesSolved || 0))),
    gameBest: current.gameBest,
  };
  try {
    localStorage.setItem(HUB_STATS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
  return next;
}

export function getDetectiveHubRank(xp: number, isAr: boolean): { title: string; nextXp: number; progressPct: number } {
  const tiers = [
    { min: 0, max: 150, ar: "متدرب تحريات", en: "Rookie Sleuth" },
    { min: 150, max: 400, ar: "عضو المتحرين الصغار", en: "Junior Detective" },
    { min: 400, max: 800, ar: "محقق شرطة طوكيو", en: "Tokyo Inspector" },
    { min: 800, max: 1400, ar: "محقق الغرب · هيجي", en: "West Detective" },
    { min: 1400, max: 2200, ar: "الرصاصة الفضية · شينتشي", en: "Silver Bullet" },
    { min: 2200, max: 3500, ar: "أسطورة بيكر ستريت", en: "Baker St. Legend" },
  ];

  const tier = tiers.find((t) => xp < t.max) || tiers[tiers.length - 1];
  const span = Math.max(1, tier.max - tier.min);
  const pct = xp >= tier.max ? 100 : Math.min(100, Math.max(0, Math.round(((xp - tier.min) / span) * 100)));
  return {
    title: isAr ? tier.ar : tier.en,
    nextXp: tier.max,
    progressPct: pct,
  };
}
