"use client";

import { useEffect, useRef } from "react";

/**
 * Fondo «seda de luz» en WebGL puro (sin librerías), pensado para ser ligero:
 * - Un sombreador de pantalla completa muy barato (sin ruido fractal): dos focos de luz que derivan
 *   despacio y unos hilos de luz finísimos que ondulan y se curvan suavemente hacia el puntero.
 * - Polvo estelar escaso que sube muy despacio, titila y se ilumina y aparta alrededor del puntero;
 *   un clic lanza una onda que lo empuja.
 * - La zona del retrato queda limpia mientras se ve la portada.
 * - El tono cambia según la sección visible (atributo data-hue).
 * - Calidad adaptativa: si el equipo no llega a ~45 fps baja la resolución interna sola.
 * - Con «reducir movimiento» se dibuja un único fotograma estático; sin WebGL queda el degradado CSS.
 */

const COMMON = `
vec3 tint(float m) {
  vec3 cyan = vec3(0.13, 0.90, 1.00);
  vec3 blue = vec3(0.26, 0.52, 1.00);
  vec3 violet = vec3(0.62, 0.45, 1.00);
  vec3 pink = vec3(1.00, 0.40, 0.80);
  m = clamp(m, 0.0, 2.0);
  return m < 1.0 ? mix(cyan, blue, m) : mix(blue, mix(violet, pink, m - 1.0), m - 1.0);
}
float hole(vec2 p, vec4 h) {
  if (h.z <= 0.0) return 1.0;
  vec2 q = abs(p - h.xy) - h.zw;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return smoothstep(0.0, 0.16, d);
}`;

const BG_VERT = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;

const BG_FRAG = `
precision mediump float;
uniform float uTime, uScroll, uHue, uAspect, uPx;
uniform vec3 uMouse;
uniform vec4 uHole;
varying vec2 vUv;
${COMMON}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float t = uTime;
  vec3 col = vec3(0.008, 0.013, 0.030);

  // Focos de luz que derivan muy despacio
  vec2 b1 = vec2(-0.42 * uAspect + 0.10 * sin(t * 0.045), 0.30 + 0.06 * cos(t * 0.038));
  vec2 b2 = vec2(0.38 * uAspect + 0.08 * cos(t * 0.041), -0.34 + 0.07 * sin(t * 0.052));
  col += tint(uHue * 0.6) * 0.085 * exp(-dot(p - b1, p - b1) * 3.2);
  col += tint(0.9 + uHue * 0.5) * 0.070 * exp(-dot(p - b2, p - b2) * 2.6);

  // Hilos de seda: finos, ondulantes y atraídos con suavidad por el puntero
  float keep = hole(p, uHole);
  float edge = smoothstep(0.5 * uAspect, 0.18 * uAspect, abs(p.x));
  float base = -0.30 + uScroll * 0.10;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float s = t * (0.10 + fi * 0.012);
    float y = base + fi * 0.028
      + 0.085 * sin(p.x * 1.35 + s + fi * 0.55)
      + 0.035 * sin(p.x * 2.9 - s * 1.4 + fi * 1.7);
    float pull = exp(-pow((p.x - uMouse.x) * 3.2, 2.0));
    y += (uMouse.y - y) * pull * 0.10 * uMouse.z;
    float d = abs(p.y - y);
    float core = exp(-pow(d / (uPx * 0.9), 2.0));
    float glow = exp(-d / (uPx * 14.0));
    float shimmer = 0.65 + 0.35 * sin(p.x * 2.2 - t * 0.6 + fi);
    col += tint(fi * 0.32 + uHue * 0.55) * (core * 0.42 + glow * 0.055) * shimmer * edge * keep;
  }

  // Viñeta
  float vig = smoothstep(1.05, 0.2, length(p / vec2(uAspect, 1.0) * 1.25));
  gl_FragColor = vec4(col * (0.6 + 0.4 * vig), 1.0);
}`;

const PT_VERT = `
attribute vec4 aData;
uniform float uTime, uScroll, uAspect, uSize, uPulseT, uHue;
uniform vec3 uMouse;
uniform vec2 uPulse;
uniform vec4 uHole;
varying float vAlpha;
varying vec3 vCol;
${COMMON}
void main() {
  float seed = aData.w;
  float z = aData.z;
  float y = fract(aData.y + uTime * (0.004 + 0.010 * z) + uScroll * (0.25 + 0.5 * z)) - 0.5;
  float x = aData.x * 0.5 * uAspect + sin(uTime * 0.2 + seed * 30.0) * 0.012;
  vec2 p = vec2(x, y) + uMouse.xy * 0.018 * z;

  // Luz y leve repulsión alrededor del puntero
  vec2 dm = p - uMouse.xy;
  float near = exp(-dot(dm, dm) * 38.0) * uMouse.z;
  p += normalize(dm + 0.0001) * near * 0.025;

  // Onda de clic
  vec2 dv = p - uPulse;
  float d = length(dv);
  float wave = exp(-pow((d - uPulseT * 0.9) * 9.0, 2.0)) * exp(-uPulseT * 1.6);
  p += normalize(dv + 0.0001) * wave * 0.05;

  gl_Position = vec4(p.x / (0.5 * uAspect), p.y / 0.5, 0.0, 1.0);
  float twinkle = 0.55 + 0.45 * sin(uTime * (0.5 + seed) + seed * 40.0);
  float fade = smoothstep(0.5, 0.4, abs(y));
  vAlpha = (0.16 + 0.5 * z) * twinkle * fade * hole(p, uHole) + near * 0.65 + wave * 0.5;
  vCol = tint(seed * 1.2 + uHue * 0.6);
  gl_PointSize = uSize * (0.45 + 0.9 * z) * (1.0 + near * 0.9 + wave * 1.5);
}`;

const PT_FRAG = `
precision mediump float;
varying float vAlpha;
varying vec3 vCol;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(mix(vCol, vec3(1.0), a * a * 0.6), a * a * vAlpha);
}`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
  return s;
}

function program(gl: WebGLRenderingContext, vs: string, fs: string) {
  const v = compile(gl, gl.VERTEX_SHADER, vs);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

export default function WebGLBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia("(max-width: 820px)").matches || window.matchMedia("(pointer: coarse)").matches;
    const count = mobile ? 180 : 420;

    const bg = program(gl, BG_VERT, BG_FRAG);
    const pts = program(gl, PT_VERT, PT_FRAG);
    if (!bg || !pts) return;

    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      data[i * 4] = Math.random() * 2 - 1;
      data[i * 4 + 1] = Math.random();
      data[i * 4 + 2] = Math.pow(Math.random(), 1.6);
      data[i * 4 + 3] = Math.random();
    }
    const pointBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const u = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
    const B = {
      time: u(bg, "uTime"), scroll: u(bg, "uScroll"), hue: u(bg, "uHue"), aspect: u(bg, "uAspect"),
      px: u(bg, "uPx"), mouse: u(bg, "uMouse"), hole: u(bg, "uHole"),
    };
    const P = {
      time: u(pts, "uTime"), scroll: u(pts, "uScroll"), aspect: u(pts, "uAspect"), size: u(pts, "uSize"),
      pulseT: u(pts, "uPulseT"), hue: u(pts, "uHue"), mouse: u(pts, "uMouse"), pulse: u(pts, "uPulse"),
      hole: u(pts, "uHole"),
    };
    const aP = gl.getAttribLocation(bg, "aP");
    const aData = gl.getAttribLocation(pts, "aData");

    let width = 0;
    let height = 0;
    let quality = 1;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5) * quality;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    // Coordenadas compartidas: y en [-0.5, 0.5], x en [-0.5·aspecto, 0.5·aspecto]
    const toScene = (cx: number, cy: number) => [(cx / width - 0.5) * (width / height), 0.5 - cy / height];

    // Zona del retrato que se mantiene limpia mientras se ve la portada
    const hole = new Float32Array(4);
    const portrait = document.querySelector<HTMLElement>(".portrait-card");
    const measureHole = () => {
      if (!portrait) return;
      const r = portrait.getBoundingClientRect();
      if (r.bottom < 0 || r.width === 0) {
        hole[2] = 0;
        return;
      }
      const [x, y] = toScene(r.left + r.width / 2, r.top + r.height / 2);
      hole[0] = x;
      hole[1] = y;
      hole[2] = (r.width / height) * 0.5;
      hole[3] = (r.height / height) * 0.5;
    };

    // on: presencia del puntero (0 → fuera de la ventana o pantalla táctil), suavizada.
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, on: 0, onTarget: 0 };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const [x, y] = toScene(e.clientX, e.clientY);
      mouse.tx = x;
      mouse.ty = y;
      if (mouse.on < 0.01) {
        mouse.x = x;
        mouse.y = y;
      }
      mouse.onTarget = 1;
    };
    const onLeaveWindow = () => {
      mouse.onTarget = 0;
    };
    const pulse = { x: 0, y: 0, t: 10 };
    const onDown = (e: PointerEvent) => {
      const [x, y] = toScene(e.clientX, e.clientY);
      pulse.x = x;
      pulse.y = y;
      pulse.t = 0;
    };

    let scroll = 0;
    let scrollTarget = 0;
    let hue = 0;
    let hueTarget = 0;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-hue]"));
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollTarget = window.scrollY / max;
      const probe = window.innerHeight * 0.5;
      for (const s of sections) {
        const r = s.getBoundingClientRect();
        if (r.top <= probe && r.bottom >= probe) hueTarget = Number(s.dataset.hue) || 0;
      }
      measureHole();
    };
    const onResize = () => {
      resize();
      onScroll();
    };
    onScroll();
    // El retrato puede moverse al terminar la animación de entrada: se vuelve a medir.
    const remeasure = [600, 1600, 3200].map((ms) => window.setTimeout(measureHole, ms));
    scroll = scrollTarget;
    hue = hueTarget;

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeaveWindow);

    let time = 0;
    const draw = (dt: number) => {
      const k = 1 - Math.exp(-dt * 5);
      mouse.x += (mouse.tx - mouse.x) * k;
      mouse.y += (mouse.ty - mouse.y) * k;
      mouse.on += (mouse.onTarget - mouse.on) * (1 - Math.exp(-dt * 3));
      scroll += (scrollTarget - scroll) * (1 - Math.exp(-dt * 6));
      hue += (hueTarget - hue) * (1 - Math.exp(-dt * 1.8));
      pulse.t += dt;
      const aspect = width / height;

      gl.disable(gl.BLEND);
      gl.useProgram(bg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.enableVertexAttribArray(aP);
      gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(B.time, time);
      gl.uniform1f(B.scroll, scroll);
      gl.uniform1f(B.hue, hue);
      gl.uniform1f(B.aspect, aspect);
      gl.uniform1f(B.px, 1 / height);
      gl.uniform3f(B.mouse, mouse.x, mouse.y, mouse.on);
      gl.uniform4fv(B.hole, hole);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(aP);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(pts);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
      gl.enableVertexAttribArray(aData);
      gl.vertexAttribPointer(aData, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(P.time, time);
      gl.uniform1f(P.scroll, scroll);
      gl.uniform1f(P.aspect, aspect);
      gl.uniform1f(P.size, (mobile ? 4 : 5) * dpr);
      gl.uniform1f(P.pulseT, pulse.t);
      gl.uniform1f(P.hue, hue);
      gl.uniform3f(P.mouse, mouse.x, mouse.y, mouse.on);
      gl.uniform2f(P.pulse, pulse.x, pulse.y);
      gl.uniform4fv(P.hole, hole);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.disableVertexAttribArray(aData);
    };

    let raf = 0;
    let running = false;
    let last = 0;
    // Calidad adaptativa: media de los primeros fotogramas; si va justo, menos píxeles.
    let sampleFrames = 0;
    let sampleTime = 0;
    const frame = (now: number) => {
      if (!running) return;
      const raw = (now - last) / 1000;
      last = now;
      const dt = Math.min(0.05, raw);
      time += dt;
      if (quality > 0.6 && sampleFrames < 240) {
        sampleFrames++;
        if (sampleFrames > 30) sampleTime += raw;
        if (sampleFrames === 120 && sampleTime / 90 > 1 / 45) {
          quality = 0.6;
          resize();
        }
      }
      draw(dt);
      raf = window.requestAnimationFrame(frame);
    };
    const start = () => {
      if (running || reduced) return;
      running = true;
      last = performance.now();
      raf = window.requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      window.cancelAnimationFrame(raf);
    };

    if (reduced) {
      time = 8;
      draw(0.016);
    } else {
      start();
    }

    // Se detiene en segundo plano y mientras hay un caso de estudio abierto.
    const onVisibility = () => {
      const shouldRun = !document.hidden && !document.body.classList.contains("case-study-open");
      canvas.dataset.paused = shouldRun ? "false" : "true";
      if (shouldRun) start();
      else stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const bodyObserver = new MutationObserver(onVisibility);
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    canvas.dataset.paused = "false";

    return () => {
      stop();
      remeasure.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeaveWindow);
      document.removeEventListener("visibilitychange", onVisibility);
      bodyObserver.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return <canvas ref={canvasRef} className="webgl-backdrop" aria-hidden="true" />;
}
