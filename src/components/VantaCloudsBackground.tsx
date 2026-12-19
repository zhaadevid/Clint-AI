import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import CLOUDS from "vanta/dist/vanta.clouds.min";

interface VantaEffectInstance {
  resize?: () => void;
  destroy: () => void;
}

type VantaCloudsFactory = (options: Record<string, unknown>) => VantaEffectInstance;

function hasWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

export interface VantaCloudsBackgroundProps {
  isDark: boolean;
  className?: string;
}

export const VantaCloudsBackground: React.FC<VantaCloudsBackgroundProps> = ({
  isDark,
  className = "",
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof window === "undefined") return;

    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (prefersReduced || !hasWebGLSupport()) {
      setFallbackMode(true);
      return;
    }

    setFallbackMode(false);
    let effect: VantaEffectInstance | null = null;
    let resizeObserver: ResizeObserver | null = null;

    try {
      const mod = CLOUDS as unknown as
        | VantaCloudsFactory
        | { default?: VantaCloudsFactory };
      const factory =
        typeof mod === "function"
          ? mod
          : typeof mod?.default === "function"
            ? mod.default
            : null;

      if (!factory) {
        setFallbackMode(true);
        return;
      }

      effect = factory({
        el,
        THREE,
        mouseControls: true,
        touchControls: true,
        gyroControls: false,
        minHeight: 240,
        minWidth: 240,
        skyColor: isDark ? 0x181c22 : 0xd6e5f2,
        cloudColor: isDark ? 0x39414d : 0xf7f5f0,
        cloudShadowColor: isDark ? 0x12151a : 0xb5c6d8,
        sunColor: isDark ? 0xd97757 : 0xf2c2a2,
        sunGlareColor: isDark ? 0xe69478 : 0xe9a384,
        sunlightColor: isDark ? 0xd97757 : 0xfff8f2,
        speed: 0.85,
      });

      if (typeof ResizeObserver !== "undefined" && effect) {
        resizeObserver = new ResizeObserver(() => {
          effect?.resize?.();
        });
        resizeObserver.observe(el);
      }
    } catch {
      setFallbackMode(true);
    }

    return () => {
      resizeObserver?.disconnect();
      try {
        effect?.destroy();
      } catch {
        // Ignore cleanup errors if WebGL context already lost
      }
    };
  }, [isDark]);

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <div
        ref={hostRef}
        className="absolute inset-0 h-full w-full"
        style={
          fallbackMode
            ? {
                background: isDark
                  ? "radial-gradient(ellipse 90% 70% at 50% 24%, rgba(217,119,87,0.16) 0%, rgba(28,33,40,0.92) 56%, #151515 100%)"
                  : "radial-gradient(ellipse 90% 70% at 50% 24%, rgba(255,255,255,0.95) 0%, rgba(214,229,242,0.82) 54%, #FAF9F5 100%)",
              }
            : undefined
        }
      />
    </div>
  );
};

export default VantaCloudsBackground;
