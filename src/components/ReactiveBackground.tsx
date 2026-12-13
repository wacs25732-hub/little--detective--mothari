import { memo, useEffect, useRef, useState } from "react";

interface ReactiveBackgroundProps {
  activeTab: "all" | "episodes" | "movies" | "specials" | "characters" | "news" | "stats";
  phoneMode?: boolean;
}

interface RippleItem {
  id: number;
  x: number;
  y: number;
}

const TAB_PALETTES = {
  all: {
    primary: "rgba(220, 38, 38, 0.20)",
    secondary: "rgba(185, 28, 28, 0.16)",
    ambient: "rgba(153, 27, 27, 0.20)",
    pulse: "rgba(239, 68, 68, 0.26)",
  },
  episodes: {
    primary: "rgba(239, 68, 68, 0.20)",
    secondary: "rgba(30, 58, 138, 0.18)",
    ambient: "rgba(127, 29, 29, 0.22)",
    pulse: "rgba(239, 68, 68, 0.24)",
  },
  movies: {
    primary: "rgba(220, 38, 38, 0.24)",
    secondary: "rgba(153, 27, 27, 0.18)",
    ambient: "rgba(127, 29, 29, 0.22)",
    pulse: "rgba(248, 113, 113, 0.26)",
  },
  specials: {
    primary: "rgba(220, 38, 38, 0.18)",
    secondary: "rgba(56, 189, 248, 0.12)",
    ambient: "rgba(30, 58, 138, 0.20)",
    pulse: "rgba(239, 68, 68, 0.22)",
  },
  characters: {
    primary: "rgba(220, 38, 38, 0.22)",
    secondary: "rgba(37, 99, 235, 0.16)",
    ambient: "rgba(153, 27, 27, 0.22)",
    pulse: "rgba(239, 68, 68, 0.26)",
  },
  news: {
    primary: "rgba(220, 38, 38, 0.22)",
    secondary: "rgba(245, 158, 11, 0.12)",
    ambient: "rgba(153, 27, 27, 0.22)",
    pulse: "rgba(239, 68, 68, 0.28)",
  },
  stats: {
    primary: "rgba(220, 38, 38, 0.20)",
    secondary: "rgba(16, 185, 129, 0.12)",
    ambient: "rgba(153, 27, 27, 0.20)",
    pulse: "rgba(239, 68, 68, 0.24)",
  },
} as const;

type ToolKind =
  | "magnifier"
  | "bowtie"
  | "glasses"
  | "fingerprint"
  | "badge"
  | "watch"
  | "key"
  | "dossier"
  | "footprint"
  | "radar";

interface FloatingToolConfig {
  id: string;
  kind: ToolKind;
  topPct: number;
  leftPct: number;
  size: number;
  rotate: number;
  depth: number;
  opacity: number;
  floatVariant: "detective-float-a" | "detective-float-b" | "detective-float-c" | "detective-float-d";
  duration: string;
  delay: string;
}

const FLOATING_TOOLS: FloatingToolConfig[] = [
  {
    id: "tool-magnifier-1",
    kind: "magnifier",
    topPct: 12,
    leftPct: 7,
    size: 64,
    rotate: -14,
    depth: 1.15,
    opacity: 0.28,
    floatVariant: "detective-float-a",
    duration: "9s",
    delay: "0s",
  },
  {
    id: "tool-bowtie-1",
    kind: "bowtie",
    topPct: 16,
    leftPct: 86,
    size: 66,
    rotate: 12,
    depth: 1.0,
    opacity: 0.3,
    floatVariant: "detective-float-b",
    duration: "10s",
    delay: "-2.5s",
  },
  {
    id: "tool-glasses-1",
    kind: "glasses",
    topPct: 36,
    leftPct: 90,
    size: 70,
    rotate: -9,
    depth: 1.25,
    opacity: 0.25,
    floatVariant: "detective-float-c",
    duration: "11s",
    delay: "-5s",
  },
  {
    id: "tool-fingerprint-1",
    kind: "fingerprint",
    topPct: 41,
    leftPct: 6,
    size: 60,
    rotate: 8,
    depth: 0.85,
    opacity: 0.26,
    floatVariant: "detective-float-d",
    duration: "9.5s",
    delay: "-1.5s",
  },
  {
    id: "tool-badge-1",
    kind: "badge",
    topPct: 66,
    leftPct: 10,
    size: 58,
    rotate: -11,
    depth: 1.1,
    opacity: 0.27,
    floatVariant: "detective-float-c",
    duration: "9s",
    delay: "-3.4s",
  },
  {
    id: "tool-key-1",
    kind: "key",
    topPct: 62,
    leftPct: 86,
    size: 56,
    rotate: 22,
    depth: 1.2,
    opacity: 0.27,
    floatVariant: "detective-float-b",
    duration: "10.5s",
    delay: "-6s",
  },
  {
    id: "tool-dossier-1",
    kind: "dossier",
    topPct: 82,
    leftPct: 76,
    size: 60,
    rotate: -8,
    depth: 0.9,
    opacity: 0.24,
    floatVariant: "detective-float-d",
    duration: "11.5s",
    delay: "-4s",
  },
];

function DetectiveToolGlyph({ kind }: { kind: ToolKind }) {
  switch (kind) {
    case "magnifier":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <circle cx="27" cy="27" r="16" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="27" cy="27" r="10.5" stroke="#ef4444" strokeWidth="1.4" strokeDasharray="3 3" />
          <path d="M21 22c2-3 5-4 8-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M39 39l14 14" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M41 41l10 10" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "bowtie":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <path
            d="M10 21l18 11-18 11V21zm44 0L36 32l18 11V21z"
            fill="rgba(220,38,38,0.22)"
            stroke="#ef4444"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect
            x="27.5"
            y="26"
            width="9"
            height="12"
            rx="3"
            fill="rgba(220,38,38,0.35)"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M16 32h6m20 0h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case "glasses":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <rect x="7" y="23" width="21" height="15" rx="4.5" stroke="currentColor" strokeWidth="2.2" />
          <rect x="36" y="23" width="21" height="15" rx="4.5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M28 29h8" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="17.5" cy="30.5" r="4.5" stroke="#ef4444" strokeWidth="1.5" />
          <path d="M17.5 24v13M11 30.5h13" stroke="#ef4444" strokeWidth="1.1" />
          <circle cx="46.5" cy="30.5" r="2" fill="#ef4444" />
        </svg>
      );
    case "fingerprint":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <path
            d="M32 13c-10.5 0-19 8.5-19 19 0 4.5 1.2 8.7 3.3 12.3M32 18.5c-7.5 0-13.5 6-13.5 13.5 0 4.8 1.5 9.2 4.1 12.8M32 24c-4.4 0-8 3.6-8 8 0 5.3 1.9 10.2 5.2 14M32 29.5c-1.4 0-2.5 1.1-2.5 2.5 0 5.6 1.7 10.8 4.6 15.1M37.5 20.3c5.4 2.2 9 7.5 9 13.7 0 3.7-.9 7.2-2.6 10.3M41.5 25c2.1 2.4 3.4 5.5 3.4 9 0 3.5-1 6.7-2.7 9.5M32 24c4.4 0 8 3.6 8 8 0 4.5-1.1 8.8-3.1 12.6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="32" cy="32" r="2.2" fill="#ef4444" />
        </svg>
      );
    case "badge":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <path
            d="M32 10l18 7.5v14.8c0 11.4-7.7 20.5-18 23.7-10.3-3.2-18-12.3-18-23.7V17.5L32 10z"
            fill="rgba(220,38,38,0.12)"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M32 19l3.2 6.5 7.2 1-5.2 5.1 1.2 7.2L32 35.4l-6.4 3.4 1.2-7.2-5.2-5.1 7.2-1L32 19z"
            stroke="#ef4444"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "watch":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <rect x="24" y="8" width="16" height="9" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="24" y="47" width="16" height="9" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="15" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="32" cy="32" r="10.5" stroke="#ef4444" strokeWidth="1.3" strokeDasharray="2.5 2.5" />
          <path d="M32 25v7l5 3" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "key":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <circle cx="21" cy="32" r="10" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="21" cy="32" r="4" stroke="#ef4444" strokeWidth="1.8" />
          <path d="M31 32h23M45 32v7M52 32v5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case "dossier":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <path
            d="M12 18h14l4 5h22v26H12V18z"
            fill="rgba(220,38,38,0.1)"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M20 33h18M20 40h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="44" cy="37" r="4.5" stroke="#ef4444" strokeWidth="1.7" />
        </svg>
      );
    case "footprint":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <ellipse cx="26" cy="24" rx="9" ry="13" stroke="currentColor" strokeWidth="2.1" />
          <path
            d="M20 41h12l-1.5 11a4.5 4.5 0 01-9 0L20 41z"
            fill="rgba(220,38,38,0.18)"
            stroke="#ef4444"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M40 16l6 4m-3 7l7 1m-5 8l6 4" stroke="#ef4444" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "radar":
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
          <circle cx="32" cy="32" r="12" stroke="#ef4444" strokeWidth="1.6" />
          <path d="M32 8v8M32 48v8M8 32h8M48 32h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="32" cy="32" r="3" fill="#ef4444" />
        </svg>
      );
  }
}

const FloatingToolsLayer = memo(function FloatingToolsLayer({
  toolsContainerRef,
}: {
  toolsContainerRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={toolsContainerRef} className="absolute inset-0 overflow-hidden">
      {FLOATING_TOOLS.map((tool) => (
        <div
          key={tool.id}
          data-depth={tool.depth}
          className="absolute"
          style={{
            top: `${tool.topPct}%`,
            left: `${tool.leftPct}%`,
          }}
        >
          <div style={{ transform: `rotate(${tool.rotate}deg)` }}>
            <div
              className={`text-slate-100 ${tool.floatVariant}`}
              style={{
                width: tool.size,
                height: tool.size,
                opacity: tool.opacity,
                animationDuration: tool.duration,
                animationDelay: tool.delay,
              }}
            >
              <DetectiveToolGlyph kind={tool.kind} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});

export default function ReactiveBackground({
  activeTab,
  phoneMode = false,
}: ReactiveBackgroundProps) {
  const palette = TAB_PALETTES[activeTab] || TAB_PALETTES.all;

  const primaryOrbRef = useRef<HTMLDivElement>(null);
  const secondaryOrbRef = useRef<HTMLDivElement>(null);
  const bgPhotoPrimaryRef = useRef<HTMLDivElement>(null);
  const meshLayerRef = useRef<HTMLDivElement>(null);
  const toolsContainerRef = useRef<HTMLDivElement>(null);
  const rippleTimersRef = useRef<number[]>([]);
  const [ripples, setRipples] = useState<RippleItem[]>([]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    if (reducedMotion || phoneMode || isCoarsePointer) return;

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.34;
    let currentX = targetX;
    let currentY = targetY;
    let scrollTarget = window.scrollY;
    let scrollCurrent = scrollTarget;
    let rafId = 0;

    const applyTransforms = () => {
      rafId = 0;
      if (document.hidden) return;
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      const ds = scrollTarget - scrollCurrent;

      currentX += dx * 0.12;
      currentY += dy * 0.12;
      scrollCurrent += ds * 0.12;

      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;
      const normX = currentX / vw - 0.5;
      const normY = currentY / vh - 0.5;
      const scrollShift = Math.min(scrollCurrent * 0.08, 160);

      if (primaryOrbRef.current) {
        primaryOrbRef.current.style.transform = `translate3d(${currentX - 360}px, ${
          currentY - 360
        }px, 0)`;
      }

      if (secondaryOrbRef.current) {
        const counterX = vw * 0.5 - normX * 220 - 320;
        const counterY = vh * 0.52 - normY * 180 - scrollShift * 0.45 - 320;
        secondaryOrbRef.current.style.transform = `translate3d(${counterX}px, ${counterY}px, 0)`;
      }

      if (bgPhotoPrimaryRef.current) {
        bgPhotoPrimaryRef.current.style.transform = `translate3d(${-normX * 22}px, ${
          -normY * 18 - scrollShift * 0.14
        }px, 0) scale(1.06)`;
      }

      if (meshLayerRef.current) {
        meshLayerRef.current.style.transform = `translate3d(${-normX * 20}px, ${
          -normY * 20 - scrollShift * 0.2
        }px, 0)`;
      }

      if (toolsContainerRef.current) {
        const children = toolsContainerRef.current.children;
        for (let i = 0; i < children.length; i++) {
          const el = children[i] as HTMLElement;
          const depth = Number(el.dataset.depth || "1");
          const moveX = -normX * 52 * depth;
          const moveY = -normY * 44 * depth - scrollShift * 0.28 * depth;
          el.style.transform = `translate3d(${moveX}px, ${moveY}px, 0)`;
        }
      }

      if (Math.abs(dx) > 0.6 || Math.abs(dy) > 0.6 || Math.abs(ds) > 0.6) {
        rafId = requestAnimationFrame(applyTransforms);
      }
    };

    const scheduleFrame = () => {
      if (!rafId && !document.hidden) {
        rafId = requestAnimationFrame(applyTransforms);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      scheduleFrame();
    };

    const handleScroll = () => {
      scrollTarget = window.scrollY;
      scheduleFrame();
    };

    const handlePointerDown = (e: PointerEvent) => {
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-2), { id, x: e.clientX, y: e.clientY }]);
      const timerId = window.setTimeout(() => {
        rippleTimersRef.current = rippleTimersRef.current.filter((t) => t !== timerId);
        setRipples((prev) => prev.filter((item) => item.id !== id));
      }, 750);
      rippleTimersRef.current.push(timerId);
    };

    scheduleFrame();
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("pointerdown", handlePointerDown);
      if (rafId) cancelAnimationFrame(rafId);
      rippleTimersRef.current.forEach((t) => window.clearTimeout(t));
      rippleTimersRef.current = [];
    };
  }, [phoneMode]);

  const tabCharacterArt: Record<ReactiveBackgroundProps["activeTab"], string> = {
    all: "/assets/aistudio/image_acbfe2df.png",
    episodes: "/assets/aistudio/image_b7b068f4.png",
    movies: "/assets/aistudio/image_ce65e45b.png",
    specials: "/assets/aistudio/image_2c7f09d7.png",
    characters: "/assets/aistudio/image_94e5c9d4.png",
    news: "/assets/aistudio/image_5f1ffbf4.png",
    stats: "/assets/aistudio/image_409d76cf.png",
  };
  const activeCharacterBackdrop = tabCharacterArt[activeTab] || tabCharacterArt.all;

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{ contain: "strict" }}
      aria-hidden="true"
    >
      {/* Blended Parallax Key Visual */}
      <div
        ref={bgPhotoPrimaryRef}
        className="absolute -inset-8 will-change-transform"
        style={{
          WebkitMaskImage:
            "radial-gradient(ellipse 90% 84% at 54% 44%, rgba(0,0,0,1) 28%, rgba(0,0,0,0.6) 64%, transparent 100%)",
          maskImage:
            "radial-gradient(ellipse 90% 84% at 54% 44%, rgba(0,0,0,1) 28%, rgba(0,0,0,0.6) 64%, transparent 100%)",
        }}
      >
        <img
          src="/assets/aistudio/image_51ed4983.png"
          alt="خلفية المحقق كونان"
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover object-[center_20%] opacity-[0.26] saturate-95 contrast-110"
        />
      </div>

      {/* Subtle Tab-Synced Character Atmosphere Layer (blended smoothly) */}
      <div
        className="absolute inset-y-0 end-0 w-[44vw] max-w-[540px] opacity-[0.11] transition-opacity duration-500"
        style={{
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 75% at 62% 38%, rgba(0,0,0,1) 18%, rgba(0,0,0,0.45) 54%, transparent 88%)",
          maskImage:
            "radial-gradient(ellipse 75% 75% at 62% 38%, rgba(0,0,0,1) 18%, rgba(0,0,0,0.45) 54%, transparent 88%)",
        }}
      >
        <img
          src={activeCharacterBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover object-top saturate-90"
        />
      </div>

      {/* Measured Dual-Tone Vignette & Scrim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 88% 82% at 52% 45%, rgba(7,9,14,0.32) 0%, rgba(7,9,14,0.66) 64%, rgba(7,9,14,0.92) 100%), linear-gradient(180deg, rgba(7,9,14,0.58) 0%, transparent 28%, rgba(7,9,14,0.85) 100%)",
        }}
      />

      {/* Top ambient wash synced to active tab */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(ellipse 85% 55% at 50% -10%, ${palette.ambient}, transparent 72%)`,
        }}
      />

      {/* Subtle forensic coordinate grid */}
      <div
        ref={meshLayerRef}
        className="absolute -inset-12 opacity-[0.045] will-change-transform"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(248,113,113,0.75) 1px, transparent 0)",
          backgroundSize: "34px 34px",
        }}
      />

      {/* Slow rotating crimson detective radar ring */}
      {!phoneMode && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[880px] h-[880px] opacity-[0.06]">
          <div
            className="w-full h-full rounded-full border border-red-500/40 reactive-radar-spin"
            style={{
              background:
                "conic-gradient(from 0deg, rgba(220,38,38,0.4) 0deg, rgba(220,38,38,0.06) 45deg, transparent 90deg, transparent 360deg)",
            }}
          />
        </div>
      )}

      {/* Primary cursor-following crimson spotlight (pure gradient without heavy blur filter) */}
      {!phoneMode && (
        <div
          ref={primaryOrbRef}
          className="absolute top-0 left-0 w-[720px] h-[720px] rounded-full will-change-transform"
          style={{
            background: `radial-gradient(circle, ${palette.primary} 0%, transparent 66%)`,
          }}
        />
      )}

      {/* Counter-parallax secondary aura */}
      {!phoneMode && (
        <div
          ref={secondaryOrbRef}
          className="absolute top-0 left-0 w-[640px] h-[640px] rounded-full will-change-transform"
          style={{
            background: `radial-gradient(circle, ${palette.secondary} 0%, transparent 68%)`,
          }}
        />
      )}

      {/* Bottom crimson aurora gradient */}
      <div
        className="absolute -bottom-36 inset-x-0 h-[380px] opacity-65"
        style={{
          background: `radial-gradient(ellipse 68% 72% at 50% 100%, ${palette.primary}, transparent 72%)`,
        }}
      />

      {/* Lightweight Floating Detective Investigation Tools Layer */}
      {!phoneMode && <FloatingToolsLayer toolsContainerRef={toolsContainerRef} />}

      {/* Interactive pointer-down crimson radar ripples */}
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className="reactive-bg-ripple absolute rounded-full border border-red-500/35"
          style={{
            left: ripple.x - 140,
            top: ripple.y - 140,
            width: 280,
            height: 280,
            background: `radial-gradient(circle, ${palette.pulse} 0%, transparent 70%)`,
          }}
        />
      ))}
    </div>
  );
}
