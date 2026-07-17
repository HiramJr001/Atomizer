"use client";

import { useEffect, useRef } from "react";
import createGlobe from "cobe";

const US: [number, number] = [39.8, -98.5];
const BR: [number, number] = [-14.2, -51.9];
const PY: [number, number] = [-25.5, -54.6]; // Ciudad del Este

/**
 * Globe — central de operações. Marcadores nas três praças monitoradas
 * (EUA, Brasil, Paraguai) e arcos representando o fluxo de comparação
 * de preços entre mercados. Estética CRT: base carvão, sinais fósforo.
 */
export function Globe({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerStart = useRef<number | null>(null);
  const drag = useRef(0);
  const phiRef = useRef(0.3);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let width = canvas.offsetWidth;
    const onResize = () => {
      width = canvas.offsetWidth;
    };
    window.addEventListener("resize", onResize);

    const globe = createGlobe(canvas, {
      devicePixelRatio: 2,
      width: width * 2,
      height: width * 2,
      phi: phiRef.current,
      theta: 0.15,
      dark: 1,
      diffuse: 1.2,
      mapSamples: 18000,
      mapBrightness: 1.8,
      // preto + dourado + branco-osso: pontos do mapa em branco quente,
      // marcadores e brilho em dourado fosco
      baseColor: [0.86, 0.83, 0.76],
      markerColor: [201 / 255, 169 / 255, 97 / 255],
      glowColor: [0.16, 0.13, 0.07],
      markers: [
        { location: US, size: 0.08 },
        { location: BR, size: 0.08 },
        { location: PY, size: 0.1 },
      ],
      arcs: [
        { from: PY, to: BR, color: [201 / 255, 169 / 255, 97 / 255] },
        { from: US, to: BR, color: [232 / 255, 228 / 255, 218 / 255] },
        { from: US, to: PY, color: [138 / 255, 116 / 255, 64 / 255] },
      ],
      arcWidth: 0.5,
      arcHeight: 0.4,
    });

    // pausa quando fora de tela ou aba oculta — zero custo de GPU sem mudar o visual
    let visible = true;
    let pageVisible = !document.hidden;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && pageVisible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);
    const onVis = () => {
      pageVisible = !document.hidden;
      if (visible && pageVisible && !raf) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVis);

    let raf = 0;
    const frame = () => {
      if (!visible || !pageVisible) {
        raf = 0;
        return;
      }
      // rotação bem mais lenta — contemplativa, sem enjoar
      if (pointerStart.current === null) phiRef.current += 0.0012;
      globe.update({
        phi: phiRef.current + drag.current,
        width: width * 2,
        height: width * 2,
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      globe.destroy();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const release = () => {
    if (pointerStart.current !== null) {
      phiRef.current += drag.current;
      drag.current = 0;
    }
    pointerStart.current = null;
  };

  return (
    <div className={`relative aspect-square w-full ${className}`}>
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab active:cursor-grabbing [contain:layout_paint_size]"
        onPointerDown={(e) => {
          pointerStart.current = e.clientX;
        }}
        onPointerUp={release}
        onPointerOut={release}
        onPointerMove={(e) => {
          if (pointerStart.current !== null) {
            drag.current = (e.clientX - pointerStart.current) / 200;
          }
        }}
      />
    </div>
  );
}

export default Globe;
