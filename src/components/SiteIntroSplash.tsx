import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Clapperboard, FileSearch, Sparkles, Tv } from "lucide-react";
import { Language } from "../lib/i18n";
import { playConanChime } from "../lib/conanSfx";

interface SiteIntroSplashProps {
  language: Language;
  brandNameAr?: string;
  brandNameEn?: string;
  onFinish: () => void;
}

const SITE_IMAGE_SRC = "/assets/aistudio/image_71736792.png";
const INTRO_DURATION_MS = 3800;

const AMBIENT_SPARKS = [
  { id: 1, left: "8%", top: "82%", size: 4, swayX: 16, delay: 0.0, duration: 3.8, color: "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.9)]" },
  { id: 2, left: "16%", top: "72%", size: 3, swayX: -14, delay: 0.4, duration: 4.3, color: "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" },
  { id: 3, left: "25%", top: "88%", size: 5, swayX: 12, delay: 0.7, duration: 3.6, color: "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)]" },
  { id: 4, left: "34%", top: "76%", size: 3, swayX: -18, delay: 1.1, duration: 4.4, color: "bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,0.9)]" },
  { id: 5, left: "44%", top: "90%", size: 4, swayX: 10, delay: 0.2, duration: 4.0, color: "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.9)]" },
  { id: 6, left: "58%", top: "86%", size: 4, swayX: -12, delay: 0.5, duration: 3.9, color: "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" },
  { id: 7, left: "67%", top: "74%", size: 5, swayX: 15, delay: 0.9, duration: 4.1, color: "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)]" },
  { id: 8, left: "77%", top: "84%", size: 3, swayX: -16, delay: 0.3, duration: 4.5, color: "bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]" },
  { id: 9, left: "86%", top: "72%", size: 4, swayX: 14, delay: 0.8, duration: 3.7, color: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" },
  { id: 10, left: "92%", top: "86%", size: 3, swayX: -10, delay: 1.2, duration: 4.6, color: "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.9)]" },
  { id: 11, left: "14%", top: "36%", size: 3, swayX: 12, delay: 0.6, duration: 4.7, color: "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.85)]" },
  { id: 12, left: "85%", top: "34%", size: 3, swayX: -12, delay: 1.0, duration: 4.8, color: "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.85)]" },
];

// Radial spark emitters originating from around the opening splash image perimeter
const IMAGE_BURST_SPARKS = Array.from({ length: 14 }, (_, idx) => {
  const angleRad = (idx / 14) * Math.PI * 2 + (idx % 2 === 0 ? 0.12 : -0.08);
  const startRadius = 62;
  const travelRadius = 114 + (idx % 3) * 18;
  return {
    id: idx + 1,
    startX: Math.round(Math.cos(angleRad) * startRadius),
    startY: Math.round(Math.sin(angleRad) * startRadius),
    endX: Math.round(Math.cos(angleRad) * travelRadius),
    endY: Math.round(Math.sin(angleRad) * travelRadius),
    size: idx % 3 === 0 ? 5 : 3.5,
    delay: 0.25 + (idx % 7) * 0.22,
    duration: 1.65 + (idx % 3) * 0.35,
    isGold: idx % 2 === 0,
  };
});

// Sharp 4-point anime star glints around the splash image edges
const STAR_GLINTS = [
  { id: "g1", className: "top-5 start-7", size: 16, delay: 0.4, color: "text-amber-300" },
  { id: "g2", className: "top-7 end-6", size: 13, delay: 1.0, color: "text-white" },
  { id: "g3", className: "bottom-9 start-5", size: 14, delay: 1.5, color: "text-red-300" },
  { id: "g4", className: "bottom-6 end-8", size: 18, delay: 0.75, color: "text-amber-200" },
  { id: "g5", className: "top-1/2 -start-1", size: 12, delay: 1.25, color: "text-red-400" },
];

export default function SiteIntroSplash({
  language,
  brandNameAr,
  brandNameEn,
  onFinish,
}: SiteIntroSplashProps) {
  const isAr = language === "ar";
  const finishedRef = useRef(false);
  const [isExiting, setIsExiting] = useState(false);

  const handleDismiss = (withSound: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setIsExiting(true);
    if (withSound) {
      playConanChime();
    }
    onFinish();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      handleDismiss(false);
    }, INTRO_DURATION_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        handleDismiss(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const title = isAr
    ? brandNameAr || "المتحري الصغير · Mothari"
    : brandNameEn || "Little Detective · Mothari";

  const featureBadges = [
    {
      icon: Tv,
      label: isAr ? "حلقات مترجمة" : "Subbed Episodes",
    },
    {
      icon: Clapperboard,
      label: isAr ? "أفلام كونان" : "Conan Movies",
    },
    {
      icon: FileSearch,
      label: isAr ? "قضايا وألغاز" : "Cases & Games",
    },
  ];

  return (
    <motion.div
      key="site-intro-splash"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      dir={isAr ? "rtl" : "ltr"}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[220] bg-[#06080D] text-white flex flex-col items-center justify-center p-5 overflow-hidden select-none ${
        isExiting ? "pointer-events-none" : ""
      }`}
    >
      {/* Atmospheric Noir-Crimson Spotlight & Animated Blueprint Grid */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 1.08 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 1.15, ease: "easeOut" }}
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 40%, rgba(220, 38, 38, 0.28), rgba(15, 23, 42, 0.5) 42%, #05070B 78%), linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 44px 44px, 44px 44px",
        }}
      />

      {/* Sweeping Cinema Spotlight Beam */}
      <motion.div
        aria-hidden="true"
        initial={{ x: "-60%", opacity: 0 }}
        animate={{ x: ["-45%", "45%", "-45%"], opacity: [0.18, 0.42, 0.18] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-24 w-[55vw] h-[140vh] rotate-12 bg-gradient-to-r from-transparent via-red-600/14 to-transparent blur-3xl"
      />

      {/* Floating Ambient Rising Spark Embers */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {AMBIENT_SPARKS.map((p) => (
          <motion.span
            key={p.id}
            style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
            initial={{ y: 0, x: 0, opacity: 0, scale: 0.4 }}
            animate={{
              y: [0, -75, -145],
              x: [0, p.swayX, p.swayX * 0.4],
              opacity: [0, 0.95, 0],
              scale: [0.5, 1.25, 0.35],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className={`absolute rounded-full ${p.color}`}
          />
        ))}
      </div>

      {/* Giant Breathing Keyhole Silhouette Backdrop */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 240 340"
        initial={{ scale: 0.72, opacity: 0 }}
        animate={{
          scale: [0.98, 1.03, 0.98],
          opacity: [0.06, 0.12, 0.06],
        }}
        exit={{ opacity: 0, scale: 1.12 }}
        transition={{
          scale: { duration: 4.5, repeat: Infinity, ease: "easeInOut" },
          opacity: { duration: 4.5, repeat: Infinity, ease: "easeInOut" },
        }}
        className="pointer-events-none absolute w-[310px] sm:w-[420px] h-auto text-red-500"
      >
        <path
          fill="currentColor"
          d="M120 18c-46.4 0-84 37.6-84 84 0 32.1 18 60 44.4 74.1L52 322h136l-28.4-145.9C186 162 204 134.1 204 102c0-46.4-37.6-84-84-84z"
        />
      </motion.svg>

      {/* Top Skip Action */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ delay: 0.2, duration: 0.4, ease: "easeOut" }}
        className="absolute top-5 end-5 sm:top-7 sm:end-8 z-20"
      >
        <button
          type="button"
          onClick={() => handleDismiss(true)}
          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
        >
          <span>{isAr ? "تخطي" : "Skip"}</span>
          {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
        </button>
      </motion.div>

      {/* Main Centered Design Composition */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-lg w-full">
        {/* Precision Frame + Radial Spark Burst + Counter-Rotating Rings + Splash Image */}
        <motion.div
          initial={{ opacity: 0, scale: 0.78 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{
            opacity: { duration: 0.75, ease: "easeOut" },
            scale: { type: "spring", stiffness: 165, damping: 20, mass: 0.9 },
          }}
          className="relative w-56 h-56 sm:w-68 sm:h-68 flex items-center justify-center mb-6"
        >
          {/* Radial Spark Particles Bursting Outward Around the Splash Image */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            {IMAGE_BURST_SPARKS.map((spark) => (
              <motion.span
                key={spark.id}
                style={{ width: spark.size, height: spark.size }}
                initial={{ x: spark.startX, y: spark.startY, opacity: 0, scale: 0.2 }}
                animate={{
                  x: [spark.startX, spark.endX],
                  y: [spark.startY, spark.endY],
                  opacity: [0, 1, 0.85, 0],
                  scale: [0.3, 1.35, 0.2],
                }}
                transition={{
                  duration: spark.duration,
                  delay: spark.delay,
                  repeat: Infinity,
                  repeatDelay: 0.35,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`absolute rounded-full ${
                  spark.isGold
                    ? "bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.95)]"
                    : "bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.95)]"
                }`}
              />
            ))}
          </div>

          {/* Sharp 4-Point Diamond Star Glints */}
          {STAR_GLINTS.map((glint) => (
            <motion.svg
              key={glint.id}
              aria-hidden="true"
              viewBox="0 0 24 24"
              style={{ width: glint.size, height: glint.size }}
              initial={{ opacity: 0, scale: 0, rotate: 0 }}
              animate={{
                opacity: [0, 1, 0],
                scale: [0.2, 1.15, 0.2],
                rotate: [0, 45, 90],
              }}
              transition={{
                duration: 1.7,
                delay: glint.delay,
                repeat: Infinity,
                repeatDelay: 0.65,
                ease: "easeInOut",
              }}
              className={`pointer-events-none absolute z-20 ${glint.className} ${glint.color} drop-shadow-[0_0_8px_currentColor]`}
            >
              <path
                fill="currentColor"
                d="M12 0 L14.4 9.6 L24 12 L14.4 14.4 L12 24 L9.6 14.4 L0 12 L9.6 9.6 Z"
              />
            </motion.svg>
          ))}

          {/* Animated Corner Viewfinder Brackets Locking Into Focus */}
          <motion.span
            aria-hidden="true"
            initial={{ x: -14, y: -14, opacity: 0 }}
            animate={{ x: [0, -3, 0], y: [0, -3, 0], opacity: 1 }}
            transition={{
              opacity: { duration: 0.55, delay: 0.15 },
              x: { duration: 3, repeat: Infinity, ease: "easeInOut" },
              y: { duration: 3, repeat: Infinity, ease: "easeInOut" },
            }}
            className="absolute top-1.5 start-1.5 w-6 h-6 border-t-2 border-s-2 border-red-500 rounded-tl-md"
          />
          <motion.span
            aria-hidden="true"
            initial={{ x: 14, y: -14, opacity: 0 }}
            animate={{ x: [0, 3, 0], y: [0, -3, 0], opacity: 1 }}
            transition={{
              opacity: { duration: 0.55, delay: 0.15 },
              x: { duration: 3, repeat: Infinity, ease: "easeInOut" },
              y: { duration: 3, repeat: Infinity, ease: "easeInOut" },
            }}
            className="absolute top-1.5 end-1.5 w-6 h-6 border-t-2 border-e-2 border-red-500 rounded-tr-md"
          />
          <motion.span
            aria-hidden="true"
            initial={{ x: -14, y: 14, opacity: 0 }}
            animate={{ x: [0, -3, 0], y: [0, 3, 0], opacity: 1 }}
            transition={{
              opacity: { duration: 0.55, delay: 0.15 },
              x: { duration: 3, repeat: Infinity, ease: "easeInOut" },
              y: { duration: 3, repeat: Infinity, ease: "easeInOut" },
            }}
            className="absolute bottom-1.5 start-1.5 w-6 h-6 border-b-2 border-s-2 border-red-500 rounded-bl-md"
          />
          <motion.span
            aria-hidden="true"
            initial={{ x: 14, y: 14, opacity: 0 }}
            animate={{ x: [0, 3, 0], y: [0, 3, 0], opacity: 1 }}
            transition={{
              opacity: { duration: 0.55, delay: 0.15 },
              x: { duration: 3, repeat: Infinity, ease: "easeInOut" },
              y: { duration: 3, repeat: Infinity, ease: "easeInOut" },
            }}
            className="absolute bottom-1.5 end-1.5 w-6 h-6 border-b-2 border-e-2 border-red-500 rounded-br-md"
          />

          {/* Outer Clockwise Precision Lens Ring */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 220 220"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1, rotate: 360 }}
            transition={{
              opacity: { duration: 0.7 },
              scale: { duration: 0.8, ease: "easeOut" },
              rotate: { duration: 22, repeat: Infinity, ease: "linear" },
            }}
            className="absolute inset-0 w-full h-full text-red-500/65"
          >
            <circle
              cx="110"
              cy="110"
              r="102"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeDasharray="16 8 4 8"
            />
            <circle
              cx="110"
              cy="110"
              r="95"
              fill="none"
              stroke="rgba(239, 68, 68, 0.35)"
              strokeWidth="3"
              strokeDasharray="48 160"
              strokeLinecap="round"
            />
          </motion.svg>

          {/* Inner Counter-Clockwise Amber Targeting Ring */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 220 220"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, rotate: -360 }}
            transition={{
              opacity: { duration: 0.8, delay: 0.15 },
              rotate: { duration: 16, repeat: Infinity, ease: "linear" },
            }}
            className="absolute inset-0 w-full h-full"
          >
            <circle
              cx="110"
              cy="110"
              r="86"
              fill="none"
              stroke="rgba(251, 191, 36, 0.48)"
              strokeWidth="1.2"
              strokeDasharray="5 9"
            />
          </motion.svg>

          {/* Breathing Crimson & Amber Halo Behind Site Image */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ scale: [0.94, 1.16, 0.94], opacity: [0.42, 0.82, 0.42] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute w-38 h-38 sm:w-46 sm:h-46 rounded-3xl bg-gradient-to-tr from-red-600/40 via-amber-500/20 to-red-500/35 blur-2xl"
          />

          {/* Floating Featured Site Image Card with Smooth Fade Reveal */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: [0, -7, 0] }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{
              opacity: { duration: 0.85, ease: "easeOut" },
              y: { duration: 3.4, repeat: Infinity, ease: "easeInOut" },
            }}
            className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-3xl p-1 bg-gradient-to-br from-red-500 via-amber-400/85 to-red-700 shadow-[0_20px_55px_-10px_rgba(220,38,38,0.65)]"
          >
            <div className="relative w-full h-full rounded-[20px] overflow-hidden bg-[#090D16] border border-black/50">
              <motion.img
                src={SITE_IMAGE_SRC}
                alt={title}
                initial={{ opacity: 0, scale: 1.18, filter: "blur(10px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 1.06, filter: "blur(6px)" }}
                transition={{
                  opacity: { duration: 1.0, ease: [0.22, 1, 0.36, 1] },
                  scale: { duration: 1.35, ease: [0.16, 1, 0.3, 1] },
                  filter: { duration: 0.95, ease: "easeOut" },
                }}
                className="w-full h-full object-cover"
              />
              {/* Soft Inner Vignette Fade */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 shadow-[inset_0_0_24px_rgba(6,8,13,0.45)]"
              />
              {/* Periodic Glass Sheen Sweep */}
              <motion.div
                aria-hidden="true"
                initial={{ x: "-140%" }}
                animate={{ x: ["-140%", "170%"] }}
                transition={{
                  delay: 0.55,
                  duration: 1.25,
                  repeat: Infinity,
                  repeatDelay: 2.0,
                  ease: "easeInOut",
                }}
                className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent -skew-x-12"
              />
            </div>

            {/* Iconic Red Bow-Tie Badge Pop-In & Gentle Wobble */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0, rotate: -14 }}
              animate={{ opacity: 1, scale: 1, rotate: [0, -4, 4, 0] }}
              transition={{
                opacity: { duration: 0.35, delay: 0.35 },
                scale: { type: "spring", stiffness: 280, damping: 14, delay: 0.35 },
                rotate: { duration: 3.6, repeat: Infinity, ease: "easeInOut", delay: 0.8 },
              }}
              className="absolute -bottom-3.5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 px-3 py-1 rounded-full bg-[#090D16] border border-red-500/65 shadow-lg flex items-center justify-center"
            >
              <svg viewBox="0 0 40 20" className="w-7 h-3.5 text-red-500">
                <path
                  fill="currentColor"
                  d="M2 3 L17 10 L2 17 Z M38 3 L23 10 L38 17 Z"
                />
                <circle cx="20" cy="10" r="3.4" fill="#ef4444" stroke="#fee2e2" strokeWidth="1" />
              </svg>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Archive Tagline */}
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.3, duration: 0.5, ease: "easeOut" }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-red-600/15 border border-red-500/40 text-[11px] font-mono text-red-200 mb-3"
        >
          <motion.span
            animate={{ rotate: [0, 18, -18, 0], scale: [1, 1.18, 1] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            className="inline-flex"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </motion.span>
          <span>{isAr ? "أرشيف المحقق كونان · 1996" : "DETECTIVE CONAN VAULT · 1996"}</span>
        </motion.div>

        {/* Site Title with Blur-to-Sharp Reveal & Crimson Accent Line */}
        <motion.h1
          initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ delay: 0.4, duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="font-display text-2xl sm:text-4xl font-black text-white tracking-tight text-balance"
        >
          {title}
        </motion.h1>

        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ delay: 0.56, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mt-2 h-[2px] w-28 rounded-full bg-gradient-to-r from-transparent via-red-500 to-transparent"
        />

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.54, duration: 0.55 }}
          className="mt-2.5 text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed"
        >
          {isAr
            ? "بوابة الحلقات والأفلام والقضايا التفاعلية بجودة عالية وتصميم سينمائي"
            : "High-definition episodes, movies & interactive detective cases"}
        </motion.p>

        {/* Staggered Floating Feature Chips */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {featureBadges.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 14, scale: 0.9 }}
                animate={{ opacity: 1, y: [0, -3, 0], scale: 1 }}
                transition={{
                  opacity: { delay: 0.65 + idx * 0.1, duration: 0.4 },
                  scale: { delay: 0.65 + idx * 0.1, duration: 0.4 },
                  y: {
                    delay: 1.05 + idx * 0.25,
                    duration: 2.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] font-semibold text-slate-200"
              >
                <Icon className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>{item.label}</span>
              </motion.div>
            );
          })}
        </div>

        {/* Enter Progress Bar + Animated CTA Button */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.76, duration: 0.5 }}
          className="mt-6 w-full max-w-xs flex flex-col items-center gap-3.5"
        >
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden p-[1px]">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: INTRO_DURATION_MS / 1000, ease: "linear" }}
              style={{ transformOrigin: isAr ? "right" : "left" }}
              className="h-full w-full rounded-full bg-gradient-to-r from-red-600 via-amber-400 to-red-500 shadow-[0_0_12px_rgba(239,68,68,0.8)]"
            />
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => handleDismiss(true)}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 border border-red-400/50 text-white text-xs sm:text-sm font-bold shadow-lg shadow-red-950/55 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <span>{isAr ? "دخول إلى الموقع" : "Enter Site"}</span>
            <motion.span
              animate={{ x: isAr ? [0, -4, 0] : [0, 4, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
              className="inline-flex"
            >
              {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </motion.span>
          </motion.button>
        </motion.div>
      </div>
    </motion.div>
  );
}
