import { useEffect, useRef } from "react";
import { createDetectiveBackgroundEngine } from "../lib/detectiveBackgroundEngine.js";

const TAB_CHARACTER_ART = {
  all: "/assets/aistudio/image_acbfe2df.png",
  episodes: "/assets/aistudio/image_b7b068f4.png",
  movies: "/assets/aistudio/image_ce65e45b.png",
  specials: "/assets/aistudio/image_2c7f09d7.png",
  characters: "/assets/aistudio/image_94e5c9d4.png",
  news: "/assets/aistudio/image_5f1ffbf4.png",
  stats: "/assets/aistudio/image_409d76cf.png",
  discussions: "/assets/aistudio/image_acbfe2df.png",
};

/**
 * @param {{ activeTab: "all" | "episodes" | "movies" | "specials" | "characters" | "news" | "stats" | "discussions"; phoneMode?: boolean }} props
 */
export default function ReactiveBackground({ activeTab, phoneMode = false }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const activeCharacterBackdrop = TAB_CHARACTER_ART[activeTab] || TAB_CHARACTER_ART.all;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const engine = createDetectiveBackgroundEngine(canvas, { activeTab, phoneMode });
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.updateOptions({ activeTab, phoneMode });
    }
  }, [activeTab, phoneMode]);

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{ contain: "strict" }}
      aria-hidden="true"
    >
      {/* Blended Detective Conan Key Artwork Backdrop */}
      <div
        className="absolute -inset-6"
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
          className="w-full h-full object-cover object-[center_20%] opacity-[0.24] saturate-95 contrast-110"
        />
      </div>

      {/* Subtle Tab-Synced Character Atmosphere Layer */}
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

      {/* Measured Dual-Tone Vignette & Scrim for Crisp Foreground Contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 88% 82% at 52% 45%, rgba(7,9,14,0.34) 0%, rgba(7,9,14,0.68) 64%, rgba(7,9,14,0.92) 100%), linear-gradient(180deg, rgba(7,9,14,0.58) 0%, transparent 28%, rgba(7,9,14,0.86) 100%)",
        }}
      />

      {/* JavaScript Canvas 2D Layer: Radar Sweep, Forensic Grid, Clue Threads, Floating Tools & Ripples */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
