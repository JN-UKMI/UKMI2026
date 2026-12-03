"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { useIsMobile } from "@/lib/hooks";

/* ── Shared single IntersectionObserver (module-level) ──
   Instead of one observer per SlideIn instance (which kills perf on pages
   with 100+ elements like Al-Kahfi), we register all elements into one
   observer. The WeakMap automatically cleans up when elements are GC'd. */

type SlideCallback = (el: HTMLDivElement, isVisible: boolean) => void;
const slideCallbacks = new WeakMap<HTMLDivElement, SlideCallback>();

function getSharedObserver(): IntersectionObserver {
  if (typeof window === "undefined") {
    // SSR guard - return a dummy that does nothing
    return { observe() {}, unobserve() {}, disconnect() {} } as unknown as IntersectionObserver;
  }
  const key = "__ukmi_slide_observer__";
   
  const existing = (window as any)[key] as IntersectionObserver | undefined;
  if (existing) return existing;

  const obs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLDivElement;
        const cb = slideCallbacks.get(el);
        if (cb) cb(el, entry.intersectionRatio >= 0.2);
      }
    },
    { threshold: [0, 0.2, 0.5] }
  );
   
  (window as any)[key] = obs;
  return obs;
}

/**
 * SlideIn - wraps children with a reusable translateX slide animation.
 * Replays every time the element enters/exits the viewport during scroll.
 *
 * Uses a single shared IntersectionObserver for all instances - safe
 * even on pages with 100+ elements (e.g. Al-Kahfi 110 ayat).
 */
export function SlideIn({
  children,
  direction = "left",
  stagger = false,
  once = false,
  className = "",
}: {
  children: ReactNode;
  direction?: "left" | "right";
  stagger?: boolean;
  /** Jika true, elemen hanya masuk sekali dan tidak memiliki efek keluar saat di-scroll pergi. */
  once?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // On mobile devices, bypass scroll reveal animations entirely to avoid scroll lag
    if (isMobile) {
      el.classList.add("slide-visible");
      el.style.transform = "none";
      return;
    }

    const distance = 80;
    const offset = direction === "left" ? -distance : distance;

    // Set initial offset via JS after first paint to avoid layout gap
    const raf = requestAnimationFrame(() => {
      el.style.transform = `translateX(${offset}px)`;
    });

    const observer = getSharedObserver();

    // Register into shared observer
    slideCallbacks.set(el, (_el, isVisible) => {
      if (isVisible) {
        _el.classList.add("slide-visible");
        if (once) {
          observer.unobserve(_el);
          slideCallbacks.delete(_el);
        }
      } else if (!once) {
        _el.classList.remove("slide-visible");
      }
    });

    // Defer observe slightly so above-fold elements still get their
    // initial offset painted before the observer fires
    const timer = setTimeout(() => observer.observe(el), 250);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      observer.unobserve(el);
      slideCallbacks.delete(el);
    };
  }, [direction, isMobile, once]);

  const slideClass = direction === "left" ? "slide-left" : "slide-right";

  return (
    <div
      ref={ref}
      className={`${slideClass} ${stagger ? "slide-stagger" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
