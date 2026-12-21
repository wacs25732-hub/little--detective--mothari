import { Language } from "../lib/i18n";

interface DetectiveBrandLogoProps {
  language: Language;
  phoneMode: boolean;
  brandNameAr?: string;
  brandNameEn?: string;
  onClick: () => void;
}

export default function DetectiveBrandLogo({
  language,
  phoneMode,
  brandNameAr,
  brandNameEn,
  onClick,
}: DetectiveBrandLogoProps) {
  const isAr = language === "ar";
  const rawName = isAr
    ? brandNameAr || "المتحري الصغير · Mothari"
    : brandNameEn || "Little Detective · Mothari";

  const parts = rawName
    .split("·")
    .map((p) => p.trim())
    .filter(Boolean);

  const primaryTitle =
    parts[0] || (isAr ? "المتحري الصغير" : "Little Detective");
  const secondaryTag =
    parts.length > 1
      ? parts.slice(1).join(" · ")
      : isAr
      ? "MOTHARI"
      : "MOTHARI";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${primaryTitle} — ${secondaryTag}`}
      className={`group font-display inline-flex items-center text-start whitespace-nowrap cursor-pointer min-w-0 focus:outline-none ${
        phoneMode ? "gap-2.5 min-h-[44px]" : "gap-3 shrink-0"
      }`}
    >
      {/* Bespoke Little Detective Emblem (Keyhole + Glasses + Glowing Lens + Bowtie) */}
      <span
        className={`brand-neon-emblem inline-flex items-center justify-center shrink-0 overflow-hidden ${
          phoneMode ? "w-9 h-9 rounded-xl" : "w-10 h-10 rounded-xl"
        }`}
      >
        <svg
          viewBox="0 0 40 40"
          className={phoneMode ? "w-7 h-7" : "w-8 h-8"}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="detectiveBowGrad" x1="11" y1="26" x2="29" y2="33" gradientUnits="userSpaceOnUse">
              <stop stopColor="#f87171" />
              <stop offset="0.5" stopColor="#ef4444" />
              <stop offset="1" stopColor="#b91c1c" />
            </linearGradient>
            <radialGradient id="detectiveLensGlint" cx="0.32" cy="0.3" r="0.7">
              <stop stopColor="#e0f2fe" stopOpacity="0.95" />
              <stop offset="0.55" stopColor="#38bdf8" stopOpacity="0.45" />
              <stop offset="1" stopColor="#0ea5e9" stopOpacity="0.06" />
            </radialGradient>
            <filter id="neonTinyGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="1.15" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle keyhole/target outer arc */}
          <circle
            cx="20"
            cy="20"
            r="16.5"
            stroke="#38bdf8"
            strokeOpacity="0.28"
            strokeWidth="0.9"
            strokeDasharray="3 3"
          />

          {/* Subtle detective hat silhouette brim hint */}
          <path
            d="M11 10.5C13.8 7.5 26.2 7.5 29 10.5"
            stroke="#e2e8f0"
            strokeOpacity="0.3"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          {/* Detective Round Glasses (Left & Right Lenses) */}
          <circle
            cx="13.5"
            cy="18.2"
            r="5.6"
            fill="url(#detectiveLensGlint)"
            stroke="#f8fafc"
            strokeWidth="1.65"
          />
          <circle
            cx="26.5"
            cy="18.2"
            r="5.6"
            fill="url(#detectiveLensGlint)"
            stroke="#f8fafc"
            strokeWidth="1.65"
          />

          {/* Glasses Bridge */}
          <path
            d="M19.1 18.2H20.9"
            stroke="#f8fafc"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Iconic Detective Lens Glint Slash */}
          <g filter="url(#neonTinyGlow)">
            <path
              d="M10.8 16.4L13.1 14.5"
              stroke="#bae6fd"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M23.8 16.4L26.1 14.5"
              stroke="#bae6fd"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle cx="15.8" cy="19.6" r="1.05" fill="#e0f2fe" />
            <circle cx="28.8" cy="19.6" r="1.05" fill="#e0f2fe" />
          </g>

          {/* Iconic Crimson Voice-Changing Bowtie */}
          <g filter="url(#neonTinyGlow)">
            <path
              d="M20 29.6L11.6 25.8C11.1 25.6 10.6 26 10.6 26.5V32.7C10.6 33.2 11.1 33.6 11.6 33.4L20 29.6Z"
              fill="url(#detectiveBowGrad)"
            />
            <path
              d="M20 29.6L28.4 25.8C28.9 25.6 29.4 26 29.4 26.5V32.7C29.4 33.2 28.9 33.6 28.4 33.4L20 29.6Z"
              fill="url(#detectiveBowGrad)"
            />
            <rect
              x="18.1"
              y="27.3"
              width="3.8"
              height="4.6"
              rx="1.2"
              fill="#fca5a5"
              fillOpacity="0.95"
              stroke="#dc2626"
              strokeWidth="0.9"
            />
          </g>
        </svg>
      </span>

      {/* Neon-Shadowed Platform Title Lockup */}
      <span className="flex flex-col leading-none min-w-0">
        <span
          className={`brand-neon-title font-extrabold tracking-tight truncate ${
            phoneMode ? "text-[15px]" : "text-[18px] sm:text-[19px]"
          }`}
        >
          {primaryTitle}
        </span>
        {!phoneMode && (
          <span className="brand-neon-sub mt-1 text-[10px] font-mono font-semibold tracking-[0.16em] uppercase truncate">
            {secondaryTag}
            <span aria-hidden="true" className="mx-1.5 opacity-55">
              ·
            </span>
            <span className={isAr ? "tracking-normal font-sans" : ""}>
              {isAr ? "أرشيف القضايا" : "CASE VAULT"}
            </span>
          </span>
        )}
      </span>
    </button>
  );
}
