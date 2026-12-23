"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { usePeauNeuve } from "./PeauNeuve";
import { TRACES, type Trace } from "./cordon-traces";

export type CordonProps = {
  /** boucle : l'accueil. suite : les quatre cordons. fibres : le cordon qui s'ouvre. lettre : le d. */
  motif: keyof typeof TRACES;
  className?: string;
  /** Laisser à faux tant qu'un rideau cache la page : le cordon attend pour se dessiner. */
  ready?: boolean;
  /** Glisse un peu moins vite que la page pendant le défilement. */
  drift?: boolean;
};

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Le cordon tressé, qui se dessine le long de son tracé quand il arrive à l'écran, embout en tête.
 * Seulement dans les modes « Cordon » : ailleurs, rien n'est rendu ni téléchargé.
 */
export function Cordon({ motif, className, ready = true, drift = false }: CordonProps) {
  const { look } = usePeauNeuve();
  if (look !== "jour" && look !== "nuit") return null;
  return <CordonDrawing key={motif} motif={motif} trace={TRACES[motif]} className={className} ready={ready} drift={drift} />;
}

function CordonDrawing({ motif, trace, className, ready, drift }: { motif: string; trace: Trace; className?: string; ready: boolean; drift: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<"wait" | "draw" | "done">("wait");
  const id = useId();
  const { width, height, cord, paths, image, tip } = trace;

  useEffect(() => {
    const el = box.current;
    if (!el || !ready) return;
    let alive = true;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        const img = new Image();
        img.src = image;
        const go = () => alive && setStep((s) => (s === "wait" ? (reduced() ? "done" : "draw") : s));
        img.decode().then(go, go);
      },
      { rootMargin: "0px 0px -5% 0px" },
    );
    seen.observe(el);
    return () => {
      alive = false;
      seen.disconnect();
    };
  }, [image, ready]);

  // Un onglet en veille ne joue pas l'animation : le cordon finit quand même entier.
  useEffect(() => {
    if (step !== "draw") return;
    const t = setTimeout(() => setStep("done"), 3600);
    return () => clearTimeout(t);
  }, [step]);

  const drawing = step === "draw";
  return (
    <div ref={box} aria-hidden="true" className={["cord-cordon", className].filter(Boolean).join(" ")} data-motif={motif} data-step={step} data-drift={drift || undefined}>
      <svg viewBox={`0 0 ${width} ${height}`} focusable="false">
        {drawing && (
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
            {paths.map((d, i) => (
              <g key={i} style={{ "--i": i } as CSSProperties} data-back={(paths.length === 4 && i % 2 === 1) || undefined}>
                {/* Du plus large au plus étroit : l'ombre se devine avant que le cordon soit net. */}
                {[2.5, 2.1, 1.75, 1.45].map((k) => (
                  <path key={k} d={d} pathLength={1} className="cord-cordon-line" strokeWidth={cord * k} opacity={0.2} />
                ))}
                <path d={d} pathLength={1} className="cord-cordon-line" strokeWidth={cord * 1.16} />
              </g>
            ))}
            {/* À la fin, tout se découvre : les ombres douces débordent du tracé. */}
            <rect width={width} height={height} fill="#fff" className="cord-cordon-rest" onAnimationEnd={() => setStep("done")} />
          </mask>
        )}
        {drawing && tip && (
          <linearGradient id={`${id}tip`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b211b" />
            <stop offset="0.3" stopColor="#5a463a" />
            <stop offset="0.55" stopColor="#1f1916" />
            <stop offset="1" stopColor="#0d0a08" />
          </linearGradient>
        )}
        {/* L'embout est dessous : quand le cordon repasse derrière lui-même, il disparaît aussi. */}
        {drawing &&
          tip &&
          paths.map((d, i) => (
            <g
              key={i}
              className="cord-cordon-tip"
              data-back={(paths.length === 4 && i % 2 === 1) || undefined}
              style={{ "--i": i, offsetPath: `path("${d}")` } as CSSProperties}
            >
              <rect x={-cord * 0.35} y={-cord * 0.56} width={cord * 1.25} height={cord * 1.12} rx={cord * 0.12} fill={`url(#${id}tip)`} />
              <rect x={cord * 0.66} y={-cord * 0.56} width={cord * 0.07} height={cord * 1.12} fill="#0d0a08" opacity={0.6} />
            </g>
          ))}
        {step !== "wait" && <image href={image} width={width} height={height} mask={drawing ? `url(#${id})` : undefined} />}
      </svg>
    </div>
  );
}

/** Un cadre tressé, dont le fil clair tourne : autour d'une zone où l'on dépose des fichiers. */
export function CordonFrame({ radius = 24, className }: { radius?: number; className?: string }) {
  const { look } = usePeauNeuve();
  if (look !== "jour" && look !== "nuit") return null;
  const line = { x: 5, y: 5, rx: radius, fill: "none", style: { width: "calc(100% - 10px)", height: "calc(100% - 10px)" } };
  return (
    <svg aria-hidden="true" focusable="false" className={["cord-frame", className].filter(Boolean).join(" ")}>
      <rect {...line} />
      <rect {...line} />
      <rect {...line} />
    </svg>
  );
}
