import { useState, useEffect, useMemo, useCallback } from "react";
import { Episode, TriviaDifficulty, TriviaQuestion } from "../types";
import { Language, t } from "../lib/i18n";
import {
  playConanChime,
  playDeductionChord,
  playSuccessBell,
  playWrongTone,
} from "../lib/conanSfx";
import { getVerifiedCloudUid, updateUserPreferencesInCloud } from "../lib/firestoreVault";
import {
  Award,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from "lucide-react";

interface DetectiveQuizModalProps {
  open: boolean;
  onClose: () => void;
  questions: TriviaQuestion[];
  episode?: Episode | null;
  language: Language;
  phoneMode?: boolean;
}

interface ShuffledQuizItem {
  question: TriviaQuestion;
  options: Array<{ textAr: string; textEn: string; isCorrect: boolean }>;
  isEpisodeLinked: boolean;
}

interface QuizStats {
  bestPct: number;
  quizzesCompleted: number;
}

const QUIZ_STATS_KEY = "conan_quiz_stats";
const QUESTIONS_PER_ROUND = 5;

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

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildRandomizedRound(
  pool: TriviaQuestion[],
  episodeId: string | undefined,
  difficultyFilter: "all" | TriviaDifficulty
): ShuffledQuizItem[] {
  const activePool = pool.filter((q) => {
    if (!q.isActive) return false;
    if (difficultyFilter !== "all" && q.difficulty !== difficultyFilter) return false;
    return q.optionsAr.length >= 2;
  });

  const episodeSpecific = episodeId
    ? shuffleArray(activePool.filter((q) => q.episodeId === episodeId))
    : [];
  const general = shuffleArray(
    activePool.filter((q) => !episodeId || q.episodeId !== episodeId)
  );

  const selected = [...episodeSpecific, ...general].slice(0, QUESTIONS_PER_ROUND);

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

export default function DetectiveQuizModal({
  open,
  onClose,
  questions,
  episode,
  language,
  phoneMode = false,
}: DetectiveQuizModalProps) {
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | TriviaDifficulty>("all");
  const [roundItems, setRoundItems] = useState<ShuffledQuizItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [stats, setStats] = useState<QuizStats>(() => readQuizStats());

  const startNewRound = useCallback(
    (nextDifficulty: "all" | TriviaDifficulty = difficultyFilter) => {
      const nextItems = buildRandomizedRound(questions, episode?.id, nextDifficulty);
      setRoundItems(nextItems);
      setCurrentIndex(0);
      setSelectedOptionIdx(null);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setIsFinished(false);
    },
    [difficultyFilter, episode?.id, questions]
  );

  useEffect(() => {
    if (!open) return;
    startNewRound(difficultyFilter);
  }, [open, episode?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const activeEpisodeCount = useMemo(() => {
    if (!episode?.id) return 0;
    return questions.filter((q) => q.isActive && q.episodeId === episode.id).length;
  }, [questions, episode?.id]);

  if (!open) return null;

  const currentItem = roundItems[currentIndex];
  const hasAnswered = selectedOptionIdx !== null;
  const isCurrentCorrect =
    hasAnswered && Boolean(currentItem?.options[selectedOptionIdx!]?.isCorrect);

  const handleChooseOption = (idx: number) => {
    if (hasAnswered || !currentItem) return;
    setSelectedOptionIdx(idx);
    const chosen = currentItem.options[idx];
    if (chosen?.isCorrect) {
      playSuccessBell();
      setScore((prev) => prev + 1);
      setStreak((prev) => {
        const next = prev + 1;
        setMaxStreak((ms) => Math.max(ms, next));
        return next;
      });
    } else {
      playWrongTone();
      setStreak(0);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < roundItems.length) {
      playConanChime();
      setCurrentIndex((prev) => prev + 1);
      setSelectedOptionIdx(null);
    } else {
      playDeductionChord();
      const pct = roundItems.length > 0 ? Math.round((score / roundItems.length) * 100) : 0;
      const updatedStats: QuizStats = {
        bestPct: Math.max(stats.bestPct, pct),
        quizzesCompleted: stats.quizzesCompleted + 1,
      };
      setStats(updatedStats);
      saveQuizStats(updatedStats);
      const uid = getVerifiedCloudUid();
      if (uid) {
        void updateUserPreferencesInCloud(uid, {
          quizBestPct: updatedStats.bestPct,
          quizzesCompleted: updatedStats.quizzesCompleted,
        }).catch(() => {
          /* non-blocking cloud quiz stats sync */
        });
      }
      setIsFinished(true);
    }
  };

  const handleChangeDifficulty = (diff: "all" | TriviaDifficulty) => {
    setDifficultyFilter(diff);
    startNewRound(diff);
  };

  const accuracyPct =
    roundItems.length > 0 ? Math.round((score / roundItems.length) * 100) : 0;

  const getRankInfo = (pct: number) => {
    if (pct >= 90) {
      return { label: t(language, "quizRankShinichi"), color: "text-amber-300", border: "border-amber-500/40 bg-amber-500/15" };
    }
    if (pct >= 75) {
      return { label: t(language, "quizRankHeiji"), color: "text-emerald-300", border: "border-emerald-500/40 bg-emerald-500/15" };
    }
    if (pct >= 55) {
      return { label: t(language, "quizRankMegure"), color: "text-sky-300", border: "border-sky-500/40 bg-sky-500/15" };
    }
    if (pct >= 30) {
      return { label: t(language, "quizRankJunior"), color: "text-slate-200", border: "border-white/20 bg-white/10" };
    }
    return { label: t(language, "quizRankKogoro"), color: "text-red-300", border: "border-red-500/40 bg-red-500/15" };
  };

  const getDifficultyBadge = (diff: TriviaDifficulty) => {
    if (diff === "easy") {
      return {
        label: t(language, "quizDifficultyEasy"),
        cls: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
      };
    }
    if (diff === "hard") {
      return {
        label: t(language, "quizDifficultyHard"),
        cls: "bg-red-500/15 border-red-500/35 text-red-300",
      };
    }
    return {
      label: t(language, "quizDifficultyMedium"),
      cls: "bg-amber-500/15 border-amber-500/35 text-amber-300",
    };
  };

  const optionLetters = ["A", "B", "C", "D", "E", "F"];

  return (
    <div
      className={`fixed inset-0 z-[130] flex bg-black/85 backdrop-blur-md ${
        phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-5"
      }`}
      onClick={onClose}
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <div
        className={`w-full bg-[#0B0F18] border border-white/15 shadow-2xl overflow-hidden flex flex-col ${
          phoneMode
            ? "md:max-w-[440px] max-h-[92dvh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
            : "sm:max-w-2xl max-h-[92dvh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {phoneMode && (
          <div className="pt-2.5 pb-1 bg-[#0D121D] flex justify-center shrink-0">
            <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
          </div>
        )}
        {/* Top Detective Quiz Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#0D121D] border-b border-white/10 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-red-400">
              <Brain className="w-4 h-4 shrink-0" />
              <span>{t(language, "detectiveQuiz")}</span>
              {activeEpisodeCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px]">
                  <Sparkles className="w-3 h-3" />
                  <span>{t(language, "quizEpisodeBadge")}</span>
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-1">
              {t(language, "quizModalTitle")}
            </h2>
            {episode ? (
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {episode.title}
              </p>
            ) : (
              <p className="text-xs text-slate-400 mt-0.5">{t(language, "quizSubtitle")}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t(language, "close")}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Difficulty Filter & Score Strip */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#080B12] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            {(
              [
                { key: "all", label: t(language, "quizDifficultyAll") },
                { key: "easy", label: t(language, "quizDifficultyEasy") },
                { key: "medium", label: t(language, "quizDifficultyMedium") },
                { key: "hard", label: t(language, "quizDifficultyHard") },
              ] as const
            ).map((d) => (
              <button
                key={d.key}
                type="button"
                data-sfx="tab"
                onClick={() => handleChangeDifficulty(d.key)}
                className={`px-3 min-h-[36px] py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  difficultyFilter === d.key
                    ? "bg-red-600 text-white"
                    : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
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
        </div>

        {/* Quiz Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {roundItems.length === 0 ? (
            <div className="py-12 text-center space-y-4">
              <Search className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-400">{t(language, "quizNoQuestions")}</p>
              {difficultyFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => handleChangeDifficulty("all")}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {t(language, "quizDifficultyAll")}
                </button>
              )}
            </div>
          ) : isFinished ? (
            <div className="py-4 space-y-5 text-center">
              <div className="w-16 h-16 rounded-2xl bg-red-600/15 border border-red-500/35 text-red-400 flex items-center justify-center mx-auto shadow-lg">
                <Trophy className="w-8 h-8" />
              </div>

              <div>
                <div className="text-3xl sm:text-4xl font-bold font-mono text-white tabular-nums">
                  {score} / {roundItems.length}
                </div>
                <p className="text-xs font-mono text-slate-400 mt-1 tabular-nums">
                  {accuracyPct}%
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

              <div className="grid grid-cols-3 gap-2.5 pt-2">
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

              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                <button
                  type="button"
                  data-sfx="deduction"
                  onClick={() => startNewRound(difficultyFilter)}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{t(language, "quizPlayAgain")}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  {t(language, "close")}
                </button>
              </div>
            </div>
          ) : currentItem ? (
            <div className="space-y-4">
              {/* Progress Bar & Question Meta */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-400 tabular-nums">
                    {t(language, "quizQuestionCounter")} {currentIndex + 1} / {roundItems.length}
                  </span>
                  <div className="flex items-center gap-2">
                    {currentItem.isEpisodeLinked && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-medium text-amber-300">
                        {language === "ar" ? "سؤال الحلقة" : "Episode Case"}
                      </span>
                    )}
                    {(() => {
                      const badge = getDifficultyBadge(currentItem.question.difficulty);
                      return (
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.cls}`}
                        >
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
              </div>

              {/* Question Text */}
              <div className="p-4 sm:p-5 rounded-xl bg-[#07090E] border border-white/10">
                <h3 className="text-sm sm:text-base font-bold text-white leading-relaxed">
                  {language === "ar"
                    ? currentItem.question.questionAr
                    : currentItem.question.questionEn || currentItem.question.questionAr}
                </h3>
              </div>

              {/* Answer Choices */}
              <div className="space-y-2.5">
                {currentItem.options.map((opt, idx) => {
                  const isSelected = selectedOptionIdx === idx;
                  const showCorrect = hasAnswered && opt.isCorrect;
                  const showWrong = hasAnswered && isSelected && !opt.isCorrect;

                  let rowStyle =
                    "bg-[#0D111A] hover:bg-white/[0.06] border-white/10 hover:border-red-500/50 text-slate-100";
                  if (showCorrect) {
                    rowStyle =
                      "bg-emerald-600/15 border-emerald-500/60 text-emerald-100";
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
                      disabled={hasAnswered}
                      onClick={() => handleChooseOption(idx)}
                      className={`w-full text-start p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                        hasAnswered ? "cursor-default" : "cursor-pointer"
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
                          {language === "ar" ? opt.textAr : opt.textEn || opt.textAr}
                        </span>
                      </div>

                      {showCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      {showWrong && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Post-Answer Deduction Explanation + Next Button */}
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
                          {t(language, "quizWrongFeedback")}
                        </span>
                      </>
                    )}
                  </div>

                  {(currentItem.question.explanationAr ||
                    currentItem.question.explanationEn) && (
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {language === "ar"
                        ? currentItem.question.explanationAr || currentItem.question.explanationEn
                        : currentItem.question.explanationEn || currentItem.question.explanationAr}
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
                        {currentIndex + 1 < roundItems.length
                          ? t(language, "quizNextQuestion")
                          : t(language, "quizViewResults")}
                      </span>
                      {language === "ar" ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
