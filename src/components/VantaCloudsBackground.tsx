import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import CLOUDS from "vanta/dist/vanta.clouds.min";

interface VantaEffectInstance {
  resize?: () => void;
  destroy: () => void;
  animationLoop?: () => void;
  isOnScreen?: () => boolean;
  req?: number;
  width?: number;
  height?: number;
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
    let intersectionObserver: IntersectionObserver | null = null;
    let resizeRafId: number | null = null;
    let lastW = el.clientWidth;
    let lastH = el.clientHeight;
    let isInViewport = true;
    let destroyed = false;

    const isCoarsePointer =
      window.matchMedia?.("(pointer: coarse)")?.matches ?? window.innerWidth < 768;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    // Cap effective pixelRatio to keep cloud fragment shader smooth without GPU stalls
    const desktopScale = Math.max(1.25, dpr / 1.1);
    const mobileScale = Math.max(2.2, dpr / 0.75);

    const syncPlaybackState = () => {
      if (!effect || destroyed) return;
      const shouldRun = isInViewport && !document.hidden;
      if (!shouldRun) {
        if (typeof effect.req === "number") {
          window.cancelAnimationFrame(effect.req);
          effect.req = undefined;
        }
      } else if (typeof effect.req !== "number" && typeof effect.animationLoop === "function") {
        effect.animationLoop();
      }
    };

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
        mouseControls: !isCoarsePointer,
        touchControls: false,
        gyroControls: false,
        minHeight: 240,
        minWidth: 240,
        scale: desktopScale,
        scaleMobile: mobileScale,
        skyColor: isDark ? 0x181c22 : 0xd6e5f2,
        cloudColor: isDark ? 0x39414d : 0xf7f5f0,
        cloudShadowColor: isDark ? 0x12151a : 0xb5c6d8,
        sunColor: isDark ? 0xd97757 : 0xf2c2a2,
        sunGlareColor: isDark ? 0xe69478 : 0xe9a384,
        sunlightColor: isDark ? 0xd97757 : 0xfff8f2,
        speed: 0.75,
      });

      if (effect) {
        // Override Vanta's window.pageYOffset check so nested scroll containers pause cleanly
        effect.isOnScreen = () => isInViewport && !document.hidden;

        // Throttle mobile/coarse frames to ~30fps so UI interactions stay responsive
        if (isCoarsePointer && typeof effect.animationLoop === "function") {
          const origLoop = effect.animationLoop;
          let lastRenderTs = 0;
          const throttledLoop = () => {
            if (destroyed || !effect) return;
            if (!isInViewport || document.hidden) {
              effect.req = undefined;
              return;
            }
            const now = performance.now();
            if (now - lastRenderTs >= 32) {
              lastRenderTs = now;
              origLoop();
            } else {
              effect.req = window.requestAnimationFrame(throttledLoop);
            }
          };
          effect.animationLoop = throttledLoop;
        }
      }

      if (typeof IntersectionObserver !== "undefined") {
        intersectionObserver = new IntersectionObserver(
          (entries) => {
            const visible = entries.some((entry) => entry.isIntersecting);
            if (visible !== isInViewport) {
              isInViewport = visible;
              syncPlaybackState();
            }
          },
          { threshold: 0.01 }
        );
        intersectionObserver.observe(el);
      }

      document.addEventListener("visibilitychange", syncPlaybackState);

      if (typeof ResizeObserver !== "undefined" && effect) {
        resizeObserver = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          const nextW = rect ? Math.round(rect.width) : el.clientWidth;
          const nextH = rect ? Math.round(rect.height) : el.clientHeight;
          // Ignore tiny height jitter caused by mobile address bar transitions during scroll
          if (Math.abs(nextW - lastW) < 4 && Math.abs(nextH - lastH) < 48) {
            return;
          }
          lastW = nextW;
          lastH = nextH;
          if (resizeRafId !== null) window.cancelAnimationFrame(resizeRafId);
          resizeRafId = window.requestAnimationFrame(() => {
            resizeRafId = null;
            if (!destroyed) effect?.resize?.();
          });
        });
        resizeObserver.observe(el);
      }
    } catch {
      setFallbackMode(true);
    }

    return () => {
      destroyed = true;
      if (resizeRafId !== null) window.cancelAnimationFrame(resizeRafId);
      document.removeEventListener("visibilitychange", syncPlaybackState);
      intersectionObserver?.disconnect();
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
      className={`pointer-events-none absolute inset-0 overflow-hidden contain-strict ${className}`}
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
