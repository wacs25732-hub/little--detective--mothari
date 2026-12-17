import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Language, t } from "../lib/i18n";
import { AGASA_PORTRAIT_IMAGE } from "../lib/initialData";
import { playSuccessBell } from "../lib/conanSfx";
import {
  AlertCircle,
  Check,
  Compass,
  Copy,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";

export type AgasaTopicMode = "general" | "gadgets" | "recommend" | "riddle";

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: number;
}

interface AgasaAssistantModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  phoneMode: boolean;
}

const QUICK_PROMPTS: Record<
  AgasaTopicMode,
  { ar: string[]; en: string[] }
> = {
  general: {
    ar: [
      "كيف يستخدم كونان المنصة لمشاهدة الحلقات؟",
      "ما هي قصة عقار APTX 4869 باختصار؟",
      "من هم أعضاء فرقة المتحرين الصغار؟",
      "ما الفرق بين حلقات المانجا والفلر في كونان؟",
    ],
    en: [
      "What is the story behind APTX 4869?",
      "Who are the members of the Junior Detective League?",
      "What is the difference between Manga Canon and Filler?",
      "How do I save favorite timestamps while watching?",
    ],
  },
  gadgets: {
    ar: [
      "كيف تعمل ربطة العنق المغيّرة للأصوات؟",
      "اشرح لي فكرة حذاء الركل الخارق وساعة التخدير",
      "ما هي أهم 5 اختراعات ابتكرتها لكونان؟",
      "كيف صنعت نظارات التتبع ولوح التزلج النفاث؟",
    ],
    en: [
      "How does the Voice-Changing Bowtie work?",
      "Explain the Power-Enhancing Kick Shoes & Stun Watch",
      "What are your top 5 inventions for Conan?",
      "How do the Criminal Tracking Glasses work?",
    ],
  },
  recommend: {
    ar: [
      "اقترح لي أفضل أفلام المحقق كونان للمشاهدة الآن",
      "أريد حلقات حماسية عن المنظمة السوداء بدون حرق",
      "ما هي أمتع حلقات المواجهة مع كايتو كيد؟",
      "رشّح لي قضية غامضة مناسبة لسهرة الليلة",
    ],
    en: [
      "Recommend the best Detective Conan movies to watch",
      "Suggest exciting Black Organization episodes (spoiler-free)",
      "Which episodes feature the best Kaito Kid heists?",
      "Pick a clever mystery episode for tonight",
    ],
  },
  riddle: {
    ar: [
      "أعطني أحجية جديدة على طريقتك يا دكتور أغاسا!",
      "تحدّني بلغز صعب من ألغاز المتحرين الصغار",
      "أريد لغز كلمات ذكياً من معمل 22 بيكا",
      "أعطني لغز استنتاج سريعاً مع تلميح بسيط",
    ],
    en: [
      "Give me a classic Professor Agasa riddle!",
      "Challenge me with a Detective Boys brainteaser",
      "Share a clever mystery riddle from Beika 2-22",
      "Give me a quick deduction puzzle with a hint",
    ],
  },
};

export default function AgasaAssistantModal({
  open,
  onClose,
  language,
  phoneMode,
}: AgasaAssistantModalProps) {
  const [topicMode, setTopicMode] = useState<AgasaTopicMode>("general");
  const [spoilerFree, setSpoilerFree] = useState<boolean>(true);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "agasa-welcome",
      role: "model",
      text: t(language, "agasaWelcomeMsg"),
      createdAt: Date.now(),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [open]);

  if (!open) return null;

  const handleResetChat = () => {
    setErrorMsg(null);
    setMessages([
      {
        id: `agasa-welcome-${Date.now()}`,
        role: "model",
        text: t(language, "agasaWelcomeMsg"),
        createdAt: Date.now(),
      },
    ]);
  };

  const handleCopyReply = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(language === "ar" ? "تم نسخ إجابة الدكتور أغاسا" : "Copied reply");
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  const sendMessage = async (rawText: string, options?: { isRetry?: boolean }) => {
    const clean = rawText.trim();
    if (!clean || isLoading) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);

    const historyForApi = messages
      .filter((m) => !m.id.startsWith("agasa-welcome"))
      .filter((m, idx, arr) => !(options?.isRetry && idx === arr.length - 1 && m.role === "user"))
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    if (!options?.isRetry) {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "user",
        text: clean,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputValue("");
    }

    setIsLoading(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch("/api/agasa/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: clean,
          history: historyForApi,
          language,
          spoilerFree,
          topicMode,
        }),
      });

      const rawBody = await res.text();
      let data: { reply?: string; error?: string } | null = null;
      try {
        data = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        data = null;
      }

      if (!res.ok || typeof data?.reply !== "string") {
        setLastFailedPrompt(clean);
        const fallbackMsg =
          res.status === 503
            ? language === "ar"
              ? "مختبر الدكتور أغاسا يشهد ضغطاً مؤقتاً الآن. حاول مجدداً بعد لحظات."
              : "Professor Agasa's lab is busy right now. Please retry shortly."
            : res.status === 429
            ? language === "ar"
              ? "تم إرسال عدة أسئلة بسرعة، انتظر بضع ثوانٍ ثم أعد المحاولة."
              : "Too many requests in a short time. Please wait a moment and retry."
            : language === "ar"
            ? "تعذر الحصول على رد من معمل الدكتور أغاسا حالياً."
            : "Could not receive a reply from Professor Agasa right now.";
        setErrorMsg(data?.error || fallbackMsg);
        return;
      }

      playSuccessBell();
      setMessages((prev) => [
        ...prev,
        {
          id: `agasa-${Date.now()}`,
          role: "model",
          text: data.reply!,
          createdAt: Date.now(),
        },
      ]);
    } catch (err: any) {
      setLastFailedPrompt(clean);
      if (err?.name === "AbortError") {
        setErrorMsg(
          language === "ar"
            ? "استغرق المعمل وقتاً أطول من المعتاد. اضغط إعادة المحاولة."
            : "The request timed out. Please try again."
        );
      } else {
        setErrorMsg(
          language === "ar"
            ? "تعذر الاتصال بالخادم حالياً. تحقق من الاتصال ثم حاول مجدداً."
            : "Network error reaching the server. Please try again."
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const modeButtons: Array<{
    key: AgasaTopicMode;
    label: string;
    icon: typeof HelpCircle;
  }> = [
    { key: "general", label: t(language, "agasaModeGeneral"), icon: HelpCircle },
    { key: "gadgets", label: t(language, "agasaModeGadgets"), icon: Wrench },
    { key: "recommend", label: t(language, "agasaModeRecommend"), icon: Compass },
    { key: "riddle", label: t(language, "agasaModeRiddle"), icon: Lightbulb },
  ];

  const starters = QUICK_PROMPTS[topicMode][language];

  return (
    <div
      className={`fixed inset-0 z-[130] flex bg-black/80 backdrop-blur-md ${
        phoneMode ? "items-end justify-center p-0" : "items-end sm:items-center justify-center p-0 sm:p-4"
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full bg-[#0B0F18] border border-white/15 shadow-2xl flex flex-col overflow-hidden ${
          phoneMode
            ? "md:max-w-[440px] h-[90dvh] rounded-t-3xl rounded-b-none pb-safe mobile-sheet-up"
            : "sm:max-w-3xl h-[88dvh] sm:h-[84vh] sm:max-h-[760px] rounded-t-3xl sm:rounded-2xl pb-safe modal-pop"
        }`}
        dir={language === "ar" ? "rtl" : "ltr"}
      >
        {phoneMode && (
          <div className="pt-2.5 pb-1 bg-[#0D111A] flex justify-center shrink-0">
            <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
          </div>
        )}
        {/* Top Lab Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-[#0D111A] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white border-2 border-amber-400/70 overflow-hidden shrink-0 shadow-md">
              <img
                src={AGASA_PORTRAIT_IMAGE}
                alt={t(language, "agasaTitle")}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {t(language, "agasaTitle")}
                </h2>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
                {t(language, "agasaSubtitle")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-sfx="tab"
              onClick={() => setSpoilerFree((v) => !v)}
              aria-pressed={spoilerFree}
              title={t(language, "agasaSpoilerTooltip")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                spoilerFree
                  ? "bg-emerald-600/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/25"
                  : "bg-amber-600/15 border-amber-500/40 text-amber-300 hover:bg-amber-600/25"
              }`}
            >
              {spoilerFree ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className={phoneMode ? "hidden sm:inline" : "inline"}>
                {spoilerFree
                  ? t(language, "agasaSpoilerOn")
                  : t(language, "agasaSpoilerOff")}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetChat}
              title={t(language, "agasaResetChat")}
              aria-label={t(language, "agasaResetChat")}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t(language, "close")}
              className="p-2 rounded-lg bg-white/5 hover:bg-red-600/20 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Agasa Specialization Modes Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#090D15] border-b border-white/10 flex items-center gap-1.5 overflow-x-auto hide-scrollbar shrink-0">
          {modeButtons.map((btn) => {
            const Icon = btn.icon;
            const active = topicMode === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                data-sfx="tab"
                onClick={() => setTopicMode(btn.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-red-600 text-white"
                    : "bg-[#0D111A] border border-white/10 text-slate-300 hover:text-white hover:border-white/25"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Conversation Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${
                  isUser ? "justify-end" : "justify-start"
                }`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-full bg-white border border-amber-400/60 overflow-hidden shrink-0 mt-0.5">
                    <img
                      src={AGASA_PORTRAIT_IMAGE}
                      alt="Agasa"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? "bg-red-600 text-white rounded-te-sm"
                      : "bg-[#0D111A] border border-white/10 text-slate-100 rounded-ts-sm"
                  }`}
                >
                  <p>{msg.text}</p>

                  {!isUser && !msg.id.startsWith("agasa-welcome") && (
                    <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => void handleCopyReply(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>{language === "ar" ? "تم النسخ" : "Copied"}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{language === "ar" ? "نسخ الإجابة" : "Copy"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex items-start gap-2.5 justify-start">
              <div className="w-8 h-8 rounded-full bg-white border border-amber-400/60 overflow-hidden shrink-0">
                <img
                  src={AGASA_PORTRAIT_IMAGE}
                  alt="Agasa"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="bg-[#0D111A] border border-white/10 rounded-2xl rounded-ts-sm px-4 py-3 text-xs text-slate-300 flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-amber-400 border-t-transparent rounded-full animate-spin shrink-0" />
                <span>{t(language, "agasaThinking")}</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{errorMsg}</p>
              </div>
              {lastFailedPrompt && !isLoading && (
                <button
                  type="button"
                  onClick={() => void sendMessage(lastFailedPrompt, { isRetry: true })}
                  className="px-2.5 py-1 rounded-lg bg-red-600/30 hover:bg-red-600/50 border border-red-400/40 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {language === "ar" ? "إعادة المحاولة" : "Retry"}
                </button>
              )}
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Starter Prompts Strip */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-white/10 bg-[#090D15] flex items-center gap-2 overflow-x-auto hide-scrollbar shrink-0">
          {starters.map((promptText) => (
            <button
              key={promptText}
              type="button"
              data-sfx="tab"
              disabled={isLoading}
              onClick={() => void sendMessage(promptText)}
              className="px-3 py-1.5 rounded-lg bg-[#0D111A] hover:bg-white/10 border border-white/10 hover:border-amber-400/50 text-[11px] text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {promptText}
            </button>
          ))}
        </div>

        {/* Message Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(inputValue);
          }}
          className="p-3 sm:p-4 bg-[#0D111A] border-t border-white/10 flex items-center gap-2.5 shrink-0"
        >
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={t(language, "agasaInputPlaceholder")}
            disabled={isLoading}
            maxLength={1500}
            className="flex-1 min-w-0 bg-[#07090E] border border-white/15 focus:border-red-500 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none transition-colors"
          />

          <button
            type="submit"
            data-sfx="deduction"
            disabled={isLoading || !inputValue.trim()}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className={phoneMode ? "hidden sm:inline" : "inline"}>
              {t(language, "agasaSend")}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
