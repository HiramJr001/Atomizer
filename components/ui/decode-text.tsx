"use client";

import { useEffect, useRef, useState } from "react";

const GLYPHS = "01▓▒░$¥€₲#%&@ABCDEF";

/** Text that "decodes" into place, terminal-style. */
export function DecodeText({
  text,
  duration = 900,
  className = "",
}: {
  text: string;
  duration?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(text.replace(/\S/g, "░"));
  const done = useRef(false);

  useEffect(() => {
    done.current = false;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const settled = Math.floor(t * text.length);
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (i < settled || ch === " ") out += ch;
        else out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      setDisplay(out);
      if (t < 1) raf = requestAnimationFrame(tick);
      else done.current = true;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, duration]);

  return <span className={`font-mono tabular-nums ${className}`}>{display}</span>;
}

export default DecodeText;
