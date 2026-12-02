import React from "react";
import { cn } from "@/lib/utils";

interface FormaIconProps {
  className?: string;
  size?: number;
  variant?: "navy" | "ivory" | "gold" | "emerald";
}

export const FormaIcon: React.FC<FormaIconProps> = ({
  className,
  size = 32,
  variant = "navy",
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 transition-transform duration-200", className)}
      aria-label="FormaCV Icon"
    >
      {/* Background Document / Folio Base */}
      <rect
        x="6"
        y="4"
        width="28"
        height="32"
        rx="5"
        className={cn(
          variant === "ivory"
            ? "fill-slate-100"
            : "fill-[#172033] dark:fill-indigo-500"
        )}
      />

      {/* Top Folded Corner Cutout / Geometry */}
      <path
        d="M26 4H34V12L26 4Z"
        className={cn(
          variant === "ivory"
            ? "fill-slate-200"
            : "fill-[#232F46] dark:fill-indigo-700"
        )}
      />
      <path
        d="M26 4V10C26 11.1046 26.8954 12 28 12H34"
        className={cn(
          variant === "ivory"
            ? "stroke-indigo-500"
            : "stroke-indigo-400 dark:stroke-indigo-200"
        )}
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Architectural "F" Monogram Bars */}
      <path
        d="M12 13H24"
        className={cn(
          variant === "ivory"
            ? "stroke-slate-900"
            : "stroke-white"
        )}
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      <path
        d="M12 20H20"
        className={cn(
          variant === "ivory"
            ? "stroke-indigo-500"
            : "stroke-indigo-300 dark:stroke-indigo-100"
        )}
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      <path
        d="M12 13V28"
        className={cn(
          variant === "ivory"
            ? "stroke-slate-900"
            : "stroke-white"
        )}
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Emerald Seal */}
      <circle
        cx="27"
        cy="26"
        r="2.5"
        className="fill-emerald-400"
      />
    </svg>
  );
};

interface FormaLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  withTagline?: boolean;
  inverted?: boolean;
}

export const FormaLogo: React.FC<FormaLogoProps> = ({
  className,
  size = "md",
  withTagline = false,
  inverted = false,
}) => {
  const iconSize = size === "sm" ? 28 : size === "lg" ? 40 : 32;

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <FormaIcon
        size={iconSize}
        variant={inverted ? "ivory" : "navy"}
      />
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "font-semibold tracking-tight",
              size === "sm" ? "text-lg" : size === "lg" ? "text-2xl" : "text-xl",
              inverted
                ? "text-white"
                : "text-text-primary"
            )}
          >
            Forma
          </span>
          <span
            className={cn(
              "font-sans font-bold tracking-wider px-1.5 py-0.5 rounded text-[10px] uppercase border",
              inverted
                ? "bg-white/10 text-white/90 border-white/20"
                : "bg-indigo-500/15 text-indigo-400 border-indigo-500/30"
            )}
          >
            CV
          </span>
        </div>
        {withTagline && (
          <span
            className={cn(
              "text-[11px] font-sans tracking-normal mt-1",
              inverted
                ? "text-white/60"
                : "text-text-secondary"
            )}
          >
            Craft a career that gets noticed.
          </span>
        )}
      </div>
    </div>
  );
};
