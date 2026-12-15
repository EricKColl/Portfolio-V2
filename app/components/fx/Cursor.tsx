"use client";

import { useEffect, useRef } from "react";

/**
 * Cursor personalizado: punto + anillo con inercia que crece sobre elementos interactivos
 * y muestra una etiqueta en los que declaran data-cursor="…". Solo en punteros finos.
 */
export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const dot = dotRef.current;
    const ring = ringRef.current;
    const label = labelRef.current;
    if (!dot || !ring || !label) return;

    const html = document.documentElement;
    let x = -100;
    let y = -100;
    let rx = -100;
    let ry = -100;
    let raf = 0;
    let looping = false;
    let suspended = false;
    let last = 0;
    let hoverEl: Element | null = null;

    // El punto va pegado al puntero (sin retardo); el anillo lo sigue con un suavizado por tiempo,
    // así no se queda atrás aunque el navegador pierda fotogramas. El bucle se apaga en reposo.
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = 1 - Math.exp(-dt * 26);
      rx += (x - rx) * k;
      ry += (y - ry) * k;
      ring.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0)`;
      if (Math.abs(x - rx) < 0.1 && Math.abs(y - ry) < 0.1) {
        looping = false;
        return;
      }
      raf = window.requestAnimationFrame(loop);
    };
    const kick = () => {
      if (looping || suspended) return;
      looping = true;
      last = performance.now();
      raf = window.requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      x = e.clientX;
      y = e.clientY;
      if (rx < -50) {
        rx = x;
        ry = y;
      }
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      kick();
      const target = e.target as Element | null;
      if (target === hoverEl) return;
      hoverEl = target;
      const el = (target as HTMLElement | null)?.closest?.<HTMLElement>(
        "a, button, [data-cursor], input, select, textarea, summary",
      );
      const text = el?.dataset.cursor ?? "";
      ring.classList.toggle("is-active", Boolean(el));
      ring.classList.toggle("has-label", Boolean(text));
      if (label.textContent !== text) label.textContent = text;
    };
    const onDown = () => ring.classList.add("is-down");
    const onUp = () => ring.classList.remove("is-down");
    const onLeave = () => {
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    };
    const onEnter = () => {
      dot.style.opacity = "1";
      ring.style.opacity = "1";
    };

    // Con un caso de estudio abierto (iframe a pantalla completa) el cursor propio se suspende:
    // los eventos del puntero ya no llegan a esta página y se vería congelado con el nativo oculto.
    const sync = () => {
      suspended = document.body.classList.contains("case-study-open");
      html.classList.toggle("has-custom-cursor", !suspended);
      window.cancelAnimationFrame(raf);
      looping = false;
      if (!suspended) kick();
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.documentElement.addEventListener("pointerenter", onEnter);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(raf);
      html.classList.remove("has-custom-cursor");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.documentElement.removeEventListener("pointerenter", onEnter);
    };
  }, []);

  return (
    <>
      <div className="cursor-dot" ref={dotRef} aria-hidden="true" />
      <div className="cursor-ring" ref={ringRef} aria-hidden="true">
        <span ref={labelRef} />
      </div>
    </>
  );
}
