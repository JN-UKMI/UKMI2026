"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

// Tracks whether the app has already hydrated its initial SSR tree so
// first load renders identical SSR/client HTML (zero hydration mismatch & instant LCP),
// while subsequent client-side route transitions animate smoothly.
let hasHydratedOnce = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const [shouldAnimate] = useState(() => hasHydratedOnce);

  useEffect(() => {
    hasHydratedOnce = true;
  }, []);

  if (!shouldAnimate) {
    return <div className="w-full flex-1 flex flex-col">{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.35,
        ease: [0.21, 0.47, 0.32, 0.98],
      }}
      className="w-full flex-1 flex flex-col"
    >
      {children}
    </motion.div>
  );
}
