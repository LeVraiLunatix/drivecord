"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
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
              onChange={() => update({ look: l.id, answered: true })}
            />
            <span className="cord-pn-preview" data-look={l.id} aria-hidden="true">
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
              {show && <span className="cord-pn-bar" style={{ width: `${share}%` }} aria-hidden="true" />}
              <span>{c.label}</span>
              {show && <span className="cord-pn-share">{share} %</span>}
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
              onClick={() => {
                update({ look: "jour", answered: true });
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
