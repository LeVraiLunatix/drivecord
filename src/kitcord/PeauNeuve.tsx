"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { flushSync } from "react-dom";
import {
  INITIAL,
  LOOKS,
  QUESTIONS,
  TEST,
  fetchResults,
  getState,
  isTestOpen,
  sendVote,
  subscribe,
  update,
  type AvisApp,
  type AvisResults,
  type Look,
  type PeauNeuveState,
  type Tally,
} from "./peau-neuve";

export function usePeauNeuve(): PeauNeuveState {
  return useSyncExternalStore(subscribe, getState, () => INITIAL);
}

const noop = () => () => {};
/** Faux pendant le rendu serveur et l'hydratation, vrai ensuite. */
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

const prefersReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Change de mode : la nouvelle palette s'ouvre en rond depuis l'élément touché. */
export function switchLook(look: Look, from?: Element | null) {
  const change = () => flushSync(() => update({ look, answered: true }));
  if ((getState().look ?? "classique") === look || !document.startViewTransition || prefersReduced()) return change();
  const root = document.documentElement;
  const box = from?.getBoundingClientRect();
  if (box) {
    root.style.setProperty("--cord-x", `${box.left + box.width / 2}px`);
    root.style.setProperty("--cord-y", `${box.top + box.height / 2}px`);
  }
  root.dataset.cordChange = "";
  const done = () => {
    delete root.dataset.cordChange;
  };
  document.startViewTransition(change).finished.then(done, done);
}

/** Le d de Drivecord en petit cordon dessiné : il se noue quand l'annonce arrive. */
const KNOT =
  "M7.2 -7.8C5.5 -8.6 4.0 -9.8 2.0 -10.2C-0.0 -10.6 -2.5 -10.7 -5.1 -10.0C-7.7 -9.4 -11.2 -8.0 -13.4 -6.1C-15.7 -4.2 -17.7 -1.4 -18.7 1.4C-19.7 4.2 -20.0 7.7 -19.5 10.6C-19.0 13.5 -17.5 16.7 -15.6 18.9C-13.7 21.2 -10.9 23.2 -8.1 24.2C-5.3 25.2 -1.9 25.8 1.1 25.0C4.1 24.2 7.7 21.7 10.0 19.5C12.3 17.3 13.6 14.9 14.6 12.0C15.6 9.1 15.5 5.7 15.7 2.0C15.9 -1.7 15.7 -5.7 15.7 -10.0C15.7 -14.3 15.7 -19.3 15.7 -24.0";
function Knot() {
  const id = useId();
  return (
    <svg className="cord-pn-knot" viewBox="-26 -35 49 67" aria-hidden="true" focusable="false">
      <mask id={id} maskUnits="userSpaceOnUse" x="-26" y="-35" width="49" height="67">
        <path d={KNOT} pathLength={1} />
      </mask>
      <g mask={`url(#${id})`}>
        <path d={KNOT} />
        <path d={KNOT} />
        <path d={KNOT} />
      </g>
      <rect x="10.2" y="-34" width="11" height="10.5" rx="1.4" />
    </svg>
  );
}

/** Compte jusqu'au résultat, en même temps que la barre avance. */
function Percent({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = prefersReduced() ? -1e6 : performance.now();
    const base = from.current;
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / 700);
      from.current = base + (value - base) * (1 - (1 - t) ** 3);
      setShown(Math.round(from.current));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <span className="cord-pn-share">
      <span aria-hidden="true">{shown} %</span>
      <span className="cord-pn-sr">{value} %</span>
    </span>
  );
}

/** Les trois modes, avec un petit aperçu de chacun. */
export function LookChooser() {
  const { look } = usePeauNeuve();
  const value: Look = look ?? "classique";
  const name = useId();
  return (
    <fieldset className="cord-pn-modes">
      <legend>Choisis ton mode</legend>
      <div>
        {LOOKS.map((l) => (
          <label key={l.id} className="cord-pn-mode">
            <input
              type="radio"
              name={name}
              value={l.id}
              checked={value === l.id}
              onChange={(e) => switchLook(l.id, e.currentTarget.nextElementSibling)}
            />
            <span className="cord-pn-preview" data-look={l.id} aria-hidden="true">
              {l.id !== "classique" && (
                <svg viewBox="0 0 120 90" focusable="false">
                  <path d="M-6 74C16 78 30 62 28 44S44 14 60 22 66 52 48 50 40 20 74 10 112 14 128 4" pathLength={1} />
                </svg>
              )}
              <i />
              <i />
              <i />
            </span>
            <span className="cord-pn-name">{l.label}</span>
            <span className="cord-pn-hint">{l.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const sum = (t: Record<string, number> | undefined) => Object.values(t ?? {}).reduce((a, b) => a + b, 0);

/** Les sondages. Les résultats d'une question apparaissent une fois qu'on y a répondu. */
export function AvisPoll({ app, api = TEST.api }: { app: AvisApp; api?: string }) {
  const { votes } = usePeauNeuve();
  const [results, setResults] = useState<AvisResults | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const mounted = useMounted();
  const open = mounted && isTestOpen() && results?.open !== false;
  const hasVoted = Object.keys(votes).length > 0;

  useEffect(() => {
    if (!hasVoted && isTestOpen()) return;
    let alive = true;
    fetchResults(api).then((r) => alive && setResults((prev) => prev ?? r)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [api, hasVoted]);

  const vote = async (question: string, choice: string) => {
    if (busy) return;
    setBusy(question);
    setFailed(null);
    try {
      setResults(await sendVote(app, question, choice, api));
    } catch {
      setFailed(question);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="cord-pn-polls">
      {!open && mounted && <p className="cord-pn-closed">Les votes sont clos. Merci à tous ceux qui ont testé.</p>}
      {QUESTIONS.map((q) => (
        <PollQuestion
          key={q.id}
          question={q}
          chosen={votes[q.id]}
          tally={results?.total}
          open={open}
          busy={busy === q.id}
          failed={failed === q.id}
          onVote={(choice) => vote(q.id, choice)}
        />
      ))}
    </div>
  );
}

function PollQuestion({
  question,
  chosen,
  tally,
  open,
  busy,
  failed,
  onVote,
}: {
  question: (typeof QUESTIONS)[number];
  chosen: string | undefined;
  tally: Tally | undefined;
  open: boolean;
  busy: boolean;
  failed: boolean;
  onVote: (choice: string) => void;
}) {
  const id = useId();
  const counts = tally?.[question.id];
  const total = sum(counts);
  const show = (chosen !== undefined || !open) && counts !== undefined && total > 0;
  return (
    <section className="cord-pn-poll" aria-labelledby={id} aria-busy={busy}>
      <h3 id={id}>{question.title}</h3>
      <div>
        {question.choices.map((c) => {
          const share = show ? Math.round(((counts[c.id] ?? 0) / total) * 100) : 0;
          return (
            <button
              key={c.id}
              type="button"
              className="cord-pn-choice"
              aria-pressed={chosen === c.id}
              disabled={!open || busy}
              onClick={() => onVote(c.id)}
            >
              {show && <span className="cord-pn-bar" style={{ "--share": `${share}%` } as CSSProperties} aria-hidden="true" />}
              <span>
                {chosen === c.id && (
                  <svg className="cord-pn-check" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                    <path d="M3 8.6 6.6 12 13 4.6" pathLength={1} />
                  </svg>
                )}
                {c.label}
              </span>
              {show && <Percent value={share} />}
            </button>
          );
        })}
      </div>
      <p className="cord-pn-status" role="status">
        {failed
          ? "Ton vote n'est pas passé. Réessaie dans un instant."
          : show
            ? `${total} vote${total > 1 ? "s" : ""} sur toute la suite${chosen && open ? ". Tu peux changer d'avis." : "."}`
            : ""}
      </p>
    </section>
  );
}

/**
 * L'annonce du test et, ensuite, un petit bouton pour changer de mode ou voter.
 * À poser une fois par site. `app` dit d'où vient le vote.
 */
export function PeauNeuve({ app, api, pill = true }: { app: AvisApp; api?: string; pill?: boolean }) {
  const { answered, look } = usePeauNeuve();
  const mounted = useMounted();
  const [panel, setPanel] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (panel && !d.open) d.showModal();
    if (!panel && d.open) d.close();
  }, [panel]);

  if (!mounted) return null;
  const open = isTestOpen();
  // Test fini : plus d'annonce. Le bouton reste pour ceux qui ont changé de mode.
  if (!open && (look === null || look === "classique") && !panel) return null;

  return (
    <>
      {open && !answered && (
        <aside className="cord-pn-invite" aria-labelledby="cord-pn-title">
          <Knot />
          <p className="cord-pn-tag">En phase de test</p>
          <h2 id="cord-pn-title">On fait peau neuve</h2>
          <p>
            La suite Cord essaie un nouveau design jusqu&apos;au {TEST.endLabel}. Rien ne change sans ton accord, et tu
            peux revenir à l&apos;ancien quand tu veux.
          </p>
          <div>
            <button
              type="button"
              className="cord-pn-primary"
              onClick={(e) => {
                switchLook("jour", e.currentTarget);
                setPanel(true);
              }}
            >
              J&apos;accepte de tester
            </button>
            <button type="button" className="cord-pn-quiet" onClick={() => update({ look: "classique", answered: true })}>
              Non merci
            </button>
          </div>
        </aside>
      )}

      {answered && pill && (
        <button type="button" className="cord-pn-pill" onClick={() => setPanel(true)} aria-haspopup="dialog">
          {open ? "Design en test" : "Mon mode"}
        </button>
      )}

      <dialog
        ref={dialog}
        className="cord-pn-dialog"
        aria-labelledby="cord-pn-dialog-title"
        onClose={() => setPanel(false)}
        onClick={(e) => e.target === e.currentTarget && setPanel(false)}
      >
        <div>
          <header>
            <h2 id="cord-pn-dialog-title">Peau neuve</h2>
            <button type="button" className="cord-pn-quiet" onClick={() => setPanel(false)}>
              Fermer
            </button>
          </header>
          {open && (
            <p>
              Ce design est en phase de test, il peut rester des défauts. Vote avant le {TEST.endLabel} : on décide
              ensemble s&apos;il reste à partir du 1er février.
            </p>
          )}
          <LookChooser />
          {panel && <AvisPoll app={app} api={api} />}
          <p className="cord-pn-privacy">
            Vote anonyme, sans compte. <a href={TEST.results}>Voir tous les résultats</a>
          </p>
        </div>
      </dialog>
    </>
  );
}
