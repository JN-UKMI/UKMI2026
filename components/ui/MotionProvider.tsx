"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";

const EMPTY_SUBSCRIBE = () => () => undefined;

export function MotionProvider({ children }: { children: ReactNode }) {
  // Defer `reducedMotion="user"` until after hydration so SSR HTML and initial
  // client render always agree even when OS "Reduce Motion" is enabled.
  const mounted = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false
  );

  return (
    <MotionConfig
      reducedMotion={mounted ? "user" : "never"}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </MotionConfig>
  );
}
