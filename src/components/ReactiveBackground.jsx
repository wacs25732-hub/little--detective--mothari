import { useEffect, useRef } from "react";
import { createDetectiveBackgroundEngine } from "../lib/detectiveBackgroundEngine.js";

const QURANIC_DUA_LANES = [
  {
    top: "12%",
    speed: 48,
    direction: "left",
    sizeClass: "text-xl sm:text-2xl lg:text-3xl",
    soft: false,
    items: [
      { text: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ", ref: "البقرة: ٢٠١" },
      { text: "رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي", ref: "طه: ٢٥-٢٦" },
      { text: "رَّبِّ زِدْنِي عِلْمًا", ref: "طه: ١١٤" },
    ],
  },
  {
    top: "31%",
    speed: 38,
    direction: "right",
    sizeClass: "text-lg sm:text-xl lg:text-2xl",
    soft: true,
    items: [
      { text: "لَا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ", ref: "الأنبياء: ٨٧" },
      { text: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", ref: "آل عمران: ١٧٣" },
      { text: "رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنتَ السَّمِيعُ الْعَلِيمُ", ref: "البقرة: ١٢٧" },
    ],
  },
  {
    top: "51%",
    speed: 44,
    direction: "left",
    sizeClass: "text-xl sm:text-2xl lg:text-3xl",
    soft: false,
    items: [
      { text: "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً إِنَّكَ أَنتَ الْوَهَّابُ", ref: "آل عمران: ٨" },
      { text: "رَّبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا", ref: "الإسراء: ٢٤" },
    ],
  },
  {
    top: "71%",
    speed: 36,
    direction: "right",
    sizeClass: "text-lg sm:text-xl lg:text-2xl",
    soft: true,
    items: [
      { text: "رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا", ref: "الفرقان: ٧٤" },
      { text: "رَبِّ إِنِّي لِمَا أَنزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ", ref: "القصص: ٢٤" },
    ],
  },
  {
    top: "89%",
    speed: 46,
    direction: "left",
    sizeClass: "text-lg sm:text-xl lg:text-2xl",
    soft: false,
    items: [
      { text: "رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَثَبِّتْ أَقْدَامَنَا", ref: "البقرة: ٢٥٠" },
      { text: "رَبِّ أَوْزِعْنِي أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَىٰ وَالِدَيَّ", ref: "النمل: ١٩" },
      { text: "رَبِّ هَبْ لِي حُكْمًا وَأَلْحِقْنِي بِالصَّالِحِينَ", ref: "الشعراء: ٨٣" },
    ],
  },
];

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
  const trackRefs = useRef([]);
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

  useEffect(() => {
    const offsets = QURANIC_DUA_LANES.map((lane) => (lane.direction === "right" ? -600 : 0));
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      for (let i = 0; i < QURANIC_DUA_LANES.length; i += 1) {
        const el = trackRefs.current[i];
        if (!el) continue;
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth <= 0) continue;

        const lane = QURANIC_DUA_LANES[i];
        let next = offsets[i];

        if (lane.direction === "right") {
          next += lane.speed * dt;
          if (next >= 0) next -= halfWidth;
          if (next < -halfWidth) next = -halfWidth + (next % halfWidth);
        } else {
          next -= lane.speed * dt;
          if (next <= -halfWidth) next += halfWidth;
          if (next > 0) next -= halfWidth;
        }

        offsets[i] = next;
        el.style.transform = `translate3d(${next.toFixed(1)}px, 0, 0)`;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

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
            "radial-gradient(ellipse 88% 82% at 52% 45%, rgba(7,9,14,0.56) 0%, rgba(7,9,14,0.78) 64%, rgba(7,9,14,0.95) 100%), linear-gradient(180deg, rgba(7,9,14,0.72) 0%, rgba(7,9,14,0.35) 30%, rgba(7,9,14,0.9) 100%)",
        }}
      />

      {/* JavaScript Canvas 2D Layer: Radar Sweep, Forensic Grid, Clue Threads, Floating Tools & Ripples */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Smooth Continuously Scrolling Quranic Supplications in Background */}
      <div className="quran-bg-layer" aria-hidden="true">
        {QURANIC_DUA_LANES.map((lane, laneIdx) => (
          <div
            key={`dua-lane-${laneIdx}`}
            className="quran-bg-lane"
            style={{ top: lane.top }}
          >
            <div
              ref={(el) => {
                trackRefs.current[laneIdx] = el;
              }}
              className="quran-bg-track"
            >
              {[0, 1].map((dupIdx) => (
                <div key={`dup-${laneIdx}-${dupIdx}`} className="inline-flex items-center shrink-0">
                  {lane.items.map((item, itemIdx) => (
                    <span
                      key={`dua-${laneIdx}-${dupIdx}-${itemIdx}`}
                      dir="rtl"
                      className={`quran-bg-phrase ${lane.soft ? "quran-bg-phrase-soft" : ""} ${
                        phoneMode ? "text-base sm:text-lg" : lane.sizeClass
                      }`}
                    >
                      <span className="quran-bg-ornament">﴿</span>
                      <span>{item.text}</span>
                      <span className="quran-bg-ornament">﴾</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
