"use client";

import { useEffect } from "react";

/**
 * Pausa las animaciones CSS infinitas de las secciones que no están en pantalla
 * (clase .is-offscreen): el navegador deja de repintarlas y el scroll y el cursor van más fluidos.
 */
export default function PauseOffscreen() {
  useEffect(() => {
    const blocks = document.querySelectorAll<HTMLElement>("main > *");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) entry.target.classList.toggle("is-offscreen", !entry.isIntersecting);
      },
      { rootMargin: "120px 0px" },
    );
    blocks.forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, []);
  return null;
}
