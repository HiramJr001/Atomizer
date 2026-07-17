"use client";

import { useEffect, useRef } from "react";

/**
 * SmokeBackground — WebGL2 volumetric smoke (fbm noise), no external deps.
 * `smokeColor` is tied to the price verdict:
 *   COMPRAR AGORA → gold/green · PREÇO JUSTO → neutral grey · ACIMA DA MÉDIA → blood red
 */
export interface SmokeBackgroundProps {
  /** RGB 0–1 */
  smokeColor?: [number, number, number];
  /** overall opacity of the effect */
  intensity?: number;
  /** flow speed multiplier */
  speed?: number;
  className?: string;
}

const VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_color;
uniform float u_intensity;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 6; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  vec2 p = uv * vec2(u_res.x / u_res.y, 1.0) * 2.2;

  float t = u_time * 0.06;
  // domain-warped fbm: smoke curl
  vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t * 0.7));
  vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + t * 0.5),
                fbm(p + 3.0 * q + vec2(8.3, 2.8) - t * 0.3));
  float f = fbm(p + 3.5 * r);

  // rise from bottom, fade at top
  float rise = smoothstep(1.15, 0.0, uv.y * 0.9 + f * 0.25);
  float body = smoothstep(0.35, 0.95, f) * rise;

  // faint ember core where warp is strongest
  float core = smoothstep(0.55, 1.0, f * length(r));

  vec3 col = u_color * body * 0.85 + u_color * core * 0.6;

  // subtle scanline darkening baked into the shader
  float scan = 0.94 + 0.06 * sin(gl_FragCoord.y * 1.7);
  col *= scan;

  fragColor = vec4(col, body * u_intensity);
}
`;

export function SmokeBackground({
  smokeColor = [0.55, 0.52, 0.48],
  intensity = 0.55,
  speed = 1,
  className = "",
}: SmokeBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorRef = useRef(smokeColor);
  colorRef.current = smokeColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: false,
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "u_res");
    const uTime = gl.getUniformLocation(prog, "u_time");
    const uColor = gl.getUniformLocation(prog, "u_color");
    const uIntensity = gl.getUniformLocation(prog, "u_intensity");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let raf = 0;
    // smoothly interpolate color so verdict changes feel like the room changing mood
    const cur: [number, number, number] = [...colorRef.current];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = canvas.clientWidth * dpr;
      const h = canvas.clientHeight * dpr;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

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

    const start = performance.now();
    const frame = (now: number) => {
      if (!visible || !pageVisible) {
        raf = 0;
        return;
      }
      resize();
      const target = colorRef.current;
      for (let i = 0; i < 3; i++) cur[i] += (target[i] - cur[i]) * 0.03;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, ((now - start) / 1000) * speed);
      gl.uniform3f(uColor, cur[0], cur[1], cur[2]);
      gl.uniform1f(uIntensity, intensity);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [intensity, speed]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      aria-hidden
    />
  );
}

export default SmokeBackground;
