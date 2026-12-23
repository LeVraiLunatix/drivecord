/**
 * /api/avis — les votes du test « Peau neuve », communs à toute la suite Cord.
 *
 * GET  : résultats publics (uniquement des totaux, jamais les votants).
 * POST : { app, voter, question, choice }. Anonyme ; revoter remplace la réponse précédente.
 * Les autres sites Cord appellent cette route depuis leur domaine, d'où le CORS (sans cookies).
 */
import { NextResponse } from "next/server";
import { isSuiteOrigin, parseVote, readResults, saveVote } from "@/lib/avis";
import { getClientIp, rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { isTestOpen } from "@/kitcord/peau-neuve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin || !isSuiteOrigin(origin)) return { Vary: "Origin" };
  return {
    Vary: "Origin",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

export function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: cors(req) });
}

export async function GET(req: Request) {
  const headers = { ...cors(req), "Cache-Control": "no-store" };
  try {
    const rl = await rateLimit(`avis:lire:ip:${getClientIp(req)}`, 60, 60);
    if (!rl.ok) {
      return NextResponse.json({ error: "Trop de requêtes." }, { status: 429, headers: { ...headers, ...rateLimitHeaders(rl) } });
    }
    return NextResponse.json(await readResults(), { headers });
  } catch (err) {
    console.error("[avis:GET]", err);
    return NextResponse.json({ error: "Erreur interne du serveur." }, { status: 500, headers });
  }
}

export async function POST(req: Request) {
  const headers = { ...cors(req), "Cache-Control": "no-store" };
  if (!isTestOpen()) return NextResponse.json({ error: "Les votes sont clos." }, { status: 410, headers });

  const vote = parseVote(await req.json().catch(() => null));
  if (!vote) return NextResponse.json({ error: "Vote invalide." }, { status: 400, headers });

  try {
    // Trois questions, avec de la marge pour changer d'avis et pour les connexions partagées.
    const rl = await rateLimit(`avis:vote:ip:${getClientIp(req)}`, 40, 3600);
    if (!rl.ok) {
      return NextResponse.json({ error: "Trop de votes d'un coup. Réessaie plus tard." }, { status: 429, headers: { ...headers, ...rateLimitHeaders(rl) } });
    }
    await saveVote(vote);
    return NextResponse.json(await readResults(), { headers });
  } catch (err) {
    console.error("[avis:POST]", err);
    return NextResponse.json({ error: "Erreur interne du serveur." }, { status: 500, headers });
  }
}
