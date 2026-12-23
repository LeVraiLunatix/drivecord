/**
 * Les votes du test « Peau neuve » (nouveau design de la suite), pour toutes les apps Cord.
 *
 * Rangés dans la table `RateLimit` existante, comme les réglages durables de cord-sync.ts : pas de
 * migration à passer pour un test d'un mois. Une ligne par votant, app et question :
 *   key       = avis:<test>:<app>:<question>:<votant>
 *   count     = rang de la réponse dans QUESTIONS (à partir de 1)
 *   expiresAt = bien après la fin du test, pour qu'aucune purge ne les efface avant la décision
 */
import { prisma } from "@/lib/prisma";
import { APPS, QUESTIONS, TEST, isTestOpen, type AvisApp, type AvisResults, type Tally } from "@/kitcord/peau-neuve";

const PREFIX = `avis:${TEST.id}:`;
const KEEP_UNTIL = new Date("2028-01-01T00:00:00Z");

export type Vote = { app: AvisApp; voter: string; question: string; choice: string };

/** Rien de ce qui arrive du réseau n'est cru : app, question et réponse doivent exister. */
export function parseVote(body: unknown): Vote | null {
  if (typeof body !== "object" || body === null) return null;
  const { app, voter, question, choice } = body as Record<string, unknown>;
  const q = QUESTIONS.find((x) => x.id === question);
  if (!q || !q.choices.some((c) => c.id === choice)) return null;
  if (!APPS.includes(app as AvisApp)) return null;
  if (typeof voter !== "string" || !/^[0-9a-f]{32}$/.test(voter)) return null;
  return { app: app as AvisApp, voter, question: q.id, choice: choice as string };
}

export async function saveVote({ app, voter, question, choice }: Vote): Promise<void> {
  const rank = QUESTIONS.find((q) => q.id === question)!.choices.findIndex((c) => c.id === choice) + 1;
  const key = `${PREFIX}${app}:${question}:${voter}`;
  await prisma.rateLimit.upsert({
    where: { key },
    create: { key, count: rank, expiresAt: KEEP_UNTIL },
    update: { count: rank },
  });
}

export type VoteRow = { app: string; question: string; rank: number; votes: number };

const emptyTally = (): Tally =>
  Object.fromEntries(QUESTIONS.map((q) => [q.id, Object.fromEntries(q.choices.map((c) => [c.id, 0]))]));

export function tally(rows: VoteRow[], open: boolean): AvisResults {
  const total = emptyTally();
  const apps: Record<string, Tally> = {};
  for (const row of rows) {
    const choice = QUESTIONS.find((q) => q.id === row.question)?.choices[row.rank - 1];
    if (!choice || !APPS.includes(row.app as AvisApp)) continue;
    apps[row.app] ??= emptyTally();
    apps[row.app]![row.question]![choice.id]! += row.votes;
    total[row.question]![choice.id]! += row.votes;
  }
  return { open, total, apps };
}

export async function readResults(): Promise<AvisResults> {
  const rows = await prisma.$queryRaw<VoteRow[]>`
    SELECT split_part("key", ':', 3) AS "app",
           split_part("key", ':', 4) AS "question",
           "count" AS "rank",
           COUNT(*)::int AS "votes"
    FROM "RateLimit"
    WHERE "key" LIKE ${`${PREFIX}%`}
    GROUP BY 1, 2, 3`;
  return tally(rows, isTestOpen());
}

/** Les sites de la suite qui peuvent envoyer un vote depuis leur propre domaine. */
export function isSuiteOrigin(origin: string): boolean {
  let host: string;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:") return false;
    host = url.host;
  } catch {
    return false;
  }
  return (
    host === "drivecord.app" ||
    host === "cordsuite.app" ||
    host.endsWith(".cordsuite.app") ||
    host === "cordsuite.vercel.app" ||
    host === "tunecord.vercel.app"
  );
}
