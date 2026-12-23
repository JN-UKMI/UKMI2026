"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { motion, AnimatePresence } from "framer-motion";

type TransitionContextType = {
  navigateWithTransition: (href: string) => void;
};

const TransitionContext = createContext<TransitionContextType | undefined>(undefined);

export function usePageTransition() {
  const context = useContext(TransitionContext);
  if (!context) {
    throw new Error("usePageTransition must be used within a TransitionProvider");
  }
  return context;
}

function normalizePath(path: string) {
  const withoutQueryOrHash = (path.split(/[?#]/)[0] || "/").replace(/\/+$/, "");
  return withoutQueryOrHash || "/";
}

/**
 * LoadingProvider - handles fullscreen slide page transitions between routes
 * (slide in from left -> push route -> wait for new pathname -> slide out to right)
 * while keeping initial page load free of artificial splash delay.
 */
export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [isTransitioning, setIsTransitioning] = useState(false);
  const [phase, setPhase] = useState<"idle" | "exiting" | "entering">("idle");

  // Track whether we're in the middle of a programmatic navigation
  const isNavigatingRef = useRef(false);
  const swapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAllTimers = useCallback(() => {
    if (swapTimerRef.current) {
      clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (cleanupTimerRef.current) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const dismissLoader = useCallback(() => {
    isNavigatingRef.current = false;
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }

    // Small buffer so the new page paints smoothly before the overlay leaves
    dismissTimerRef.current = setTimeout(() => {
      setPhase("entering"); // slide loading screen out to the right
      cleanupTimerRef.current = setTimeout(() => {
        setIsTransitioning(false);
        setPhase("idle");
      }, 650); // matches motion transition duration (0.5s + buffer)
    }, 250);
  }, []);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  // Watch pathname changes as the "page is ready" signal:
  // Next.js App Router updates usePathname() after the new route tree commits.
  useEffect(() => {
    if (!isNavigatingRef.current) return;
    dismissLoader();
  }, [pathname, dismissLoader]);

  const navigateWithTransition = useCallback(
    (href: string) => {
      if (href === pathname) return;

      // Same pathname (only query/hash changed): navigate directly without blocking overlay
      if (normalizePath(href) === normalizePath(pathname)) {
        router.push(href);
        return;
      }

      clearAllTimers();

      // Prefetch target route immediately while the slide-in animation plays
      router.prefetch(href);

      // STEP 1: Mark navigation in-progress and slide loading screen in from left
      isNavigatingRef.current = true;
      setPhase("exiting");
      setIsTransitioning(true);

      // STEP 2: After loading screen covers the viewport (~500ms animation),
      // push the destination route; pathname effect handles smooth slide-out.
      swapTimerRef.current = setTimeout(() => {
        router.push(href);
      }, 600);

      // Safety fallback: prevent stuck overlay if navigation cancels or redirects back
      safetyTimerRef.current = setTimeout(() => {
        if (isNavigatingRef.current) {
          dismissLoader();
        }
      }, 6000);
    },
    [pathname, router, clearAllTimers, dismissLoader]
  );

  const showLoader = isTransitioning && phase !== "idle";

  return (
    <TransitionContext.Provider value={{ navigateWithTransition }}>
      {/*
        Persistent Loading Screen Transition Overlay:
        - phase === "exiting": slides in from left (-100% -> 0%) covering the viewport.
        - phase === "entering": slides out to right (0% -> 100%) revealing the new page.
      */}
      <AnimatePresence>
        {showLoader && (
          <motion.div
            key="persistent-global-loader"
            initial={{ x: "-100%" }}
            animate={{
              x: phase === "entering" ? "100%" : "0%",
            }}
            exit={{ x: "100%" }}
            transition={{
              duration: 0.5,
              ease: [0.76, 0, 0.24, 1],
            }}
            style={{ willChange: "transform" }}
            className="fixed inset-0 top-0 left-0 w-full h-screen z-[99999] pointer-events-auto overflow-hidden touch-none"
          >
            <LoadingScreen />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="w-full min-h-screen">{children}</div>
    </TransitionContext.Provider>
  );
}
