import { useState, useEffect, useMemo, useCallback, useRef, Suspense } from "react";
import { lazyWithRetry } from "../lib/lazyWithRetry";
import { createPortal } from "react-dom";
import { ConanCharacter, Episode, ImageLibraryItem, TriviaDifficulty, TriviaQuestion } from "../types";
import { Language, t } from "../lib/i18n";
import {
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../lib/conanSfx";
import {
  CloudDetectiveLeaderboardEntry,
  fetchDetectiveLeaderboard,
  getVerifiedCloudUid,
  syncDetectiveLeaderboardToCloud,
  updateUserPreferencesInCloud,
} from "../lib/firestoreVault";
import {
  awardEventXp,
  EventsHubStats,
  getDetectiveHubRank,
  mergeCloudEventsStats,
  readEventsHubStats,
} from "./events/eventStats";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Award,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  Crosshair,
  Crown,
  FileSearch,
  Flame,
  Gamepad2,
  Glasses,
  Grid3X3,
  Heart,
  HelpCircle,
  KeyRound,
  Lightbulb,
  ListOrdered,
  Play,
  Radio,
  RefreshCw,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  Type,
  User as UserIcon,
  Users,
  Watch,
  Wrench,
  X,
  XCircle,
  Zap,
} from "lucide-react";

const CipherGame = lazyWithRetry(() => import("./events/CipherGame"));
const TrueFalseGame = lazyWithRetry(() => import("./events/TrueFalseGame"));
const WhoAmIGame = lazyWithRetry(() => import("./events/WhoAmIGame"));
const MemoryMatchGame = lazyWithRetry(() => import("./events/MemoryMatchGame"));
const WordGuessGame = lazyWithRetry(() => import("./events/WordGuessGame"));
const BlackOrgRadarGame = lazyWithRetry(() => import("./events/BlackOrgRadarGame"));
const TimelineOrderGame = lazyWithRetry(() => import("./events/TimelineOrderGame"));
const SequenceMemoryGame = lazyWithRetry(() => import("./events/SequenceMemoryGame"));
const CrimeCaseGame = lazyWithRetry(() => import("./events/CrimeCaseGame"));
const AgasaSoccerGame = lazyWithRetry(() => import("./events/AgasaSoccerGame"));
const StunWatchGame = lazyWithRetry(() => import("./events/StunWatchGame"));
const VoiceBowtieGame = lazyWithRetry(() => import("./events/VoiceBowtieGame"));
const AgasaGadgets3DViewport = lazyWithRetry(() => import("./events/AgasaGadgets3DViewport"));

interface DetectiveQuizModalProps {
  open: boolean;
  onClose: () => void;
  questions: TriviaQuestion[];
  episode?: Episode | null;
  characters?: ConanCharacter[];
  imageLibrary?: ImageLibraryItem[];
  language: Language;
  phoneMode?: boolean;
  initialSection?: "games" | "gadgets" | "leaderboard";
}

type EventGameId =
  | "hub"
  | "quiz"
  | "cipher"
  | "whoami"
  | "memory"
  | "truefalse"
  | "word"
  | "radar"
  | "timeline"
  | "sequence"
  | "case"
  | "soccer"
  | "watch"
  | "bowtie";

type HubCategory = "all" | "gadgets" | "logic" | "characters" | "speed";

type QuizStage = "setup" | "playing" | "finished";
type QuizMode = "standard" | "blitz" | "survival";
type QuestionSourceFilter = "all" | "episodes" | "general";
type RoundLengthOption = 5 | 8 | 10 | "all";
type TimerSecondsOption = 0 | 15 | 20 | 30;

interface QuizPreferences {
  mode: QuizMode;
  difficulty: "all" | TriviaDifficulty;
  source: QuestionSourceFilter;
  roundLength: RoundLengthOption;
  timerSeconds: TimerSecondsOption;
  enableHints: boolean;
  showExplanation: boolean;
  autoAdvance: boolean;
}

interface ShuffledQuizItem {
  question: TriviaQuestion;
  options: Array<{ textAr: string; textEn: string; isCorrect: boolean }>;
  isEpisodeLinked: boolean;
}

interface AnsweredRecord {
  item: ShuffledQuizItem;
  selectedIdx: number | null;
  isCorrect: boolean;
  timedOut: boolean;
}

interface QuizStats {
  bestPct: number;
  quizzesCompleted: number;
}

const QUIZ_STATS_KEY = "conan_quiz_stats";
const QUIZ_PREFS_KEY = "conan_quiz_prefs_v2";
const SURVIVAL_MAX_LIVES = 3;

const DEFAULT_PREFS: QuizPreferences = {
  mode: "standard",
  difficulty: "all",
  source: "all",
  roundLength: 5,
  timerSeconds: 0,
  enableHints: true,
  showExplanation: true,
  autoAdvance: false,
};

function readQuizStats(): QuizStats {
  try {
    const raw = JSON.parse(localStorage.getItem(QUIZ_STATS_KEY) || "{}");
    return {
      bestPct: typeof raw.bestPct === "number" ? raw.bestPct : 0,
      quizzesCompleted: typeof raw.quizzesCompleted === "number" ? raw.quizzesCompleted : 0,
    };
  } catch {
    return { bestPct: 0, quizzesCompleted: 0 };
  }
}

function saveQuizStats(stats: QuizStats) {
  try {
    localStorage.setItem(QUIZ_STATS_KEY, JSON.stringify(stats));
  } catch {
    /* ignore storage errors */
  }
}

function readQuizPrefs(): QuizPreferences {
  try {
    const raw = JSON.parse(localStorage.getItem(QUIZ_PREFS_KEY) || "{}");
    const mode: QuizMode =
      raw.mode === "blitz" || raw.mode === "survival" ? raw.mode : "standard";
    const difficulty: "all" | TriviaDifficulty =
      raw.difficulty === "easy" || raw.difficulty === "medium" || raw.difficulty === "hard"
        ? raw.difficulty
        : "all";
    const source: QuestionSourceFilter =
      raw.source === "episodes" || raw.source === "general" ? raw.source : "all";
    const roundLength: RoundLengthOption =
      raw.roundLength === 5 ||
      raw.roundLength === 8 ||
      raw.roundLength === 10 ||
      raw.roundLength === "all"
        ? raw.roundLength
        : 5;
    const timerSeconds: TimerSecondsOption =
      raw.timerSeconds === 0 ||
      raw.timerSeconds === 15 ||
      raw.timerSeconds === 20 ||
      raw.timerSeconds === 30
        ? raw.timerSeconds
        : 0;
    return {
      mode,
      difficulty,
      source,
      roundLength,
      timerSeconds,
      enableHints: typeof raw.enableHints === "boolean" ? raw.enableHints : true,
      showExplanation: typeof raw.showExplanation === "boolean" ? raw.showExplanation : true,
      autoAdvance: typeof raw.autoAdvance === "boolean" ? raw.autoAdvance : false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function saveQuizPrefs(prefs: QuizPreferences) {
  try {
    localStorage.setItem(QUIZ_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore storage errors */
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function filterQuestionsByPrefs(
  pool: TriviaQuestion[],
  difficulty: "all" | TriviaDifficulty,
  source: QuestionSourceFilter,
  episodeId?: string
): TriviaQuestion[] {
  return pool.filter((q) => {
    if (!q.isActive || q.optionsAr.length < 2) return false;
    if (difficulty !== "all" && q.difficulty !== difficulty) return false;
    if (source === "episodes") {
      if (episodeId) return q.episodeId === episodeId;
      return Boolean(q.episodeId);
    }
    if (source === "general") {
      return !q.episodeId;
    }
    return true;
  });
}

function buildRandomizedRound(
  pool: TriviaQuestion[],
  episodeId: string | undefined,
  prefs: QuizPreferences
): ShuffledQuizItem[] {
  const filtered = filterQuestionsByPrefs(pool, prefs.difficulty, prefs.source, episodeId);
  const episodeSpecific = episodeId
    ? shuffleArray(filtered.filter((q) => q.episodeId === episodeId))
    : [];
  const remaining = shuffleArray(
    filtered.filter((q) => !episodeId || q.episodeId !== episodeId)
  );
  const ordered = [...episodeSpecific, ...remaining];
  const limit = prefs.roundLength === "all" ? ordered.length : prefs.roundLength;
  const selected = ordered.slice(0, limit);

  return selected.map((q) => {
    const pairs = q.optionsAr.map((textAr, idx) => ({
      textAr,
      textEn: q.optionsEn[idx] || textAr,
      isCorrect: idx === q.correctIndex,
    }));
    return {
      question: q,
      options: shuffleArray(pairs),
      isEpisodeLinked: Boolean(episodeId && q.episodeId === episodeId),
    };
  });
}

const GAME_CATALOG: Array<{
  id: Exclude<EventGameId, "hub">;
  category: Exclude<HubCategory, "all">;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  badgeAr: string;
  badgeEn: string;
  icon: typeof Brain;
  accent: string;
}> = [
  {
    id: "soccer",
    category: "gadgets",
    titleAr: "كرة أغاسا وحذاء القوة",
    titleEn: "Agasa Power-Kick Soccer",
    descAr: "صوّب بالكرة المطاطية وحذاء تعزيز القوة لإيقاف المجرمين بالارتداد الذكي",
    descEn: "Aim & charge Power-Kick Shoes to stop culprits with ricochet shots",
    badgeAr: "أداة أغاسا",
    badgeEn: "Gadget",
    icon: Zap,
    accent: "from-red-600/30 to-amber-950/40 border-red-500/45 text-amber-300",
  },
  {
    id: "watch",
    category: "gadgets",
    titleAr: "ساعة التخدير المخدرة",
    titleEn: "Stun-Gun Wristwatch",
    descAr: "افتح عدسة الساعة وتتبّع الهدف وأطلق إبرة التخدير بدقة عالية",
    descEn: "Open the watch sight, track targets & fire tranquilizer darts",
    badgeAr: "أداة أغاسا",
    badgeEn: "Gadget",
    icon: Watch,
    accent: "from-sky-600/30 to-blue-950/40 border-sky-400/45 text-sky-300",
  },
  {
    id: "bowtie",
    category: "gadgets",
    titleAr: "ربطة العنق المغيّرة للأصوات",
    titleEn: "Voice-Changing Bowtie",
    descAr: "اضبط التردد والنبرة الصوتية لمطابقة صوت الشخصية قبل كشف الجاني",
    descEn: "Match vocal frequency waves to mimic iconic Conan characters",
    badgeAr: "أداة أغاسا",
    badgeEn: "Gadget",
    icon: AudioLines,
    accent: "from-rose-600/30 to-rose-950/40 border-rose-400/45 text-rose-300",
  },
  {
    id: "case",
    category: "logic",
    titleAr: "قضية",
    titleEn: "Crime Case",
    descAr: "غرفة جريمة مغلقة فيها جثة ودلائل تفاعلية — حل القضية خلال 10 دقائق",
    descEn: "Interactive locked-room crime scene with corpse, clues & 10-min timer",
    badgeAr: "10 دقائق",
    badgeEn: "10 Min",
    icon: FileSearch,
    accent: "from-rose-600/30 to-red-950/40 border-rose-500/45 text-rose-300",
  },
  {
    id: "quiz",
    category: "logic",
    titleAr: "اختبار المحقق",
    titleEn: "Detective Quiz",
    descAr: "أسئلة استنتاج مخصصة بـ 3 أنماط ومؤقت وتلميح 50:50",
    descEn: "Custom trivia with 3 modes, timer & 50:50 lifeline",
    badgeAr: "مخصّص",
    badgeEn: "Custom",
    icon: Brain,
    accent: "from-red-600/25 to-red-950/30 border-red-500/35 text-red-400",
  },
  {
    id: "cipher",
    category: "logic",
    titleAr: "فك الشفرة السرية",
    titleEn: "Agasa's Safe Code",
    descAr: "اكسر رقم خزنة أغاسا عبر أدلة الألوان والاستنتاج المنطقي",
    descEn: "Crack the unique-digit vault code using color clues",
    badgeAr: "ألغاز",
    badgeEn: "Logic",
    icon: KeyRound,
    accent: "from-amber-600/25 to-amber-950/30 border-amber-500/35 text-amber-400",
  },
  {
    id: "whoami",
    category: "characters",
    titleAr: "من أنا؟ (الشخصيات)",
    titleEn: "Who Am I?",
    descAr: "خمّن الشخصية من الصورة المشوّشة وكشف الأدلة تدريجياً",
    descEn: "Guess the character from a blurred portrait & clues",
    badgeAr: "شخصيات",
    badgeEn: "Cast",
    icon: Users,
    accent: "from-sky-600/25 to-sky-950/30 border-sky-500/35 text-sky-400",
  },
  {
    id: "memory",
    category: "characters",
    titleAr: "ذاكرة الأدلة",
    titleEn: "Evidence Memory",
    descAr: "طابق بطاقات الشخصيات في أسرع وقت وبأقل عدد حركات",
    descEn: "Match character portrait pairs with lowest moves",
    badgeAr: "ذاكرة",
    badgeEn: "Memory",
    icon: Grid3X3,
    accent: "from-emerald-600/25 to-emerald-950/30 border-emerald-500/35 text-emerald-400",
  },
  {
    id: "truefalse",
    category: "speed",
    titleAr: "صحيح أم خطأ السريع",
    titleEn: "True or False Blitz",
    descAr: "افحص حقائق عالم كونان تحت ضغط المؤقت واجمع سلسلة إجابات",
    descEn: "Fact-check Conan lore rapidly against the clock",
    badgeAr: "سريع",
    badgeEn: "Fast",
    icon: Zap,
    accent: "from-orange-600/25 to-orange-950/30 border-orange-500/35 text-orange-400",
  },
  {
    id: "word",
    category: "logic",
    titleAr: "خمّن الكلمة السرية",
    titleEn: "Secret Word Guess",
    descAr: "اكتشف أسماء الشخصيات والأماكن والمنظمة حرفاً بحرف",
    descEn: "Deduce Conan names, gadgets & locations letter by letter",
    badgeAr: "كلمات",
    badgeEn: "Words",
    icon: Type,
    accent: "from-violet-600/25 to-violet-950/30 border-violet-500/35 text-violet-400",
  },
  {
    id: "radar",
    category: "speed",
    titleAr: "رادار المنظمة السوداء",
    titleEn: "Black Org Radar",
    descAr: "اختبار ردود فعل: اضغط على عناصر المنظمة وتجنب الحلفاء",
    descEn: "Reflex grid: tap Black Org threats, avoid allies",
    badgeAr: "رد فعل",
    badgeEn: "Reflex",
    icon: Crosshair,
    accent: "from-rose-600/25 to-rose-950/30 border-rose-500/35 text-rose-400",
  },
  {
    id: "timeline",
    category: "logic",
    titleAr: "ترتيب الأحداث الزمني",
    titleEn: "Timeline Order",
    descAr: "رتّب أحداث القصة والأفلام الأيقونية من الأقدم إلى الأحدث",
    descEn: "Sort iconic arcs & movies chronologically",
    badgeAr: "زمني",
    badgeEn: "Story",
    icon: ListOrdered,
    accent: "from-cyan-600/25 to-cyan-950/30 border-cyan-500/35 text-cyan-400",
  },
  {
    id: "sequence",
    category: "speed",
    titleAr: "شفرة أضواء أغاسا",
    titleEn: "Agasa Light Pattern",
    descAr: "تذكّر تسلسل الشارات المضيئة وكرره بدقة عبر مراحل متصاعدة",
    descEn: "Repeat the glowing signal sequence across rising levels",
    badgeAr: "تركيز",
    badgeEn: "Focus",
    icon: Lightbulb,
    accent: "from-yellow-600/25 to-yellow-950/30 border-yellow-500/35 text-yellow-400",
  },
];

export default function DetectiveQuizModal({
  open,
  onClose,
  questions,
  episode,
  characters = [],
  imageLibrary = [],
  language,
  phoneMode = false,
  initialSection = "games",
}: DetectiveQuizModalProps) {
  const isAr = language === "ar";
  const [activeGame, setActiveGame] = useState<EventGameId>(episode ? "quiz" : "hub");
  const [hubSection, setHubSection] = useState<"games" | "gadgets" | "leaderboard">(initialSection);
  const [hubCategory, setHubCategory] = useState<HubCategory>("all");
  const [hubStats, setHubStats] = useState<EventsHubStats>(() => readEventsHubStats());
  const [xpToast, setXpToast] = useState<string>("");
  const [leaderboard, setLeaderboard] = useState<CloudDetectiveLeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // Quiz States
  const [stage, setStage] = useState<QuizStage>("setup");
  const [prefs, setPrefs] = useState<QuizPreferences>(() => readQuizPrefs());
  const [roundItems, setRoundItems] = useState<ShuffledQuizItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number | null>(null);
  const [timedOutCurrent, setTimedOutCurrent] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [livesLeft, setLivesLeft] = useState(SURVIVAL_MAX_LIVES);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);
  const [hintsLeft, setHintsLeft] = useState(1);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [records, setRecords] = useState<AnsweredRecord[]>([]);
  const [showReview, setShowReview] = useState(false);
  const [stats, setStats] = useState<QuizStats>(() => readQuizStats());

  const autoAdvanceRef = useRef<number | null>(null);
  const xpToastRef = useRef<number | null>(null);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceRef.current !== null) {
      window.clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }
  }, []);

  const syncStatsAndRefreshLeaderboard = useCallback(
    async (explicitStats?: EventsHubStats, explicitQuizBestPct?: number) => {
      const currentStats = explicitStats ?? readEventsHubStats();
      const quizBest = explicitQuizBestPct ?? readQuizStats().bestPct;
      const uid = getVerifiedCloudUid();
      setLeaderboardLoading(true);
      try {
        if (uid) {
          const synced = await syncDetectiveLeaderboardToCloud({
            totalXp: currentStats.totalXp,
            gamesPlayed: currentStats.gamesPlayed,
            bestStreak: currentStats.bestStreak,
            casesSolved: currentStats.casesSolved,
            quizBestPct: quizBest,
          });
          if (synced) {
            const merged = mergeCloudEventsStats(synced);
            setHubStats(merged);
          }
        }
        const rows = await fetchDetectiveLeaderboard(25);
        setLeaderboard(rows);
      } catch {
        /* non-blocking offline/auth fallback */
      } finally {
        setLeaderboardLoading(false);
      }
    },
    []
  );

  const handleReward = useCallback(
    (gameId: Exclude<EventGameId, "hub">, xp: number, gameScore: number, bestStreak = 0) => {
      const updated = awardEventXp(gameId, xp, gameScore, bestStreak);
      setHubStats(updated);
      if (xp > 0) {
        setXpToast(`+${Math.round(xp)} XP`);
        if (xpToastRef.current !== null) window.clearTimeout(xpToastRef.current);
        xpToastRef.current = window.setTimeout(() => setXpToast(""), 2400);
      }
      const quizBest = Math.max(readQuizStats().bestPct, gameId === "quiz" ? Math.round(gameScore) : 0);
      void syncStatsAndRefreshLeaderboard(updated, quizBest);
    },
    [syncStatsAndRefreshLeaderboard]
  );

  // Notify shell to hide site rights footer + lock background scroll while open
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent("quiz-modal-visibility", { detail: true }));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.dispatchEvent(new CustomEvent("quiz-modal-visibility", { detail: false }));
      document.body.style.overflow = prevOverflow;
      clearAutoAdvance();
      if (xpToastRef.current !== null) window.clearTimeout(xpToastRef.current);
    };
  }, [open, clearAutoAdvance]);

  useEffect(() => {
    if (!open) return;
    const latestStats = readEventsHubStats();
    setHubStats(latestStats);
    setHubSection(initialSection);
    setActiveGame(episode ? "quiz" : "hub");
    setStage("setup");
    setShowReview(false);
    clearAutoAdvance();
    void syncStatsAndRefreshLeaderboard(latestStats, readQuizStats().bestPct);
  }, [open, episode?.id, initialSection, clearAutoAdvance, syncStatsAndRefreshLeaderboard]);

  const updatePref = useCallback(
    <K extends keyof QuizPreferences>(key: K, value: QuizPreferences[K]) => {
      setPrefs((prev) => {
        const next: QuizPreferences = { ...prev, [key]: value };
        if (key === "mode" && value === "blitz" && prev.timerSeconds === 0) {
          next.timerSeconds = 20;
        }
        saveQuizPrefs(next);
        return next;
      });
    },
    []
  );

  const effectiveTimerSeconds = useMemo(() => {
    if (prefs.mode === "blitz") return prefs.timerSeconds > 0 ? prefs.timerSeconds : 20;
    return prefs.timerSeconds;
  }, [prefs.mode, prefs.timerSeconds]);

  const matchingPoolCount = useMemo(
    () => filterQuestionsByPrefs(questions, prefs.difficulty, prefs.source, episode?.id).length,
    [questions, prefs.difficulty, prefs.source, episode?.id]
  );

  const activeEpisodeCount = useMemo(() => {
    if (!episode?.id) return 0;
    return questions.filter((q) => q.isActive && q.episodeId === episode.id).length;
  }, [questions, episode?.id]);

  const finalizeRound = useCallback(
    (finalScore: number, totalQuestions: number, roundBestStreak: number) => {
      clearAutoAdvance();
      playDeductionChord();
      const pct = totalQuestions > 0 ? Math.round((finalScore / totalQuestions) * 100) : 0;
      const updatedStats: QuizStats = {
        bestPct: Math.max(stats.bestPct, pct),
        quizzesCompleted: stats.quizzesCompleted + 1,
      };
      setStats(updatedStats);
      saveQuizStats(updatedStats);
      handleReward("quiz", Math.max(15, finalScore * 14 + roundBestStreak * 4), pct, roundBestStreak);

      const uid = getVerifiedCloudUid();
      if (uid) {
        void updateUserPreferencesInCloud(uid, {
          quizBestPct: updatedStats.bestPct,
          quizzesCompleted: updatedStats.quizzesCompleted,
        }).catch(() => {
          /* non-blocking cloud quiz stats sync */
        });
      }
      setStage("finished");
    },
    [clearAutoAdvance, handleReward, stats.bestPct, stats.quizzesCompleted]
  );

  const startRound = useCallback(
    (overridePrefs: QuizPreferences = prefs) => {
      clearAutoAdvance();
      const nextItems = buildRandomizedRound(questions, episode?.id, overridePrefs);
      const nextTimer =
        overridePrefs.mode === "blitz"
          ? overridePrefs.timerSeconds > 0
            ? overridePrefs.timerSeconds
            : 20
          : overridePrefs.timerSeconds;
      setRoundItems(nextItems);
      setCurrentIndex(0);
      setSelectedOptionIdx(null);
      setTimedOutCurrent(false);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setLivesLeft(SURVIVAL_MAX_LIVES);
      setEliminatedIndices([]);
      setHintsLeft(nextItems.length >= 7 ? 2 : 1);
      setTimeLeft(nextTimer);
      setRecords([]);
      setShowReview(false);
      setStage("playing");
    },
    [clearAutoAdvance, episode?.id, prefs, questions]
  );

  const currentItem = roundItems[currentIndex];
  const hasAnswered = selectedOptionIdx !== null || timedOutCurrent;
  const isCurrentCorrect =
    selectedOptionIdx !== null && Boolean(currentItem?.options[selectedOptionIdx]?.isCorrect);

  const handleNext = useCallback(() => {
    clearAutoAdvance();
    const outOfLives = prefs.mode === "survival" && livesLeft <= 0;
    if (outOfLives || currentIndex + 1 >= roundItems.length) {
      finalizeRound(score, outOfLives ? records.length : roundItems.length, maxStreak);
      return;
    }
    playConanChime();
    setCurrentIndex((prev) => prev + 1);
    setSelectedOptionIdx(null);
    setTimedOutCurrent(false);
    setEliminatedIndices([]);
    setTimeLeft(effectiveTimerSeconds);
  }, [
    clearAutoAdvance,
    currentIndex,
    effectiveTimerSeconds,
    finalizeRound,
    livesLeft,
    maxStreak,
    prefs.mode,
    records.length,
    roundItems.length,
    score,
  ]);

  const registerAnswer = useCallback(
    (idx: number | null, timedOut: boolean) => {
      if (!currentItem || hasAnswered) return;
      clearAutoAdvance();
      const chosen = idx !== null ? currentItem.options[idx] : undefined;
      const correct = Boolean(chosen?.isCorrect);

      if (idx !== null) setSelectedOptionIdx(idx);
      if (timedOut) setTimedOutCurrent(true);

      const nextScore = correct ? score + 1 : score;
      const nextStreak = correct ? streak + 1 : 0;
      const nextMaxStreak = Math.max(maxStreak, nextStreak);
      const nextLives =
        !correct && prefs.mode === "survival" ? Math.max(0, livesLeft - 1) : livesLeft;

      if (correct) {
        playSuccessBell();
        setScore(nextScore);
        setStreak(nextStreak);
        setMaxStreak(nextMaxStreak);
      } else {
        playWrongTone();
        setStreak(0);
        if (prefs.mode === "survival") setLivesLeft(nextLives);
      }

      const nextRecords: AnsweredRecord[] = [
        ...records,
        { item: currentItem, selectedIdx: idx, isCorrect: correct, timedOut },
      ];
      setRecords(nextRecords);

      if (prefs.autoAdvance) {
        const delayMs = prefs.showExplanation ? 1750 : 900;
        autoAdvanceRef.current = window.setTimeout(() => {
          const ended =
            (prefs.mode === "survival" && nextLives <= 0) ||
            currentIndex + 1 >= roundItems.length;
          if (ended) {
            finalizeRound(
              nextScore,
              prefs.mode === "survival" && nextLives <= 0
                ? nextRecords.length
                : roundItems.length,
              nextMaxStreak
            );
          } else {
            playConanChime();
            setCurrentIndex((prev) => prev + 1);
            setSelectedOptionIdx(null);
            setTimedOutCurrent(false);
            setEliminatedIndices([]);
            setTimeLeft(effectiveTimerSeconds);
          }
        }, delayMs);
      }
    },
    [
      clearAutoAdvance,
      currentIndex,
      currentItem,
      effectiveTimerSeconds,
      finalizeRound,
      hasAnswered,
      livesLeft,
      maxStreak,
      prefs.autoAdvance,
      prefs.mode,
      prefs.showExplanation,
      records,
      roundItems.length,
      score,
      streak,
    ]
  );

  // Countdown timer effect while actively playing Quiz
  useEffect(() => {
    if (
      !open ||
      activeGame !== "quiz" ||
      stage !== "playing" ||
      hasAnswered ||
      effectiveTimerSeconds <= 0 ||
      !currentItem
    ) {
      return;
    }
    if (timeLeft <= 0) {
      registerAnswer(null, true);
      return;
    }
    const timer = window.setTimeout(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, activeGame, stage, hasAnswered, effectiveTimerSeconds, timeLeft, currentItem, registerAnswer]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (activeGame !== "quiz" || stage !== "playing" || !currentItem) return;
      if (!hasAnswered) {
        const num = Number(e.key);
        if (num >= 1 && num <= currentItem.options.length) {
          const targetIdx = num - 1;
          if (!eliminatedIndices.includes(targetIdx)) registerAnswer(targetIdx, false);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, activeGame, stage, currentItem, hasAnswered, eliminatedIndices, registerAnswer, handleNext]);

  const handleUseHint = () => {
    if (!currentItem || hasAnswered || hintsLeft <= 0 || eliminatedIndices.length > 0) return;
    const wrongIndices = currentItem.options
      .map((opt, idx) => (!opt.isCorrect ? idx : -1))
      .filter((idx) => idx !== -1);
    const toHide = shuffleArray(wrongIndices).slice(0, Math.max(1, Math.min(2, wrongIndices.length - 1)));
    if (toHide.length === 0) return;
    playConanChime();
    setEliminatedIndices(toHide);
    setHintsLeft((prev) => Math.max(0, prev - 1));
  };

  if (!open || typeof document === "undefined") return null;

  const rankInfo = getDetectiveHubRank(hubStats.totalXp, isAr);
  const currentGameMeta = GAME_CATALOG.find((g) => g.id === activeGame);
  const filteredCatalog =
    hubCategory === "all"
      ? GAME_CATALOG
      : GAME_CATALOG.filter((g) => g.category === hubCategory);

  const totalAnsweredOrRound =
    prefs.mode === "survival" && livesLeft <= 0 && records.length > 0
      ? records.length
      : roundItems.length;
  const accuracyPct =
    totalAnsweredOrRound > 0 ? Math.round((score / totalAnsweredOrRound) * 100) : 0;

  const getRankInfo = (pct: number) => {
    if (pct >= 90)
      return {
        label: t(language, "quizRankShinichi"),
        color: "text-amber-300",
        border: "border-amber-500/40 bg-amber-500/15",
      };
    if (pct >= 75)
      return {
        label: t(language, "quizRankHeiji"),
        color: "text-emerald-300",
        border: "border-emerald-500/40 bg-emerald-500/15",
      };
    if (pct >= 55)
      return {
        label: t(language, "quizRankMegure"),
        color: "text-sky-300",
        border: "border-sky-500/40 bg-sky-500/15",
      };
    if (pct >= 30)
      return {
        label: t(language, "quizRankJunior"),
        color: "text-slate-200",
        border: "border-white/20 bg-white/10",
      };
    return {
      label: t(language, "quizRankKogoro"),
      color: "text-red-300",
      border: "border-red-500/40 bg-red-500/15",
    };
  };

  const getDifficultyBadge = (diff: TriviaDifficulty) => {
    if (diff === "easy")
      return {
        label: t(language, "quizDifficultyEasy"),
        cls: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
      };
    if (diff === "hard")
      return {
        label: t(language, "quizDifficultyHard"),
        cls: "bg-red-500/15 border-red-500/35 text-red-300",
      };
    return {
      label: t(language, "quizDifficultyMedium"),
      cls: "bg-amber-500/15 border-amber-500/35 text-amber-300",
    };
  };

  const modeLabel = (mode: QuizMode) => {
    if (mode === "blitz") return isAr ? "تحدي السرعة" : "Speed Blitz";
    if (mode === "survival") return isAr ? "البقاء الاحترافي" : "Pro Survival";
    return isAr ? "التحقيق الكلاسيكي" : "Classic Case";
  };

  const optionLetters = ["A", "B", "C", "D", "E", "F"];
  const timerRatio =
    effectiveTimerSeconds > 0
      ? Math.max(0, Math.min(100, (timeLeft / effectiveTimerSeconds) * 100))
      : 100;
  const timerBarColor =
    timeLeft <= 5 ? "bg-red-500" : timeLeft <= 10 ? "bg-amber-400" : "bg-emerald-400";

  const openGame = (id: Exclude<EventGameId, "hub">) => {
    playConanChime();
    setActiveGame(id);
    if (id === "quiz") {
      setStage("setup");
      setShowReview(false);
    }
  };

  const backToHub = () => {
    clearAutoAdvance();
    playConanChime();
    setActiveGame("hub");
    setHubStats(readEventsHubStats());
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[200] flex bg-[#05070C]/92 backdrop-blur-lg ${
        phoneMode
          ? "items-end justify-center p-0"
          : "items-end sm:items-center justify-center p-0 sm:p-5"
      }`}
      onClick={onClose}
      dir={isAr ? "rtl" : "ltr"}
    >
      <div
        className={`w-full bg-[#0B0F18] border border-white/15 shadow-2xl overflow-hidden flex flex-col relative ${
          phoneMode
            ? "md:max-w-[440px] max-h-[94dvh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
            : activeGame === "hub" || activeGame === "case"
            ? "sm:max-w-4xl max-h-[92vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
            : "sm:max-w-2xl max-h-[94dvh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {xpToast && (
          <div className="absolute top-16 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-amber-500 text-slate-950 font-mono text-xs font-extrabold shadow-lg pointer-events-none">
            {xpToast}
          </div>
        )}

        {phoneMode && (
          <div className="pt-2.5 pb-1 bg-[#0D121D] flex justify-center shrink-0">
            <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
          </div>
        )}

        {/* Unified Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0D121D] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {activeGame !== "hub" && (
              <button
                type="button"
                onClick={backToHub}
                aria-label={isAr ? "العودة لصالة الألعاب" : "Back to Games Hub"}
                title={isAr ? "العودة لصالة الألعاب" : "Back to Games Hub"}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 inline-flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              </button>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-red-400">
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span>
                  {activeGame === "hub"
                    ? isAr
                      ? "صالة فعاليات وألعاب المتحري"
                      : "Detective Events & Arcade"
                    : isAr
                    ? "فعالية نشطة"
                    : "Active Event"}
                </span>
                {activeGame === "quiz" && activeEpisodeCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px]">
                    <Sparkles className="w-3 h-3" />
                    <span>{t(language, "quizEpisodeBadge")}</span>
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white truncate mt-0.5">
                {activeGame === "hub"
                  ? hubSection === "gadgets"
                    ? isAr
                      ? "مختبر أدوات التحري · اختراعات الدكتور أغاسا"
                      : "Detective Gadgets · Dr. Agasa's Lab"
                    : isAr
                    ? `${GAME_CATALOG.length} لعبة وتحدي ممتع في عالم كونان`
                    : `${GAME_CATALOG.length} Detective Conan Mini-Games`
                  : isAr
                  ? currentGameMeta?.titleAr || t(language, "detectiveQuiz")
                  : currentGameMeta?.titleEn || t(language, "detectiveQuiz")}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeGame === "quiz" && stage === "playing" && (
              <button
                type="button"
                data-sfx="tab"
                onClick={() => {
                  clearAutoAdvance();
                  setStage("setup");
                }}
                aria-label={isAr ? "تخصيص الفعالية" : "Customize Event"}
                title={isAr ? "تخصيص الفعالية" : "Customize Event"}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t(language, "close")}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ============= HUB LOBBY (10 GAMES + GLOBAL LEADERBOARD) ============= */}
        {activeGame === "hub" && (() => {
          const verifiedUid = getVerifiedCloudUid();
          return (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Player XP & Rank Card */}
            <div className="rounded-2xl bg-gradient-to-br from-[#0F1627] to-[#080B12] border border-white/12 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {isAr ? "رتبة المتحري الحالية" : "Detective Rank"}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                          verifiedUid
                            ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                            : "bg-white/5 border-white/10 text-slate-400"
                        }`}
                      >
                        <Cloud className="w-3 h-3 shrink-0" />
                        <span>
                          {verifiedUid
                            ? isAr
                              ? "متزامن سحابياً"
                              : "Cloud Synced"
                            : isAr
                            ? "حفظ محلي"
                            : "Local Only"}
                        </span>
                      </span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-white truncate mt-0.5">
                      {rankInfo.title}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <div className="text-center">
                    <div className="text-amber-300 font-extrabold text-sm">{hubStats.totalXp}</div>
                    <div className="text-[10px] text-slate-400">XP</div>
                  </div>
                  <div className="text-center">
                    <div className="text-rose-300 font-bold text-sm">{hubStats.casesSolved}</div>
                    <div className="text-[10px] text-slate-400">{isAr ? "قضية" : "Cases"}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-white font-bold text-sm">{hubStats.gamesPlayed}</div>
                    <div className="text-[10px] text-slate-400">{isAr ? "جولة" : "Played"}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-emerald-400 font-bold text-sm">{hubStats.bestStreak}</div>
                    <div className="text-[10px] text-slate-400">{isAr ? "سلسلة" : "Streak"}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${rankInfo.progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                  <span>{rankInfo.progressPct}%</span>
                  <span>
                    {hubStats.totalXp} / {rankInfo.nextXp} XP
                  </span>
                </div>
              </div>
            </div>

            {/* Hub Section Switcher: Games vs Detective Gadgets vs Global Leaderboard */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#07090E] border border-white/10">
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setHubSection("games")}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  hubSection === "games"
                    ? "bg-red-600 text-white shadow"
                    : "text-slate-300 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{isAr ? `الفعاليات (${GAME_CATALOG.length})` : `Events (${GAME_CATALOG.length})`}</span>
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setHubSection("gadgets")}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  hubSection === "gadgets"
                    ? "bg-sky-600 text-white shadow"
                    : "text-slate-300 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                <Wrench className="w-4 h-4 shrink-0" />
                <span className="truncate">{isAr ? "أدوات التحري" : "Gadgets Lab"}</span>
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => {
                  setHubSection("leaderboard");
                  void syncStatsAndRefreshLeaderboard();
                }}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  hubSection === "leaderboard"
                    ? "bg-amber-600 text-white shadow"
                    : "text-slate-300 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                <Crown className="w-4 h-4 shrink-0" />
                <span className="truncate">{isAr ? "المتصدرون" : "Leaderboard"}</span>
              </button>
            </div>

            {hubSection === "gadgets" ? (
              <div className="space-y-4">
                {/* Interactive 3D Watch & Bowtie Workbench */}
                <Suspense
                  fallback={
                    <div className="h-[330px] sm:h-[390px] rounded-2xl bg-[#050811] border border-sky-400/25 flex items-center justify-center">
                      <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                    </div>
                  }
                >
                  <AgasaGadgets3DViewport
                    language={language}
                    initialFocus="both"
                    onSelectGame={(gameId) => openGame(gameId)}
                  />
                </Suspense>

                <div className="rounded-2xl bg-gradient-to-br from-sky-950/35 via-[#090E18] to-[#07090E] border border-sky-400/25 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-white">
                      {isAr ? "حقيبة أدوات الدكتور هيروشي أغاسا" : "Dr. Hiroshi Agasa's Gadget Arsenal"}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {isAr
                        ? "جرّب أشهر اختراعات كونان التفاعلية واجمع نقاط XP لترقية رتبتك في لوحة المتصدرين."
                        : "Play interactive mini-games powered by Conan's signature inventions and earn XP."}
                    </p>
                  </div>
                </div>

                {/* Playable Core Gadgets */}
                <div className={`grid gap-3 ${phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}>
                  {(
                    [
                      {
                        id: "soccer",
                        titleAr: "حزام الكرة الخارقة + حذاء القوة",
                        titleEn: "Power-Kick Shoes & Soccer Belt",
                        specAr: "ارتداد الجدران ×2 · شحن قوة الركلة",
                        specEn: "Bank-shot x2 · Variable Kick Power",
                        descAr: "أوقف المجرمين الهاربين بركلات كهربائية ارتدادية دون إصابة الحلفاء.",
                        descEn: "Launch super-charged soccer shots off alley walls to stop culprits.",
                        icon: Zap,
                        accent: "from-red-600/25 to-amber-950/35 border-red-400/45 text-amber-300",
                        btnClass: "bg-red-600 hover:bg-red-500",
                      },
                      {
                        id: "watch",
                        titleAr: "ساعة اليد المخدرة",
                        titleEn: "Stun-Gun Wristwatch",
                        specAr: "عدسة ليزر · إبر تخدير صامتة",
                        specEn: "Laser Sight · Tranquilizer Darts",
                        descAr: "افتح غطاء الساعة وصوّب على نقطة التخدير الذهبية لتنويم الهدف.",
                        descEn: "Flip open the watch glass and land precision sleep shots.",
                        icon: Watch,
                        accent: "from-sky-600/25 to-blue-950/35 border-sky-400/45 text-sky-300",
                        btnClass: "bg-sky-600 hover:bg-sky-500",
                      },
                      {
                        id: "bowtie",
                        titleAr: "ربطة العنق المغيّرة للأصوات",
                        titleEn: "Voice-Changing Bowtie",
                        specAr: "موجة صوتية حية · 5 أصوات أيقونية",
                        specEn: "Live Oscilloscope · 5 Character Voices",
                        descAr: "اضبط التردد والنبرة لتقليد صوت كوغورو أو سينشي أو أغاسا بنسبة تطابق عالية.",
                        descEn: "Tune Hz dial & resonance band to match Kogoro or Shinichi's wave.",
                        icon: AudioLines,
                        accent: "from-rose-600/25 to-rose-950/35 border-rose-400/45 text-rose-300",
                        btnClass: "bg-rose-600 hover:bg-rose-500",
                      },
                    ] as const
                  ).map((tool) => {
                    const Icon = tool.icon;
                    const best = hubStats.gameBest[tool.id];
                    return (
                      <div
                        key={tool.id}
                        className="rounded-2xl bg-[#07090E] border border-white/12 p-4 flex flex-col justify-between gap-3.5"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className={`w-11 h-11 rounded-xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${tool.accent}`}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="text-[11px] font-mono text-amber-300 tabular-nums">
                              {typeof best === "number" && best > 0
                                ? `${isAr ? "أفضل:" : "Best:"} ${best}`
                                : isAr
                                ? "جاهزة للتجربة"
                                : "Ready"}
                            </span>
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-white">
                              {isAr ? tool.titleAr : tool.titleEn}
                            </h4>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {isAr ? tool.specAr : tool.specEn}
                            </div>
                            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                              {isAr ? tool.descAr : tool.descEn}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          data-sfx="deduction"
                          onClick={() => openGame(tool.id)}
                          className={`w-full min-h-[42px] px-4 rounded-xl ${tool.btnClass} text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer`}
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{isAr ? "العب بهذه الأداة" : "Play with Gadget"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Complementary Field Gadgets linked to Arcade Training */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-300">
                    {isAr ? "أدوات ميدانية مساندة وتدريبات مرتبطة" : "Field Gadgets & Linked Drills"}
                  </div>
                  <div className={`grid gap-2.5 ${phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}>
                    {(
                      [
                        {
                          targetGame: "radar" as const,
                          titleAr: "نظارة التتبع الجنائية",
                          titleEn: "Criminal Tracking Glasses",
                          subAr: "تتبّع إشارات المنظمة السوداء على الرادار",
                          subEn: "Track Black Org signals on the live radar",
                          icon: Glasses,
                        },
                        {
                          targetGame: "sequence" as const,
                          titleAr: "شارة المتحرين الصغار",
                          titleEn: "Detective Boys Badge",
                          subAr: "تدريب إشارات الشفرة الضوئية اللاسلكية",
                          subEn: "Wireless signal light sequence training",
                          icon: Radio,
                        },
                        {
                          targetGame: "case" as const,
                          titleAr: "ساعة الكشاف ومسرح الجريمة",
                          titleEn: "Flashlight & Crime Scene Kit",
                          subAr: "افحص غرفة الجريمة واجمع الدلائل في 10 دقائق",
                          subEn: "Inspect locked crime scene in 10 minutes",
                          icon: FileSearch,
                        },
                      ] as const
                    ).map((extra) => {
                      const Icon = extra.icon;
                      return (
                        <button
                          key={extra.titleEn}
                          type="button"
                          onClick={() => openGame(extra.targetGame)}
                          className="text-start rounded-xl bg-[#07090E] hover:bg-white/[0.04] border border-white/10 hover:border-sky-400/40 p-3 flex items-center gap-3 transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 text-sky-300 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">
                              {isAr ? extra.titleAr : extra.titleEn}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {isAr ? extra.subAr : extra.subEn}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : hubSection === "games" ? (
              <>
                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
                  {(
                    [
                      { key: "all", label: isAr ? `الكل (${GAME_CATALOG.length})` : `All (${GAME_CATALOG.length})` },
                      { key: "gadgets", label: isAr ? "أدوات أغاسا" : "Agasa Gadgets" },
                      { key: "logic", label: isAr ? "ذكاء وألغاز" : "Logic & Puzzles" },
                      { key: "characters", label: isAr ? "شخصيات وذاكرة" : "Cast & Memory" },
                      { key: "speed", label: isAr ? "سرعة ورد فعل" : "Speed & Reflex" },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setHubCategory(cat.key)}
                      className={`px-3.5 min-h-[38px] rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hubCategory === cat.key
                          ? "bg-red-600 border-red-400/60 text-white"
                          : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Games Grid */}
                <div
                  className={`grid gap-3 ${
                    phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                  }`}
                >
                  {filteredCatalog.map((game) => {
                    const Icon = game.icon;
                    const best = hubStats.gameBest[game.id];
                    return (
                      <button
                        key={game.id}
                        type="button"
                        onClick={() => openGame(game.id)}
                        className="group text-start rounded-2xl bg-[#07090E] hover:bg-white/[0.04] border border-white/10 hover:border-red-500/45 p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer active:scale-[0.99]"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className={`w-11 h-11 rounded-xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${game.accent}`}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-bold text-slate-300">
                              {isAr ? game.badgeAr : game.badgeEn}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-sm font-bold text-white group-hover:text-red-300 transition-colors">
                              {isAr ? game.titleAr : game.titleEn}
                            </h3>
                            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                              {isAr ? game.descAr : game.descEn}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-white/[0.07] flex items-center justify-between text-[11px]">
                          <span className="font-mono text-amber-300 tabular-nums">
                            {typeof best === "number" && best > 0
                              ? `${isAr ? "أفضل:" : "Best:"} ${best}${game.id === "quiz" ? "%" : ""}`
                              : isAr
                              ? "جديدة · العب الآن"
                              : "New · Play"}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-red-400 group-hover:text-red-300">
                            <span>{isAr ? "ابدأ" : "Play"}</span>
                            {isAr ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {isAr ? "أفضل المحققين على مستوى المنصة" : "Top Detectives Across the Platform"}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {verifiedUid
                        ? isAr
                          ? "تتم مزامنة نقاط XP والقضايا المحلولة تلقائياً مع حسابك."
                          : "Your XP and solved cases sync automatically to your account."
                        : isAr
                        ? "سجّل دخولك بحساب Google من الأعلى لمزامنة نقاطك والظهور في الترتيب العالمي."
                        : "Sign in with Google from the header to sync your XP and join the global board."}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={leaderboardLoading}
                    onClick={() => void syncStatsAndRefreshLeaderboard()}
                    className="min-h-[36px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${leaderboardLoading ? "animate-spin" : ""}`} />
                    <span>{isAr ? "تحديث" : "Refresh"}</span>
                  </button>
                </div>

                {leaderboardLoading && leaderboard.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                    <div className="w-7 h-7 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                    <span>{isAr ? "جاري تحميل لوحة المتصدرين..." : "Loading global leaderboard..."}</span>
                  </div>
                ) : leaderboard.length === 0 ? (
                  <div className="rounded-2xl bg-[#07090E] border border-white/10 p-8 text-center space-y-2">
                    <Crown className="w-8 h-8 text-amber-400/70 mx-auto" />
                    <p className="text-sm font-bold text-white">
                      {isAr ? "لوحة المتصدرين بانتظار أول محقق!" : "Be the first detective on the board!"}
                    </p>
                    <p className="text-xs text-slate-400">
                      {isAr
                        ? "حل قضية أو أكمل فعالية بحساب Google المسجل ليظهر اسمك في الصدارة."
                        : "Solve a crime case or finish an event while signed in to claim Rank #1."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {leaderboard.map((entry, idx) => {
                      const rankNum = idx + 1;
                      const isMe = Boolean(verifiedUid && entry.uid === verifiedUid);
                      const entryRank = getDetectiveHubRank(entry.totalXp, isAr);
                      const medalClass =
                        rankNum === 1
                          ? "bg-amber-500/20 border-amber-400/60 text-amber-300"
                          : rankNum === 2
                          ? "bg-slate-300/20 border-slate-300/50 text-slate-200"
                          : rankNum === 3
                          ? "bg-orange-500/20 border-orange-400/50 text-orange-300"
                          : "bg-white/5 border-white/10 text-slate-400";

                      return (
                        <div
                          key={entry.uid}
                          className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                            isMe
                              ? "bg-red-600/12 border-red-500/45 shadow-sm"
                              : "bg-[#07090E] border-white/10"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              className={`w-8 h-8 rounded-lg border font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${medalClass}`}
                            >
                              {rankNum <= 3 ? <Crown className="w-4 h-4" /> : `#${rankNum}`}
                            </div>
                            {entry.photoURL ? (
                              <img
                                src={entry.photoURL}
                                alt={entry.displayName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 shrink-0">
                                <UserIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span dir="auto" className="text-xs sm:text-sm font-bold text-white truncate">
                                  {entry.displayName}
                                </span>
                                {isMe && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold shrink-0">
                                    {isAr ? "أنت" : "YOU"}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                {entryRank.title}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 sm:gap-4 text-xs font-mono tabular-nums shrink-0">
                            <div className="text-center hidden sm:block">
                              <div className="text-rose-300 font-bold">{entry.casesSolved}</div>
                              <div className="text-[9px] text-slate-500">{isAr ? "قضية" : "Cases"}</div>
                            </div>
                            <div className="text-center hidden sm:block">
                              <div className="text-emerald-300 font-bold">{entry.bestStreak}</div>
                              <div className="text-[9px] text-slate-500">{isAr ? "سلسلة" : "Streak"}</div>
                            </div>
                            <div className="text-end">
                              <div className="text-amber-300 font-extrabold text-sm">{entry.totalXp}</div>
                              <div className="text-[9px] text-slate-500">XP</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })()}

        {/* ============= LAZY MINI-GAMES ============= */}
        {activeGame !== "hub" && activeGame !== "quiz" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense
              fallback={
                <div className="py-16 flex items-center justify-center">
                  <div className="w-8 h-8 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              {activeGame === "cipher" && (
                <CipherGame
                  language={language}
                  phoneMode={phoneMode}
                  onComplete={(xp, sc, st) => handleReward("cipher", xp, sc, st)}
                />
              )}
              {activeGame === "whoami" && (
                <WhoAmIGame
                  language={language}
                  characters={characters}
                  imageLibrary={imageLibrary}
                  onComplete={(xp, sc, st) => handleReward("whoami", xp, sc, st)}
                />
              )}
              {activeGame === "memory" && (
                <MemoryMatchGame
                  language={language}
                  characters={characters}
                  imageLibrary={imageLibrary}
                  phoneMode={phoneMode}
                  onComplete={(xp, sc, st) => handleReward("memory", xp, sc, st)}
                />
              )}
              {activeGame === "truefalse" && (
                <TrueFalseGame
                  language={language}
                  onComplete={(xp, sc, st) => handleReward("truefalse", xp, sc, st)}
                />
              )}
              {activeGame === "word" && (
                <WordGuessGame
                  language={language}
                  onComplete={(xp, sc, st) => handleReward("word", xp, sc, st)}
                />
              )}
              {activeGame === "radar" && (
                <BlackOrgRadarGame
                  language={language}
                  onComplete={(xp, sc, st) => handleReward("radar", xp, sc, st)}
                />
              )}
              {activeGame === "timeline" && (
                <TimelineOrderGame
                  language={language}
                  onComplete={(xp, sc, st) => handleReward("timeline", xp, sc, st)}
                />
              )}
              {activeGame === "sequence" && (
                <SequenceMemoryGame
                  language={language}
                  onComplete={(xp, sc, st) => handleReward("sequence", xp, sc, st)}
                />
              )}
              {activeGame === "case" && (
                <CrimeCaseGame
                  language={language}
                  phoneMode={phoneMode}
                  onComplete={(xp, sc, st) => handleReward("case", xp, sc, st)}
                />
              )}
              {activeGame === "soccer" && (
                <AgasaSoccerGame
                  language={language}
                  phoneMode={phoneMode}
                  onComplete={(xp, sc, st) => handleReward("soccer", xp, sc, st)}
                />
              )}
              {activeGame === "watch" && (
                <StunWatchGame
                  language={language}
                  phoneMode={phoneMode}
                  onComplete={(xp, sc, st) => handleReward("watch", xp, sc, st)}
                />
              )}
              {activeGame === "bowtie" && (
                <VoiceBowtieGame
                  language={language}
                  onComplete={(xp, sc, st) => handleReward("bowtie", xp, sc, st)}
                />
              )}
            </Suspense>
          </div>
        )}

        {/* ============= QUIZ GAME (FULL CUSTOMIZABLE ENGINE) ============= */}
        {activeGame === "quiz" && stage === "setup" && (
          <>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#07090E] border border-white/10 px-3 py-2.5 text-center">
                  <span className="text-[11px] text-slate-400 block">
                    {t(language, "quizBestScore")}
                  </span>
                  <span className="text-base font-bold font-mono text-amber-400 tabular-nums">
                    {stats.bestPct}%
                  </span>
                </div>
                <div className="rounded-xl bg-[#07090E] border border-white/10 px-3 py-2.5 text-center">
                  <span className="text-[11px] text-slate-400 block">
                    {t(language, "quizCompletedCount")}
                  </span>
                  <span className="text-base font-bold font-mono text-white tabular-nums">
                    {stats.quizzesCompleted}
                  </span>
                </div>
                <div className="rounded-xl bg-[#07090E] border border-white/10 px-3 py-2.5 text-center">
                  <span className="text-[11px] text-slate-400 block">
                    {isAr ? "أسئلة مطابقة" : "Matched"}
                  </span>
                  <span className="text-base font-bold font-mono text-emerald-400 tabular-nums">
                    {matchingPoolCount}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-red-400" />
                  <span>{isAr ? "اختر نمط الفعالية" : "Challenge Mode"}</span>
                </label>
                <div className={`grid gap-2.5 ${phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}>
                  {(
                    [
                      {
                        key: "standard" as QuizMode,
                        icon: Shield,
                        title: isAr ? "التحقيق الكلاسيكي" : "Classic Case",
                        desc: isAr ? "جولة متوازنة مع الشرح والتلميحات" : "Balanced round with clues & hints",
                        accent: "border-red-500/60 bg-red-600/12 text-red-300",
                      },
                      {
                        key: "blitz" as QuizMode,
                        icon: Zap,
                        title: isAr ? "تحدي السرعة" : "Speed Blitz",
                        desc: isAr ? "مؤقت تنازلي لكل سؤال لرفع الحماس" : "Countdown timer per question",
                        accent: "border-amber-500/60 bg-amber-500/12 text-amber-300",
                      },
                      {
                        key: "survival" as QuizMode,
                        icon: Heart,
                        title: isAr ? "البقاء الاحترافي" : "Pro Survival",
                        desc: isAr ? "3 أرواح فقط — الخطأ يُنقص روحاً" : "3 lives only — every mistake counts",
                        accent: "border-emerald-500/60 bg-emerald-500/12 text-emerald-300",
                      },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = prefs.mode === mode.key;
                    return (
                      <button
                        key={mode.key}
                        type="button"
                        data-sfx="tab"
                        onClick={() => updatePref("mode", mode.key)}
                        className={`text-start p-3 rounded-xl border transition-all cursor-pointer flex ${
                          phoneMode ? "items-center gap-3" : "flex-col items-start gap-1.5"
                        } ${
                          active
                            ? mode.accent
                            : "bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white">{mode.title}</div>
                          <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                            {mode.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`grid gap-4 ${phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 block">
                    {isAr ? "مستوى الصعوبة" : "Difficulty Level"}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { key: "all", label: isAr ? "الكل" : "All" },
                        { key: "easy", label: t(language, "quizDifficultyEasy") },
                        { key: "medium", label: t(language, "quizDifficultyMedium") },
                        { key: "hard", label: t(language, "quizDifficultyHard") },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        data-sfx="tab"
                        onClick={() => updatePref("difficulty", d.key)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          prefs.difficulty === d.key
                            ? "bg-red-600 border-red-400/60 text-white"
                            : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 block">
                    {isAr ? "عدد الأسئلة" : "Round Length"}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { key: 5, label: "5" },
                        { key: 8, label: "8" },
                        { key: 10, label: "10" },
                        { key: "all", label: isAr ? "الكل" : "All" },
                      ] as const
                    ).map((len) => (
                      <button
                        key={String(len.key)}
                        type="button"
                        data-sfx="tab"
                        onClick={() => updatePref("roundLength", len.key)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                          prefs.roundLength === len.key
                            ? "bg-red-600 border-red-400/60 text-white"
                            : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        {len.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={`grid gap-4 ${phoneMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 block">
                    {isAr ? "نطاق الأسئلة" : "Question Scope"}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { key: "all", label: isAr ? "الكل" : "All" },
                        {
                          key: "episodes",
                          label: episode ? (isAr ? "الحلقة" : "Episode") : isAr ? "الحلقات" : "Episodes",
                        },
                        { key: "general", label: isAr ? "عامة" : "General" },
                      ] as const
                    ).map((src) => (
                      <button
                        key={src.key}
                        type="button"
                        data-sfx="tab"
                        onClick={() => updatePref("source", src.key)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          prefs.source === src.key
                            ? "bg-red-600 border-red-400/60 text-white"
                            : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Timer className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isAr ? "مؤقت السؤال" : "Question Timer"}</span>
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { key: 0, label: isAr ? "مفتوح" : "Off" },
                        { key: 15, label: isAr ? "15ث" : "15s" },
                        { key: 20, label: isAr ? "20ث" : "20s" },
                        { key: 30, label: isAr ? "30ث" : "30s" },
                      ] as const
                    ).map((sec) => {
                      const active = effectiveTimerSeconds === sec.key;
                      const disabledOff = prefs.mode === "blitz" && sec.key === 0;
                      return (
                        <button
                          key={sec.key}
                          type="button"
                          data-sfx="tab"
                          disabled={disabledOff}
                          onClick={() => updatePref("timerSeconds", sec.key)}
                          className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-colors ${
                            disabledOff
                              ? "opacity-35 cursor-not-allowed bg-[#07090E] border-white/5 text-slate-500"
                              : active
                              ? "bg-amber-600 border-amber-400/60 text-white cursor-pointer"
                              : "bg-[#07090E] border-white/10 text-slate-300 hover:bg-white/[0.06] cursor-pointer"
                          }`}
                        >
                          {sec.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#07090E] border border-white/10 divide-y divide-white/[0.07]">
                {[
                  {
                    key: "enableHints" as const,
                    label: isAr ? "ميزة حذف إجابتين (50:50)" : "50:50 Hint Lifeline",
                    hint: isAr ? "استبعاد خيارين خاطئين لمساعدتك في الاستنتاج" : "Remove wrong choices during the round",
                    checked: prefs.enableHints,
                  },
                  {
                    key: "showExplanation" as const,
                    label: isAr ? "عرض تفسير الدليل بعد الإجابة" : "Show Deduction Explanation",
                    hint: isAr ? "إظهار سبب الإجابة الصحيحة بعد كل سؤال" : "Reveal the clue explanation after answering",
                    checked: prefs.showExplanation,
                  },
                  {
                    key: "autoAdvance" as const,
                    label: isAr ? "الانتقال التلقائي للسؤال التالي" : "Auto-Advance to Next Question",
                    hint: isAr ? "لتسريع اللعب خصوصاً على الهاتف" : "Faster play without tapping Next each time",
                    checked: prefs.autoAdvance,
                  },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    data-sfx="tab"
                    onClick={() => updatePref(opt.key, !opt.checked)}
                    className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-100 block">{opt.label}</span>
                      <span className="text-[11px] text-slate-400 block mt-0.5">{opt.hint}</span>
                    </div>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        opt.checked ? "bg-red-600 justify-end" : "bg-white/15 justify-start"
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow" />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3.5 bg-[#080B12] border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-400 min-w-0">
                {matchingPoolCount === 0 ? (
                  <span className="text-amber-300 font-semibold">
                    {isAr ? "لا توجد أسئلة مطابقة — عدّل الفلاتر" : "No matching questions"}
                  </span>
                ) : (
                  <span className="truncate block">
                    <strong className="text-white font-mono tabular-nums">
                      {prefs.roundLength === "all"
                        ? matchingPoolCount
                        : Math.min(prefs.roundLength, matchingPoolCount)}
                    </strong>{" "}
                    {isAr ? "أسئلة" : "questions"} · {modeLabel(prefs.mode)}
                  </span>
                )}
              </div>
              <button
                type="button"
                data-sfx="deduction"
                disabled={matchingPoolCount === 0}
                onClick={() => startRound(prefs)}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-lg shadow-red-900/30 transition-colors cursor-pointer shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{isAr ? "ابدأ الفعالية الآن" : "Start Event"}</span>
              </button>
            </div>
          </>
        )}

        {activeGame === "quiz" && stage === "playing" && (
          <>
            <div className="px-4 sm:px-6 py-2.5 bg-[#080B12] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums">
                <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-200 font-semibold">
                  {modeLabel(prefs.mode)}
                </span>
                <span className="text-slate-400">
                  {t(language, "quizScoreLabel")}:{" "}
                  <strong className="text-white">
                    {score}/{roundItems.length || 0}
                  </strong>
                </span>
                {streak > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                    <Flame className="w-3.5 h-3.5" />
                    <span>{streak}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {prefs.mode === "survival" && (
                  <div className="inline-flex items-center gap-1">
                    {Array.from({ length: SURVIVAL_MAX_LIVES }).map((_, i) => (
                      <Heart
                        key={i}
                        className={`w-4 h-4 transition-all ${
                          i < livesLeft ? "text-red-500 fill-red-500" : "text-slate-700"
                        }`}
                      />
                    ))}
                  </div>
                )}
                {effectiveTimerSeconds > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${
                      timeLeft <= 5
                        ? "bg-red-500/20 border-red-500/50 text-red-300"
                        : "bg-white/5 border-white/10 text-slate-200"
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>{timeLeft}s</span>
                  </span>
                )}
                {prefs.enableHints && (
                  <button
                    type="button"
                    data-sfx="click"
                    disabled={hasAnswered || hintsLeft <= 0 || eliminatedIndices.length > 0}
                    onClick={handleUseHint}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold transition-colors disabled:opacity-35 disabled:cursor-not-allowed bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>50:50 ({hintsLeft})</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {roundItems.length === 0 || !currentItem ? (
                <div className="py-12 text-center space-y-4">
                  <Search className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-sm text-slate-400">{t(language, "quizNoQuestions")}</p>
                  <button
                    type="button"
                    onClick={() => setStage("setup")}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {isAr ? "العودة للتخصيص" : "Back to Setup"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-slate-400 tabular-nums">
                        {t(language, "quizQuestionCounter")} {currentIndex + 1} / {roundItems.length}
                      </span>
                      <div className="flex items-center gap-2">
                        {currentItem.isEpisodeLinked && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-medium text-amber-300">
                            {isAr ? "سؤال الحلقة" : "Episode Case"}
                          </span>
                        )}
                        {(() => {
                          const badge = getDifficultyBadge(currentItem.question.difficulty);
                          return (
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-600 transition-all duration-300"
                        style={{
                          width: `${((currentIndex + (hasAnswered ? 1 : 0)) / roundItems.length) * 100}%`,
                        }}
                      />
                    </div>

                    {effectiveTimerSeconds > 0 && !hasAnswered && (
                      <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-1000 linear ${timerBarColor}`}
                          style={{ width: `${timerRatio}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="p-4 sm:p-5 rounded-xl bg-[#07090E] border border-white/10">
                    <h3 className="text-sm sm:text-base font-bold text-white leading-relaxed">
                      {isAr
                        ? currentItem.question.questionAr
                        : currentItem.question.questionEn || currentItem.question.questionAr}
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {currentItem.options.map((opt, idx) => {
                      const isEliminated = eliminatedIndices.includes(idx);
                      const isSelected = selectedOptionIdx === idx;
                      const showCorrect = hasAnswered && opt.isCorrect;
                      const showWrong = hasAnswered && isSelected && !opt.isCorrect;

                      let rowStyle =
                        "bg-[#0D111A] hover:bg-white/[0.06] border-white/10 hover:border-red-500/50 text-slate-100";
                      if (isEliminated && !hasAnswered) {
                        rowStyle =
                          "bg-[#090C14]/60 border-white/5 text-slate-600 opacity-35 line-through cursor-not-allowed";
                      } else if (showCorrect) {
                        rowStyle = "bg-emerald-600/15 border-emerald-500/60 text-emerald-100";
                      } else if (showWrong) {
                        rowStyle = "bg-red-600/20 border-red-500/60 text-red-100";
                      } else if (hasAnswered) {
                        rowStyle = "bg-[#090C14] border-white/5 text-slate-500";
                      }

                      return (
                        <button
                          key={`${currentItem.question.id}-opt-${idx}`}
                          type="button"
                          data-sfx="none"
                          disabled={hasAnswered || isEliminated}
                          onClick={() => registerAnswer(idx, false)}
                          className={`w-full text-start p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                            hasAnswered || isEliminated ? "cursor-default" : "cursor-pointer active:scale-[0.99]"
                          } ${rowStyle}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg border text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                                showCorrect
                                  ? "bg-emerald-600 border-emerald-400 text-white"
                                  : showWrong
                                  ? "bg-red-600 border-red-400 text-white"
                                  : "bg-white/5 border-white/15 text-slate-300"
                              }`}
                            >
                              {optionLetters[idx] || idx + 1}
                            </span>
                            <span className="text-xs sm:text-sm font-medium leading-snug">
                              {isAr ? opt.textAr : opt.textEn || opt.textAr}
                            </span>
                          </div>
                          {showCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                          {showWrong && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {hasAnswered && (
                    <div
                      className={`p-4 rounded-xl border space-y-3 ${
                        isCurrentCorrect
                          ? "bg-emerald-950/30 border-emerald-500/35"
                          : "bg-red-950/30 border-red-500/35"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        {isCurrentCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span className="text-emerald-300">
                              {t(language, "quizCorrectFeedback")}
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                            <span className="text-red-300">
                              {timedOutCurrent
                                ? isAr
                                  ? "انتهى الوقت! راجع الإجابة الصحيحة"
                                  : "Time's up! Review the correct clue"
                                : t(language, "quizWrongFeedback")}
                            </span>
                          </>
                        )}
                      </div>

                      {prefs.showExplanation &&
                        (currentItem.question.explanationAr ||
                          currentItem.question.explanationEn) && (
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {isAr
                              ? currentItem.question.explanationAr ||
                                currentItem.question.explanationEn
                              : currentItem.question.explanationEn ||
                                currentItem.question.explanationAr}
                          </p>
                        )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          data-sfx="none"
                          onClick={handleNext}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span>
                            {prefs.mode === "survival" && livesLeft <= 0
                              ? t(language, "quizViewResults")
                              : currentIndex + 1 < roundItems.length
                              ? t(language, "quizNextQuestion")
                              : t(language, "quizViewResults")}
                          </span>
                          {isAr ? (
                            <ChevronLeft className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {activeGame === "quiz" && stage === "finished" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-center">
            <div className="w-16 h-16 rounded-2xl bg-red-600/15 border border-red-500/35 text-red-400 flex items-center justify-center mx-auto shadow-lg">
              <Trophy className="w-8 h-8" />
            </div>

            <div>
              <div className="text-3xl sm:text-4xl font-bold font-mono text-white tabular-nums">
                {score} / {totalAnsweredOrRound}
              </div>
              <p className="text-xs font-mono text-slate-400 mt-1 tabular-nums">
                {accuracyPct}% · {modeLabel(prefs.mode)}
              </p>
            </div>

            {(() => {
              const rank = getRankInfo(accuracyPct);
              return (
                <div
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold ${rank.border} ${rank.color}`}
                >
                  <Award className="w-4 h-4 shrink-0" />
                  <span>{rank.label}</span>
                </div>
              );
            })()}

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 rounded-xl bg-[#07090E] border border-white/10">
                <span className="text-[11px] text-slate-400 block">
                  {t(language, "quizBestScore")}
                </span>
                <span className="text-base font-bold font-mono text-amber-400 mt-0.5 block tabular-nums">
                  {stats.bestPct}%
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#07090E] border border-white/10">
                <span className="text-[11px] text-slate-400 block">
                  {t(language, "quizStreakLabel")}
                </span>
                <span className="text-base font-bold font-mono text-emerald-400 mt-0.5 block tabular-nums">
                  {maxStreak}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#07090E] border border-white/10">
                <span className="text-[11px] text-slate-400 block">
                  {t(language, "quizCompletedCount")}
                </span>
                <span className="text-base font-bold font-mono text-white mt-0.5 block tabular-nums">
                  {stats.quizzesCompleted}
                </span>
              </div>
            </div>

            {records.length > 0 && (
              <div className="text-start rounded-xl border border-white/10 bg-[#07090E] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowReview((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-slate-200 hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span>
                    {isAr
                      ? `مراجعة إجابات الجولة (${records.length})`
                      : `Review Round Answers (${records.length})`}
                  </span>
                  {showReview ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {showReview && (
                  <div className="border-t border-white/[0.07] divide-y divide-white/[0.07] max-h-60 overflow-y-auto">
                    {records.map((rec, idx) => {
                      const correctOpt = rec.item.options.find((o) => o.isCorrect);
                      const chosenOpt =
                        rec.selectedIdx !== null ? rec.item.options[rec.selectedIdx] : undefined;
                      return (
                        <div key={`${rec.item.question.id}-${idx}`} className="p-3.5 space-y-1 text-xs">
                          <div className="flex items-start gap-2">
                            {rec.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            )}
                            <p className="font-semibold text-white leading-snug">
                              {isAr
                                ? rec.item.question.questionAr
                                : rec.item.question.questionEn || rec.item.question.questionAr}
                            </p>
                          </div>
                          {!rec.isCorrect && (
                            <p className="text-[11px] text-red-300 ps-6">
                              {rec.timedOut
                                ? isAr
                                  ? "إجابتك: انتهى الوقت"
                                  : "Your answer: Timed out"
                                : `${isAr ? "إجابتك:" : "Your answer:"} ${
                                    isAr
                                      ? chosenOpt?.textAr || "—"
                                      : chosenOpt?.textEn || chosenOpt?.textAr || "—"
                                  }`}
                            </p>
                          )}
                          <p className="text-[11px] text-emerald-300 ps-6">
                            {isAr ? "الصحيحة:" : "Correct:"}{" "}
                            {isAr
                              ? correctOpt?.textAr || "—"
                              : correctOpt?.textEn || correctOpt?.textAr || "—"}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
              <button
                type="button"
                data-sfx="deduction"
                onClick={() => startRound(prefs)}
                className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{t(language, "quizPlayAgain")}</span>
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={backToHub}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>{isAr ? "ألعاب أخرى" : "More Games"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
