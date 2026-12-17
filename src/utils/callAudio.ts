import type { CallPace } from "../types/chat";

export function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export function createUnlockedAudioContext(sampleRate?: number): AudioContext | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    const ctx =
      typeof sampleRate === "number" && sampleRate > 0
        ? new Ctor({ sampleRate })
        : new Ctor();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => undefined);
    }
    return ctx;
  } catch {
    try {
      const ctx = new Ctor();
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => undefined);
      }
      return ctx;
    } catch {
      return null;
    }
  }
}

export function downsampleTo16k(
  input: Float32Array,
  inputSampleRate: number
): Float32Array {
  const targetRate = 16000;
  if (inputSampleRate === targetRate || inputSampleRate <= 0) return input;
  const ratio = inputSampleRate / targetRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outLength) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += input[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export function float32ToPcm16Base64(float32: Float32Array): string {
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function pcm16Base64ToAudioBuffer(
  ctx: AudioContext,
  base64: string,
  sampleRate = 24000
): AudioBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const buffer = ctx.createBuffer(1, Math.max(1, sampleCount), sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    channel[i] = view.getInt16(i * 2, true) / 32768;
  }
  return buffer;
}

function scheduleChimeNotes(ctx: AudioContext, kind: "connect" | "end"): void {
  const now = ctx.currentTime + 0.015;
  const master = ctx.createGain();
  master.gain.setValueAtTime(kind === "connect" ? 0.9 : 0.85, now);
  master.connect(ctx.destination);

  const notes =
    kind === "connect"
      ? [
          { freq: 523.25, delay: 0, dur: 0.28, amp: 0.16 },
          { freq: 659.25, delay: 0.085, dur: 0.3, amp: 0.17 },
          { freq: 783.99, delay: 0.175, dur: 0.42, amp: 0.19 },
        ]
      : [
          { freq: 587.33, delay: 0, dur: 0.24, amp: 0.16 },
          { freq: 440.0, delay: 0.09, dur: 0.26, amp: 0.15 },
          { freq: 329.63, delay: 0.185, dur: 0.38, amp: 0.14 },
        ];

  for (const note of notes) {
    const start = now + note.delay;
    const stop = start + note.dur + 0.03;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq, start);
    oscGain.gain.setValueAtTime(0.0001, start);
    oscGain.gain.linearRampToValueAtTime(note.amp, start + 0.018);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);
    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(start);
    osc.stop(stop);

    // Subtle soft second harmonic so the chime reads clearly on phone speakers
    const overtone = ctx.createOscillator();
    const overGain = ctx.createGain();
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(note.freq * 2, start);
    overGain.gain.setValueAtTime(0.0001, start);
    overGain.gain.linearRampToValueAtTime(note.amp * 0.22, start + 0.015);
    overGain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur * 0.55);
    overtone.connect(overGain);
    overGain.connect(master);
    overtone.start(start);
    overtone.stop(stop);
  }
}

export function playSoftChime(ctx: AudioContext | null, kind: "connect" | "end"): void {
  if (!ctx || ctx.state === "closed") return;
  try {
    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => {
          if (ctx.state !== "closed") {
            scheduleChimeNotes(ctx, kind);
          }
        })
        .catch(() => undefined);
      return;
    }
    scheduleChimeNotes(ctx, kind);
  } catch {
    // Ignore audio context chime errors
  }
}

export function closeAudioContextAfter(ctx: AudioContext | null, delayMs = 800): void {
  if (!ctx || ctx.state === "closed") return;
  if (typeof window === "undefined") {
    ctx.close().catch(() => undefined);
    return;
  }
  window.setTimeout(() => {
    if (ctx.state !== "closed") {
      ctx.close().catch(() => undefined);
    }
  }, delayMs);
}

export function sampleAnalyserLevels(
  analyser: AnalyserNode | null,
  freqData: Uint8Array<ArrayBuffer> | null,
  barCount: number,
  maxLevel: number,
  options?: { boost?: number; idleAmp?: number; speed?: number }
): number[] {
  const boost = options?.boost ?? 1.55;
  const idleAmp = options?.idleAmp ?? 0.14;
  const speed = options?.speed ?? 0.0042;
  const center = (barCount - 1) / 2;
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();

  let avgVolume = 0;
  const voiceBins = freqData ? Math.min(freqData.length, 24) : 0;

  if (analyser && freqData && voiceBins > 0) {
    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    for (let i = 0; i < voiceBins; i++) {
      sum += freqData[i];
    }
    avgVolume = sum / (voiceBins * 255);
  }

  return Array.from({ length: barCount }, (_, idx) => {
    const dist = Math.abs(idx - center) / Math.max(1, center);
    const envelope = 1 - dist * 0.52;
    const waveA = Math.sin(now * speed + idx * 0.65) * 0.5 + 0.5;
    const waveB = Math.sin(now * speed * 0.62 - idx * 0.42) * 0.5 + 0.5;
    const idle = (waveA * 0.65 + waveB * 0.35) * idleAmp * envelope;

    let energy = idle;
    if (freqData && voiceBins > 0 && avgVolume > 0.012) {
      const binIdx = Math.min(voiceBins - 1, Math.floor(dist * (voiceBins - 1)));
      const binVal = freqData[binIdx] / 255;
      energy = Math.max((binVal * 0.72 + avgVolume * 0.58) * envelope * boost, idle);
    }

    return Math.min(maxLevel, Math.max(0, Math.round(energy * maxLevel)));
  });
}

export function speakBrowserFallback(
  text: string,
  gender: "female" | "male",
  pace: CallPace,
  signal: AbortSignal
): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted || typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "id-ID";
      utter.rate = pace === "relaxed" ? 0.92 : pace === "brisk" ? 1.08 : 1.0;
      utter.pitch = gender === "male" ? 0.92 : 1.03;
      const voices = window.speechSynthesis.getVoices();
      const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("id"));
      const pool = idVoices.length > 0 ? idVoices : voices;
      if (pool.length > 0) {
        utter.voice = pool[0];
      }
      const finish = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
      const onAbort = () => {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
        finish();
      };
      signal.addEventListener("abort", onAbort, { once: true });
      utter.onend = finish;
      utter.onerror = finish;
      window.speechSynthesis.speak(utter);
    } catch {
      resolve();
    }
  });
}
