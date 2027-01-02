"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { Loudness } from "./use-dictation";

const BAR = 3;
const SPACE = 6;
/** Milliseconds between two bars. */
const EVERY = 80;
const LOUD = "#ff9d57";

/** The voice as moving bars, the newest at the right. They follow the real sound, so people see that they are heard. */
export function VoiceWave({ loudness }: { loudness: RefObject<Loudness> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const box = canvas.current;
    const draw = box?.getContext("2d");
    if (!box || !draw) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const tick = (now: number) => {
      const { bars, at } = loudness.current;
      const { clientWidth: width, clientHeight: height } = box;
      const sharp = window.devicePixelRatio || 1;
      if (box.width !== Math.round(width * sharp) || box.height !== Math.round(height * sharp)) {
        box.width = Math.round(width * sharp);
        box.height = Math.round(height * sharp);
      }
      draw.setTransform(sharp, 0, 0, sharp, 0, 0);
      draw.clearRect(0, 0, width, height);
      const slide = calm ? 1 : Math.min(1, Math.max(0, (now - at) / EVERY));
      for (let i = 0; width - (i + slide) * SPACE > -BAR; i++) {
        const x = width - (i + slide) * SPACE;
        const loud = bars[i] ?? 0;
        // a slow ripple while nobody speaks, so it never looks stuck
        const ripple = calm ? 0 : 1 + Math.sin(now / 260 + i * 0.5);
        const tall = Math.min(height, BAR + ripple * 1.4 + loud * (height - BAR));
        draw.globalAlpha = Math.max(0, Math.min(1, x / 46)) * (loud > 0.08 ? 1 : 0.5);
        draw.fillStyle = loud > 0.08 ? LOUD : "#fff";
        draw.beginPath();
        draw.roundRect(x, (height - tall) / 2, BAR, tall, BAR / 2);
        draw.fill();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [loudness]);
  return <canvas ref={canvas} aria-hidden />;
}

/** How long somebody is speaking already. */
export function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <time aria-hidden>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </time>
  );
}
