"use client";

import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";

import { ReactNode } from "react";
import { useIsTouchDevice } from "@/lib/hooks";
import { WordReveal } from "@/components/ui/motion";

interface PageHeroProps {
  title: string;
  subtitle?: string;
  badge?: string;
  children?: ReactNode;
}

export function PageHero({ title, subtitle, children }: PageHeroProps) {
  const shouldReduceMotion = useReducedMotion();
  const isCoarsePointer = useIsTouchDevice();
  const enableParallax = !shouldReduceMotion && !isCoarsePointer;
  const { scrollY } = useScroll();
  const backgroundY = useTransform(scrollY, [0, 500], [0, 56]);

  return (
    <section className="relative min-h-[320px] md:min-h-[380px] -mt-[88px] sm:-mt-[96px] overflow-hidden flex items-center justify-center py-16 px-4">
      {/* Background image - parallax halus via scroll */}
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0.96 }}
        animate={shouldReduceMotion ? undefined : { opacity: 1 }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        style={{
          y: enableParallax ? backgroundY : 0,
          willChange: enableParallax ? "transform" : "auto",
        }}
        className="absolute -top-16 inset-x-0 bottom-0"
      >
        <Image
          src="/image/ukmi-hero.jpg"
          alt="Page Hero Background"
          fill
          priority
          quality={85}
          sizes="100vw"
          className="object-cover object-center"
        />
      </motion.div>

      {/* Diagonal green-black overlay */}
      <div className="absolute -top-16 inset-x-0 bottom-0 bg-gradient-to-br from-green-950/90 via-forest-900/85 to-black/90" />

      {/* Glow ambient orbs (pure radial-gradient: 0px Gaussian blur cost) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 -right-20 w-72 h-72 rounded-full dark:hidden"
        style={{ background: "radial-gradient(circle, rgba(142,205,4,0.12) 0%, transparent 70%)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-20 w-72 h-72 rounded-full dark:hidden"
        style={{ background: "radial-gradient(circle, rgba(16,185,129,0.12) 0%, transparent 70%)" }}
      />

      {/* Content - visible immediately for instant subpage LCP */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center text-white max-w-4xl mx-auto pt-[60px]">
        <div className="mb-4 opacity-90">
          <Image
            src="/image/logo-jnukmi.svg"
            alt="JN UKMI Logo"
            width={48}
            height={48}
            className="h-auto w-10 md:w-12 drop-shadow-md"
            priority
          />
        </div>

        <h1 className="text-3xl md:text-5xl font-black leading-tight tracking-wider uppercase drop-shadow-sm">
          <WordReveal text={title} delay={0.05} />
        </h1>

        {subtitle && (
          <p className="text-sm md:text-base text-white/80 mt-3 max-w-2xl mx-auto font-medium leading-relaxed">
            {subtitle}
          </p>
        )}

        {/* Accent Bar - GPU transform (scaleX) instead of layout width */}
        <motion.div
          initial={shouldReduceMotion ? false : { scaleX: 0 }}
          animate={shouldReduceMotion ? undefined : { scaleX: 1 }}
          transition={shouldReduceMotion ? { duration: 0 } : { delay: 0.15, duration: 0.4 }}
          className="w-16 h-1 bg-lime rounded-full mt-4 shadow-sm opacity-90 origin-center"
        />

        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  );
}
