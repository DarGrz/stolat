"use client";

import React from "react";
import { motion } from "framer-motion";

interface BalloonSvgProps {
  variant: "gold" | "navy" | "champagne";
  className?: string;
}

function BalloonSvg({ variant, className = "w-16 h-28" }: BalloonSvgProps) {
  const gradId = `balloon-${variant}`;
  const colors =
    variant === "gold"
      ? { top: "#FFF3CC", mid: "#E5B45D", bot: "#9C611B" }
      : variant === "champagne"
        ? { top: "#FFF9E8", mid: "#E8C98B", bot: "#B78B45" }
        : { top: "#2B517A", mid: "#152F4E", bot: "#081422" };

  return (
    <svg
      viewBox="0 0 80 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor={colors.top} />
          <stop offset="55%" stopColor={colors.mid} />
          <stop offset="100%" stopColor={colors.bot} />
        </radialGradient>
      </defs>
      {/* Balloon body */}
      <path
        d="M40 8C20 8 8 24 8 44C8 65 24 80 37 86L34 91H46L43 86C56 80 72 65 72 44C72 24 60 8 40 8Z"
        fill={`url(#${gradId})`}
      />
      {/* Specular highlight */}
      <ellipse
        cx="26"
        cy="30"
        rx="6"
        ry="12"
        transform="rotate(-20 26 30)"
        fill="rgba(255,255,255,0.32)"
      />
      {/* Curling string */}
      <path
        d="M40 91C36 102 45 110 39 121C35 129 41 135 38 139"
        stroke="rgba(232,201,139,0.55)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HeroBalloons() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-[5] overflow-hidden"
    >
      {/* Left side balloons */}
      <motion.div
        animate={{ y: [0, -14, 0], rotate: [-3, 3, -3] }}
        transition={{ duration: 6.2, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-3 -left-3 sm:top-14 sm:-left-4 lg:left-2 opacity-80 sm:opacity-85"
      >
        <BalloonSvg variant="gold" className="w-10 h-18 sm:w-14 sm:h-24 lg:w-20 lg:h-36 drop-shadow-xl" />
      </motion.div>

      <motion.div
        animate={{ y: [0, -18, 0], rotate: [2, -4, 2] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        className="hidden md:block absolute top-36 left-5 lg:left-14 opacity-70"
      >
        <BalloonSvg variant="navy" className="w-11 h-20 lg:w-14 lg:h-24 drop-shadow-lg" />
      </motion.div>

      {/* Right side balloons */}
      <motion.div
        animate={{ y: [0, -16, 0], rotate: [3, -3, 3] }}
        transition={{ duration: 6.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
        className="absolute top-4 -right-3 sm:top-16 sm:-right-4 lg:right-3 opacity-80 sm:opacity-85"
      >
        <BalloonSvg variant="champagne" className="w-10 h-18 sm:w-14 sm:h-24 lg:w-20 lg:h-36 drop-shadow-xl" />
      </motion.div>

      <motion.div
        animate={{ y: [0, -12, 0], rotate: [-2, 4, -2] }}
        transition={{ duration: 5.8, repeat: Infinity, ease: "easeInOut", delay: 1.1 }}
        className="hidden xl:block absolute top-44 right-14 opacity-70"
      >
        <BalloonSvg variant="gold" className="w-12 h-22 drop-shadow-lg" />
      </motion.div>
    </div>
  );
}
