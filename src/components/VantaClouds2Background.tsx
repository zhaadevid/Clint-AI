import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import CLOUDS2 from "vanta/dist/vanta.clouds2.min";

interface VantaEffectInstance {
  resize?: () => void;
  destroy: () => void;
}

type VantaClouds2Factory = (options: Record<string, unknown>) => VantaEffectInstance;

let cachedNoiseDataUrl: string | null = null;

function createSeamlessNoiseDataUrl(): string {
  if (cachedNoiseDataUrl) return cachedNoiseDataUrl;
  if (typeof document === "undefined") return "";

  const size = 256;
  const grid = 32;
  const lattice = new Float32Array(grid * grid);

  // Deterministic PRNG so cloud silhouettes are well-formed and reproducible
  let seed = 133742;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < lattice.length; i++) {
    lattice[i] = nextRand();
  }

  const sampleTileable = (x: number, y: number, freq: number): number => {
    const gx = (x / size) * freq;
    const gy = (y / size) * freq;
    const x0 = Math.floor(gx) % freq;
    const y0 = Math.floor(gy) % freq;
    const x1 = (x0 + 1) % freq;
    const y1 = (y0 + 1) % freq;
    const tx = gx - Math.floor(gx);
    const ty = gy - Math.floor(gy);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);

    const v00 = lattice[(y0 % grid) * grid + (x0 % grid)];
    const v10 = lattice[(y0 % grid) * grid + (x1 % grid)];
    const v01 = lattice[(y1 % grid) * grid + (x0 % grid)];
    const v11 = lattice[(y1 % grid) * grid + (x1 % grid)];

    const ix0 = v00 + (v10 - v00) * sx;
    const ix1 = v01 + (v11 - v01) * sx;
    return ix0 + (ix1 - ix0) * sy;
  };

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = sampleTileable(x, y, 8) * 0.55;
      const n2 = sampleTileable(x + 7, y + 13, 16) * 0.30;
      const n3 = sampleTileable(x + 19, y + 5, 32) * 0.15;
      const val = Math.max(0, Math.min(255, Math.round((n1 + n2 + n3) * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  cachedNoiseDataUrl = canvas.toDataURL("image/png");
  return cachedNoiseDataUrl;
}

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

export interface VantaClouds2BackgroundProps {
  isDark: boolean;
  className?: string;
}

export const VantaClouds2Background: React.FC<VantaClouds2BackgroundProps> = ({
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
      const mod = CLOUDS2 as unknown as VantaClouds2Factory | { default?: VantaClouds2Factory };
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

      const noiseUrl = createSeamlessNoiseDataUrl();

      effect = factory({
        el,
        THREE,
        mouseControls: true,
        touchControls: true,
        gyroControls: false,
        minHeight: 240,
        minWidth: 240,
        scale: 1.0,
        scaleMobile: 2.0,
        speed: 0.72,
        texturePath: noiseUrl,
        backgroundColor: isDark ? 0x151412 : 0xf6f3eb,
        skyColor: isDark ? 0x201e1b : 0xebe3d5,
        cloudColor: isDark ? 0x432f27 : 0xd6b8a8,
        lightColor: isDark ? 0xd97757 : 0xfffcf6,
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
                  ? "radial-gradient(ellipse 90% 70% at 50% 18%, rgba(217,119,87,0.22) 0%, rgba(34,31,28,0.92) 56%, #151515 100%)"
                  : "radial-gradient(ellipse 90% 70% at 50% 18%, rgba(217,119,87,0.16) 0%, rgba(244,240,231,0.95) 56%, #FAF9F5 100%)",
              }
            : undefined
        }
      />
    </div>
  );
};

export default VantaClouds2Background;
