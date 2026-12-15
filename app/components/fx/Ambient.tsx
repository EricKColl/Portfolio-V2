"use client";

import { useEffect, useRef } from "react";

/**
 * Capa ambiental sobre el túnel WebGL: dos auroras que derivan muy despacio, haces de neón que cruzan
 * la pantalla de vez en cuando y una rejilla de puntos que solo aparece alrededor del puntero.
 * Todo se anima con transform/opacity; con «reducir movimiento» queda estática y sin rejilla.
 */
export default function Ambient() {
  const lens = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = lens.current;
    if (!node) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const onMove = (e: PointerEvent) => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const size = node.offsetWidth;
        const x = e.clientX - size / 2;
        const y = e.clientY - size / 2;
        node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        // La rejilla queda fija a la pantalla: el fondo se desplaza al revés que la lente.
        node.style.backgroundPosition = `${-x}px ${-y}px`;
        node.classList.add("is-on");
      });
    };
    const onLeave = () => node.classList.remove("is-on");
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div className="ambient" aria-hidden="true">
      <span className="aurora aurora-a" />
      <span className="aurora aurora-b" />
      <span className="beam beam-1" />
      <span className="beam beam-2" />
      <span className="beam beam-3" />
      <span className="lens" ref={lens} />
    </div>
  );
}
