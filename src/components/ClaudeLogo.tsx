import React from "react";

interface ClaudeLogoProps {
  className?: string;
  animated?: boolean;
}

/**
 * Primary ClinAI brand mark.
 */
export const ClaudeLogo: React.FC<ClaudeLogoProps> = ({
  className = "w-7 h-7",
  animated = false,
}) => {
  return (
    <img
      src="/assets/aistudio/clintai_12221f57.png"
      alt="ClinAI"
      draggable={false}
      className={`${className} rounded-[22%] object-cover select-none shrink-0 ${animated ? "animate-pulse" : ""}`}
    />
  );
};
