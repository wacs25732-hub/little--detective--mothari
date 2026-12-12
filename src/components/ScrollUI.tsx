import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Language, t } from "../lib/i18n";

/** Reading-progress bar + back-to-top button. Isolated so scrolling never re-renders the whole app. */
export default function ScrollUI({ language, phoneMode = false }: { language: Language; phoneMode?: boolean }) {
  const barRef = useRef<HTMLDivElement>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
      setShowTop(y > 600);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div className="fixed top-0 inset-x-0 h-0.5 z-[70] pointer-events-none" aria-hidden="true">
        <div
          ref={barRef}
          className="h-full w-full bg-gradient-to-r from-red-700 via-red-500 to-red-400 origin-left rtl:origin-right"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label={t(language, "backToTop")}
        title={t(language, "backToTop")}
        className={`fixed z-[60] w-11 h-11 rounded-full bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/40 flex items-center justify-center transition-all duration-300 cursor-pointer ${
          phoneMode ? "bottom-20 end-3.5" : "bottom-5 end-5"
        } ${showTop ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"}`}
      >
        <ArrowUp className="w-5 h-5" />
      </button>
    </>
  );
}
