import { useCallback, useSyncExternalStore } from "react";

const getServerMediaQuerySnapshot = () => false;

// Module-level shared MediaQueryList cache so 100+ components calling
// useIsMobile()/useIsTouchDevice() share a single browser listener per query.
interface SharedMediaQuery {
  mql: MediaQueryList;
  listeners: Set<() => void>;
}

const mediaQueryCache = new Map<string, SharedMediaQuery>();

function getSharedMediaQuery(query: string): SharedMediaQuery | null {
  if (typeof window === "undefined") return null;
  let entry = mediaQueryCache.get(query);
  if (!entry) {
    const mql = window.matchMedia(query);
    const listeners = new Set<() => void>();
    mql.addEventListener("change", () => {
      listeners.forEach((cb) => cb());
    });
    entry = { mql, listeners };
    mediaQueryCache.set(query, entry);
  }
  return entry;
}

function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const entry = getSharedMediaQuery(query);
      if (!entry) return () => undefined;
      entry.listeners.add(onStoreChange);
      return () => {
        entry.listeners.delete(onStoreChange);
      };
    },
    [query]
  );

  const getSnapshot = useCallback(() => {
    const entry = getSharedMediaQuery(query);
    return entry ? entry.mql.matches : false;
  }, [query]);

  return useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerMediaQuerySnapshot
  );
}

/**
 * Returns true when the viewport is narrow enough to be considered mobile.
 * Useful for disabling heavy animations on low-power/touch-first devices.
 */
export function useIsMobile() {
  return useMediaQuery("(max-width: 767px)");
}

/**
 * Returns true when the primary input is a coarse pointer (touch).
 * Useful for skipping hover-driven animations.
 */
export function useIsTouchDevice() {
  return useMediaQuery("(pointer: coarse)");
}
