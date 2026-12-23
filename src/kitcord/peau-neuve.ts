/**
 * « Peau neuve » : le nouveau design (cordon tressé, sable et cuivre), en phase de test.
 *
 * Règle du test : personne ne change de design sans l'avoir accepté. Sans choix enregistré, le site
 * reste en « classique ». Le choix est gardé sur l'appareil et se change à tout moment.
 *
 * Ce fichier ne dépend ni de React ni du navigateur au chargement : le serveur qui reçoit les votes
 * (Drivecord, /api/avis) s'en sert aussi pour valider ce qu'on lui envoie.
 */

export type Look = "classique" | "jour" | "nuit";

export const LOOKS: { id: Look; label: string; hint: string }[] = [
  { id: "classique", label: "Classique", hint: "Le design actuel" },
  { id: "jour", label: "Cordon jour", hint: "Sable et cuivre" },
  { id: "nuit", label: "Cordon nuit", hint: "Cuivre sur brun nuit" },
];

export const TEST = {
  id: "2027-01",
  /** Fin des votes : le 31 janvier 2027 à minuit, heure de Paris. */
  end: "2027-02-01T00:00:00+01:00",
  endLabel: "31 janvier",
  /** Un seul carnet de votes pour toute la suite. */
  api: "https://drivecord.app/api/avis",
  results: "https://drivecord.app/peau-neuve",
} as const;

export const APPS = ["drivecord", "sharecord", "tunecord", "cordsuite", "kit", "developers"] as const;
export type AvisApp = (typeof APPS)[number];

export type Question = { id: string; title: string; choices: { id: string; label: string }[] };

export const QUESTIONS: Question[] = [
  {
    id: "garder",
    title: "On garde le nouveau design en février ?",
    choices: [
      { id: "oui", label: "Oui, on garde" },
      { id: "retouches", label: "Oui, avec des retouches" },
      { id: "non", label: "Non, je préfère l'ancien" },
    ],
  },
  {
    id: "mode",
    title: "Ton mode préféré ?",
    choices: LOOKS.map(({ id, label }) => ({ id, label })),
  },
  {
    id: "atout",
    title: "Ce que tu préfères dans le nouveau ?",
    choices: [
      { id: "couleurs", label: "Les couleurs" },
      { id: "logo", label: "Le logo" },
      { id: "cordon", label: "Le cordon tressé" },
      { id: "rien", label: "Rien de tout ça" },
    ],
  },
];

/** Nombre de votes par question puis par réponse. */
export type Tally = Record<string, Record<string, number>>;
export type AvisResults = { open: boolean; total: Tally; apps: Record<string, Tally> };

export const isTestOpen = (now: number = Date.now()) => now < Date.parse(TEST.end);
export const isLook = (v: unknown): v is Look => LOOKS.some((l) => l.id === v);

// ── Choix du visiteur (sur l'appareil) ─────────────────────────────────────

const LOOK_KEY = "cord-look";
const STATE_KEY = "cord-peau-neuve";

export type PeauNeuveState = {
  /** null = jamais choisi, donc classique. */
  look: Look | null;
  /** L'annonce a reçu une réponse (acceptée ou refusée). */
  answered: boolean;
  voter: string | null;
  votes: Record<string, string>;
};

export const INITIAL: PeauNeuveState = { look: null, answered: false, voter: null, votes: {} };

let current: PeauNeuveState | null = null;
const listeners = new Set<() => void>();

function read(): PeauNeuveState {
  try {
    const look = localStorage.getItem(LOOK_KEY);
    const raw = JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}") as Partial<PeauNeuveState>;
    return {
      look: isLook(look) ? look : null,
      answered: raw.answered === true,
      voter: typeof raw.voter === "string" ? raw.voter : null,
      votes: raw.votes && typeof raw.votes === "object" ? raw.votes : {},
    };
  } catch {
    return INITIAL;
  }
}

export function getState(): PeauNeuveState {
  return (current ??= read());
}

function apply(look: Look | null) {
  const root = document.documentElement;
  if (look === "jour" || look === "nuit") root.dataset.cordLook = look;
  else delete root.dataset.cordLook;
}

export function update(patch: Partial<PeauNeuveState>) {
  const next = { ...getState(), ...patch };
  current = next;
  apply(next.look);
  try {
    if (next.look) localStorage.setItem(LOOK_KEY, next.look);
    const { answered, voter, votes } = next;
    localStorage.setItem(STATE_KEY, JSON.stringify({ answered, voter, votes }));
  } catch {
    /* stockage bloqué : le choix vaut pour cette visite */
  }
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== LOOK_KEY && e.key !== STATE_KEY) return;
    current = read();
    apply(current.look);
    listener();
  };
  listeners.add(listener);
  // Si React a dû reconstruire la page, l'attribut posé par LOOK_SCRIPT est parti avec elle.
  apply(getState().look);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** À poser en ligne tout en haut du <body> : évite de voir l'ancien design une fraction de seconde. */
export const LOOK_SCRIPT = `try{var l=localStorage.getItem("${LOOK_KEY}");if(l==="jour"||l==="nuit")document.documentElement.dataset.cordLook=l}catch(e){}`;

// ── Votes ──────────────────────────────────────────────────────────────────

export async function fetchResults(api: string = TEST.api): Promise<AvisResults> {
  const r = await fetch(api, { credentials: "omit" });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as AvisResults;
}

export async function sendVote(app: AvisApp, question: string, choice: string, api: string = TEST.api): Promise<AvisResults> {
  const voter = getState().voter ?? newVoter();
  const r = await fetch(api, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ app, voter, question, choice }),
  });
  if (!r.ok) throw new Error(String(r.status));
  const results = (await r.json()) as AvisResults;
  update({ voter, votes: { ...getState().votes, [question]: choice } });
  return results;
}

/** Un numéro tiré au hasard, sans lien avec un compte : il sert seulement à pouvoir changer son vote. */
function newVoter(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const voter = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  update({ voter });
  return voter;
}
