"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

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

/**
 * LoadingProvider - provides instant client-side navigation with a lightweight
 * top progress bar (zero artificial initial splash delay, zero blocking overlay).
 */
export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = useState(false);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Stop the progress indicator as soon as the new pathname commits
  useEffect(() => {
    const id = requestAnimationFrame(() => setIsNavigating(false));
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  const navigateWithTransition = useCallback(
    (href: string) => {
      if (pathname === href) return;
      setIsNavigating(true);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = setTimeout(() => setIsNavigating(false), 6000);
      router.push(href);
    },
    [pathname, router]
  );

  return (
    <TransitionContext.Provider value={{ navigateWithTransition }}>
      {/* Lightweight non-blocking top navigation progress bar */}
      {isNavigating && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[99999] h-1 bg-forest-600/20 pointer-events-none overflow-hidden"
        >
          <div className="h-full w-1/2 bg-lime animate-pulse rounded-r-full" />
        </div>
      )}

      <div className="w-full min-h-screen">{children}</div>
    </TransitionContext.Provider>
  );
}
