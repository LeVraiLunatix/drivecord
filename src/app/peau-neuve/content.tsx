"use client";

import * as React from "react";
import Link from "next/link";
import { AvisPoll, LookChooser } from "@/kitcord";
import { QUESTIONS, TEST, fetchResults, isTestOpen, type AvisResults, type Tally } from "@/kitcord/peau-neuve";
import { DrivecordLogo } from "@/components/drivecord-logo";

const NAMES: Record<string, string> = {
  drivecord: "Drivecord",
  sharecord: "Sharecord",
  tunecord: "Tunecord",
  cordsuite: "Cordsuite",
  kit: "KitCord",
  developers: "Portail développeurs",
};

const count = (t: Record<string, number> | undefined) => Object.values(t ?? {}).reduce((a, b) => a + b, 0);

export function PeauNeuveContent() {
  const [results, setResults] = React.useState<AvisResults | null>(null);
  const [failed, setFailed] = React.useState(false);

  const load = React.useCallback(() => {
    setFailed(false);
    fetchResults("/api/avis").then(setResults).catch(() => setFailed(true));
  }, []);
  React.useEffect(() => {
    load();
    // Le vote se fait sur cette même page : on suit les totaux sans recharger.
    const t = setInterval(() => !document.hidden && load(), 20_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="dark flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="cord-topbar">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
          <DrivecordLogo className="size-8" />
          Drivecord
        </Link>
        <Link href="/drive" className="cord-button h-11 px-5 text-[15px]">Ouvrir mon drive</Link>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-[var(--cord-space-gutter)] pb-24 pt-12 sm:pt-20">
        <h1 className="cord-display max-w-[12ch] !text-[clamp(2.75rem,8vw,5rem)]">On fait peau neuve</h1>
        <p className="mt-6 max-w-[58ch] text-lg text-muted-foreground">
          C&apos;est une phase de test. Toute la suite Cord essaie un nouveau design jusqu&apos;au {TEST.endLabel}, et vos votes
          décident s&apos;il reste à partir du 1er février. Ton site ne change que si tu choisis un nouveau mode ici.
        </p>

        <div className="mt-14 grid gap-12 lg:grid-cols-2 lg:gap-16">
          <LookChooser />
          <AvisPoll app="drivecord" api="/api/avis" />
        </div>

        <section className="mt-20" aria-labelledby="resultats">
          <h2 id="resultats" className="font-display text-3xl font-semibold tracking-tight">
            {results && !isTestOpen() ? "Résultats définitifs" : "Résultats en direct"}
          </h2>
          {failed && !results && (
            <p className="mt-4 text-muted-foreground">
              Les résultats ne répondent pas.{" "}
              <button type="button" onClick={load} className="min-h-11 cursor-pointer font-medium text-foreground underline underline-offset-4">Réessayer</button>
            </p>
          )}
          {!results && !failed && <p className="mt-4 text-muted-foreground">Chargement des votes…</p>}
          {results && <Results results={results} />}
        </section>
      </main>
    </div>
  );
}

function Results({ results }: { results: AvisResults }) {
  const voted = Object.entries(results.apps);
  if (count(results.total.garder) + count(results.total.mode) + count(results.total.atout) === 0) {
    return <p className="mt-4 text-muted-foreground">Personne n&apos;a encore voté. Tu peux être le premier.</p>;
  }
  const rows: [string, Tally][] = [["Toute la suite", results.total], ...voted.map(([a, t]): [string, Tally] => [NAMES[a] ?? a, t])];
  return (
    <div className="mt-8 space-y-12">
      {QUESTIONS.map((q) => (
        <div key={q.id} className="overflow-x-auto">
          <table className="w-full min-w-[540px] table-fixed text-left text-[15px]">
            <caption className="pb-3 text-left font-semibold">{q.title}</caption>
            <thead>
              <tr className="border-b border-border text-sm text-muted-foreground">
                <th scope="col" className="py-3 pr-4 font-medium">Site</th>
                {q.choices.map((c) => <th key={c.id} scope="col" className="py-3 pr-4 font-medium">{c.label}</th>)}
                <th scope="col" className="w-16 py-3 text-right font-medium">Votes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, t], i) => {
                const n = count(t[q.id]);
                return (
                  <tr key={name} className={i === 0 ? "border-b border-border font-semibold" : "border-b border-border"}>
                    <th scope="row" className="py-3 pr-4 font-[inherit]">{name}</th>
                    {q.choices.map((c) => (
                      <td key={c.id} className="py-3 pr-4 tabular-nums">{n ? `${Math.round(((t[q.id]?.[c.id] ?? 0) / n) * 100)} %` : "0 %"}</td>
                    ))}
                    <td className="py-3 text-right tabular-nums">{n}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
