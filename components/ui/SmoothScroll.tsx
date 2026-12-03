"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";
import { useReducedMotion } from "framer-motion";
import { useIsMobile, useIsTouchDevice } from "@/lib/hooks";

/**
 * SmoothScroll - desktop-only inertia scrolling via Lenis.
 *
 * Performance safeguards:
 * - Completely skipped on mobile/touch devices (native momentum scroll is faster)
 *   and when `prefers-reduced-motion` is enabled.
 * - Uses Lenis built-in `autoRaf` + `autoResize` (ResizeObserver) instead of a
 *   `document.body` MutationObserver, avoiding layout-thrashing reflow storms.
 * - Resets scroll position on route change.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const isMobile = useIsMobile();
  const isTouch = useIsTouchDevice();
  const pathname = usePathname();

  const disabled = Boolean(shouldReduceMotion) || isMobile || isTouch;

  useEffect(() => {
    if (disabled) return;

    let cancelled = false;

    import("lenis").then(({ default: LenisCtor }) => {
      if (cancelled) return;

      const lenis = new LenisCtor({
        duration: 1.0,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        orientation: "vertical",
        gestureOrientation: "vertical",
        smoothWheel: true,
        wheelMultiplier: 1,
        lerp: 0.12,
        infinite: false,
        autoRaf: true,
        autoResize: true,
      });

      lenisRef.current = lenis;
    });

    return () => {
      cancelled = true;
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, [disabled]);

  // Reset scroll to top on route change
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis || disabled) return;

    const rafId = requestAnimationFrame(() => {
      lenis.resize();
      lenis.scrollTo(0, { immediate: true });
    });

    return () => cancelAnimationFrame(rafId);
  }, [pathname, disabled]);

  return <>{children}</>;
}
