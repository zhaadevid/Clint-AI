import React, { useEffect, useRef } from "react";
import { cn } from "../../lib/utils";

export interface SiriOrbProps {
  size?: string;
  className?: string;
  colors?: {
    bg?: string;
    c1?: string;
    c2?: string;
    c3?: string;
  };
  animationDuration?: number;
  paused?: boolean;
}

const DEFAULT_DURATION_SEC = 20;

const SiriOrb: React.FC<SiriOrbProps> = ({
  size,
  className,
  colors,
  animationDuration = DEFAULT_DURATION_SEC,
  paused = false,
}) => {
  const orbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = orbRef.current;
    if (!el) return;

    if (size) {
      el.style.width = size;
      el.style.height = size;
      const sizeValue = parseFloat(size);
      if (Number.isFinite(sizeValue) && sizeValue > 0) {
        const blurAmount = Math.max(sizeValue * 0.08, 8);
        const contrastAmount = Math.max(sizeValue * 0.003, 1.8);
        el.style.setProperty("--siri-blur", `${blurAmount}px`);
        el.style.setProperty("--siri-contrast", String(contrastAmount));
      }
    } else {
      el.style.removeProperty("width");
      el.style.removeProperty("height");
      el.style.removeProperty("--siri-blur");
      el.style.removeProperty("--siri-contrast");
    }

    if (colors?.bg) el.style.setProperty("--siri-bg", colors.bg);
    else el.style.removeProperty("--siri-bg");
    if (colors?.c1) el.style.setProperty("--siri-c1", colors.c1);
    else el.style.removeProperty("--siri-c1");
    if (colors?.c2) el.style.setProperty("--siri-c2", colors.c2);
    else el.style.removeProperty("--siri-c2");
    if (colors?.c3) el.style.setProperty("--siri-c3", colors.c3);
    else el.style.removeProperty("--siri-c3");
  }, [size, colors?.bg, colors?.c1, colors?.c2, colors?.c3]);

  useEffect(() => {
    const el = orbRef.current;
    if (!el || typeof el.getAnimations !== "function") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const safeDuration = Math.max(1.5, animationDuration || DEFAULT_DURATION_SEC);
    const rate = paused ? 0 : DEFAULT_DURATION_SEC / safeDuration;

    try {
      const animations = el.getAnimations({ subtree: true });
      for (const anim of animations) {
        anim.playbackRate = rate;
      }
    } catch {
      // Ignore if browser does not expose pseudo-element animations
    }
  }, [animationDuration, paused]);

  return (
    <div
      ref={orbRef}
      className={cn("siri-orb", paused && "siri-orb-paused", className)}
      aria-hidden="true"
    />
  );
};

export default SiriOrb;
