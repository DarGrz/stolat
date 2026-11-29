import React from "react";

interface LogoProps {
  className?: string;
  showSubtitle?: boolean;
}

export function Logo({ className = "h-11 w-auto", showSubtitle = false }: LogoProps) {
  return (
    <div className={`inline-flex flex-col items-start select-none ${showSubtitle ? "items-center" : ""}`}>
      <div className="inline-flex items-center gap-1.5 sm:gap-2.5">
        <svg
          viewBox="0 0 64 64"
          className={className}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="slcGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFE5A8" />
              <stop offset="50%" stopColor="#E6B86A" />
              <stop offset="100%" stopColor="#B87A2B" />
            </linearGradient>
          </defs>
          {/* Crown */}
          <path
            d="M17 17L22 9L30 14L38 7L44 15L49 10L46 21H18L17 17Z"
            stroke="url(#slcGold)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            fill="rgba(230,184,106,0.18)"
          />
          <circle cx="22" cy="8.5" r="1.8" fill="#FFE5A8" />
          <circle cx="38" cy="6.5" r="2" fill="#FFE5A8" />
          <circle cx="49.5" cy="9.5" r="1.8" fill="#FFE5A8" />
          {/* Musical Note */}
          <path
            d="M23 47V25.5L47 21.5V43"
            stroke="url(#slcGold)"
            strokeWidth="4.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M23 26L47 22V28.5L23 32.5V26Z"
            fill="url(#slcGold)"
          />
          <ellipse
            cx="17.5"
            cy="47.5"
            rx="7.5"
            ry="5.5"
            transform="rotate(-18 17.5 47.5)"
            fill="url(#slcGold)"
          />
          <ellipse
            cx="41.5"
            cy="43.5"
            rx="7.5"
            ry="5.5"
            transform="rotate(-18 41.5 43.5)"
            fill="url(#slcGold)"
          />
        </svg>
        <span className="text-lg sm:text-[1.65rem] font-extrabold tracking-tight leading-none text-white">
          StoLat
          <span className="bg-gradient-to-b from-[#FFE5A8] via-[#E6B86A] to-[#B87A2B] bg-clip-text text-transparent">
            Ci
          </span>
          .pl
        </span>
      </div>
      {showSubtitle && (
        <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e8c98b]/90 text-center">
          Personalizowane piosenki z życzeniami
        </span>
      )}
    </div>
  );
}
