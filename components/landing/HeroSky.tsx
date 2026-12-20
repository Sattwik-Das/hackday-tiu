"use client";

import { useEffect, useRef } from "react";

// The hero panel's moving sky: a WebGL shader of soft, motion-blurred streaks drifting on a
// diagonal, in the panel's own blues. It renders at half resolution (the look is blurry anyway),
// pauses when off screen or in a background tab, draws one still frame for reduced motion, and
// fades in over the CSS gradient on .hero-panel, which stays as the fallback without WebGL.

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision mediump float;
uniform vec2 res;
uniform float t;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / res;
  vec2 q = (gl_FragCoord.xy - 0.5 * res) / res.y;

  // Rotate onto the streak direction, then stretch along it so the noise smears into streaks.
  float a = -0.42;
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  vec2 s = vec2(q.x * 0.55 - t * 0.035, q.y * 5.5);

  float n = fbm(s + vec2(0.0, fbm(s * 0.6 + t * 0.02) * 1.4));
  float n2 = fbm(s * 1.9 + vec2(t * 0.05, 3.1));
  float streak = smoothstep(0.35, 0.85, n) * 0.75 + smoothstep(0.55, 0.95, n2) * 0.35;

  // The panel's palette: the CSS gradient as a base, lighter blues for the streaks, a hint of lilac.
  vec3 base = mix(vec3(0.643, 0.827, 0.976), vec3(0.831, 0.878, 0.969), uv.x);
  vec3 deep = vec3(0.471, 0.722, 0.949);
  vec3 light = vec3(0.925, 0.957, 1.0);
  vec3 lilac = vec3(0.780, 0.765, 0.988);

  vec3 col = mix(base, deep, smoothstep(0.55, 0.15, n) * 0.35);
  col = mix(col, light, streak * 0.55);
  col = mix(col, lilac, smoothstep(0.6, 1.0, uv.x + uv.y * 0.4) * 0.18 * (1.0 - streak));

  // Soft vignette so the phone stays the brightest thing.
  col *= 1.0 - 0.08 * length(uv - vec2(0.55, 0.5));
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export default function HeroSky() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const gl = el.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power", premultipliedAlpha: false });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "res");
    const uT = gl.getUniformLocation(prog, "t");

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SCALE = 0.5;
    let raf = 0;
    let visible = true;
    let shown = false;
    const start = performance.now();

    const resize = () => {
      const r = el.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width * SCALE));
      const h = Math.max(1, Math.round(r.height * SCALE));
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const draw = (now: number) => {
      resize();
      gl.uniform2f(uRes, el.width, el.height);
      gl.uniform1f(uT, reduced ? 12 : (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!shown) {
        shown = true;
        el.style.opacity = "1";
      }
    };

    const loop = (now: number) => {
      draw(now);
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => {
      if (!raf && !reduced && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      kick();
    });
    io.observe(el);
    const ro = new ResizeObserver(() => (reduced ? draw(performance.now()) : kick()));
    ro.observe(el);
    document.addEventListener("visibilitychange", kick);

    const lost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
      el.style.opacity = "0";
    };
    el.addEventListener("webglcontextlost", lost);

    draw(performance.now());
    kick();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", kick);
      el.removeEventListener("webglcontextlost", lost);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700"
    />
  );
}
