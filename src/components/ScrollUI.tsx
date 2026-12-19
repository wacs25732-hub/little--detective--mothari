import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Language, t } from "../lib/i18n";

/** Reading-progress bar + back-to-top button. Isolated so scrolling never re-renders the whole app. */
export default function ScrollUI({ language, phoneMode = false }: { language: Language; phoneMode?: boolean }) {
  const barRef = useRef<HTMLDivElement>(null);
  const showTopRef = useRef(false);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let raf = 0;
    const threshold = phoneMode ? 360 : 520;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${max > 0 ? Math.min(Math.max(y / max, 0), 1) : 0})`;
      }
      const nextShow = y > threshold;
      if (nextShow !== showTopRef.current) {
        showTopRef.current = nextShow;
        setShowTop(nextShow);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [phoneMode]);

  return (
    <>
      <div className="fixed top-0 inset-x-0 h-[2.5px] z-[110] pointer-events-none" aria-hidden="true">
        <div
          ref={barRef}
          className="h-full w-full bg-gradient-to-r from-red-700 via-red-500 to-rose-400 origin-left rtl:origin-right transition-transform duration-75 ease-out will-change-transform shadow-[0_0_8px_rgba(239,68,68,0.5)]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label={t(language, "backToTop")}
        title={t(language, "backToTop")}
        className={`fixed z-[92] w-11 h-11 rounded-full bg-red-600/95 hover:bg-red-500 active:scale-90 text-white border border-red-400/40 backdrop-blur-md shadow-[0_8px_24px_rgba(220,38,38,0.45)] flex items-center justify-center transition-all duration-250 ease-out cursor-pointer ${
          phoneMode
            ? "phone-btt-lift bottom-[calc(5.85rem+env(safe-area-inset-bottom,0px)+var(--safe-bottom-offset,0px))] end-3.5"
            : "bottom-5 end-5"
        } ${
          showTop
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 translate-y-3 scale-90 pointer-events-none"
        }`}
      >
        <ArrowUp className="w-5 h-5" />
      </button>
    </>
  );
}
