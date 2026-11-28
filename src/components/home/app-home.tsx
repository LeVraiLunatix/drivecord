"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "motion/react";
import {
  ArrowRight,
  Lock,
  Infinity as InfinityIcon,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthBackground } from "@/components/auth/auth-background";
import { DrivecordLogo } from "@/components/drivecord-logo";
import { Accent } from "@/kitcord";

/**
 * Dedicated home screen for the NATIVE APP (logged-out users).
 * Unlike the web marketing landing, this is a focused, single-screen welcome:
 * logo, tagline, a few highlights, and sign-in CTAs — like a real app launch.
 */

const highlights = [
  { icon: InfinityIcon, label: "Stockage illimité" },
  { icon: Lock, label: "Chiffré E2EE" },
  { icon: Smartphone, label: "App native" },
];

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1, delayChildren: 0.1 } },
};
const item: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } },
};

export function AppHome() {
  const reduce = useReducedMotion();
  const v = reduce ? {} : undefined;

  // KitCord is dark: forced here like on the web landing.
  return (
    <div className="dark relative isolate flex min-h-[100dvh] flex-col overflow-hidden bg-background text-foreground">
      <AuthBackground />

      {/* Centered content */}
      <motion.div
        variants={v ?? container}
        initial="hidden"
        animate="show"
        className="flex flex-1 flex-col items-center justify-center px-7 pt-2 text-center"
      >
        {/* Logo mark */}
        <motion.div variants={v ?? item} className="mb-6">
          <div className="drop-shadow-[0_10px_24px_rgb(141_120_255/0.35)]">
            <DrivecordLogo className="size-24" />
          </div>
        </motion.div>

        <motion.h1
          variants={v ?? item}
          className="font-display text-4xl font-semibold tracking-[-0.03em]"
        >
          Drive<Accent>cord</Accent>
        </motion.h1>

        <motion.p
          variants={v ?? item}
          className="mt-3 max-w-xs text-balance text-base text-muted-foreground"
        >
          Ton cloud{" "}
          <Accent>illimité</Accent>
          , propulsé par Discord.
        </motion.p>

        {/* Highlights */}
        <motion.div variants={v ?? item} className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {highlights.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="cord-glass relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground"
            >
              <Icon className="size-3.5 text-primary" />
              {label}
            </span>
          ))}
        </motion.div>
      </motion.div>

      {/* Bottom CTAs — pinned, safe-area aware */}
      <motion.div
        variants={v ?? container}
        initial="hidden"
        animate="show"
        className="px-6"
        style={{ paddingBottom: "max(1.5rem, calc(env(safe-area-inset-bottom) + 1rem))" }}
      >
        <motion.div variants={v ?? item}>
          <Button asChild size="lg" className="group h-13 w-full gap-2 text-base">
            <Link href="/register">
              Créer un compte
              <ArrowRight className="size-4 transition-transform" />
            </Link>
          </Button>
        </motion.div>
        <motion.div variants={v ?? item} className="mt-3">
          <Button asChild size="lg" variant="outline" className="h-13 w-full text-base">
            <Link href="/login">Se connecter</Link>
          </Button>
        </motion.div>
        <motion.p variants={v ?? item} className="mt-4 text-center text-xs text-muted-foreground/60">
          Aucune carte bancaire · Sans abonnement
        </motion.p>
      </motion.div>
    </div>
  );
}
