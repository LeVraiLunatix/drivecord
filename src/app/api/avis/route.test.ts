import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upsert = vi.fn();
const queryRaw = vi.fn();
const rateLimit = vi.fn();

vi.mock("@/lib/prisma", () => ({ prisma: { rateLimit: { upsert: (a: unknown) => upsert(a) }, $queryRaw: () => queryRaw() } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...a: unknown[]) => rateLimit(...a),
  rateLimitHeaders: () => ({ "Retry-After": "30" }),
  getClientIp: () => "1.2.3.4",
}));

import { GET, OPTIONS, POST } from "./route";
import { isSuiteOrigin, tally } from "@/lib/avis";

const VOTER = "0123456789abcdef0123456789abcdef";
const vote = { app: "sharecord", voter: VOTER, question: "garder", choice: "retouches" };
const post = (body: unknown, origin?: string) =>
  POST(new Request("https://drivecord.app/api/avis", { method: "POST", body: JSON.stringify(body), headers: origin ? { origin } : {} }));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-10T12:00:00Z") });
  upsert.mockReset().mockResolvedValue({});
  queryRaw.mockReset().mockResolvedValue([{ app: "sharecord", question: "garder", rank: 2, votes: 3 }]);
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => vi.useRealTimers());

describe("POST /api/avis", () => {
  it("enregistre le vote et renvoie les totaux", async () => {
    const res = await post(vote);
    expect(res.status).toBe(200);
    expect(upsert.mock.calls[0]![0]).toMatchObject({
      where: { key: `avis:2027-01:sharecord:garder:${VOTER}` },
      create: { count: 2 },
      update: { count: 2 },
    });
    const body = await res.json();
    expect(body.total.garder).toEqual({ oui: 0, retouches: 3, non: 0 });
    expect(body.apps.sharecord.garder.retouches).toBe(3);
  });

  it("refuse une app, une question, une réponse ou un votant inconnus", async () => {
    for (const bad of [{ app: "autre" }, { question: "x" }, { choice: "x" }, { voter: "a:b" }, { voter: 3 }]) {
      expect((await post({ ...vote, ...bad })).status).toBe(400);
    }
    expect((await post(null)).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("accepte jusqu'au 31 janvier à minuit (Paris), plus après", async () => {
    vi.setSystemTime(new Date("2027-01-31T22:59:59Z"));
    expect((await post(vote)).status).toBe(200);
    vi.setSystemTime(new Date("2027-01-31T23:00:00Z"));
    expect((await post(vote)).status).toBe(410);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("limite le nombre de votes par adresse", async () => {
    rateLimit.mockResolvedValue({ ok: false });
    expect((await post(vote)).status).toBe(429);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("n'ouvre le CORS qu'aux sites de la suite", async () => {
    expect((await post(vote, "https://share.cordsuite.app")).headers.get("access-control-allow-origin")).toBe("https://share.cordsuite.app");
    expect((await post(vote, "https://exemple.com")).headers.get("access-control-allow-origin")).toBeNull();
    const pre = OPTIONS(new Request("https://drivecord.app/api/avis", { method: "OPTIONS", headers: { origin: "https://cordsuite.app" } }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("https://cordsuite.app");
    expect(isSuiteOrigin("https://pirate-cordsuite.app")).toBe(false);
    expect(isSuiteOrigin("http://drivecord.app")).toBe(false);
  });
});

describe("GET /api/avis", () => {
  it("ne renvoie que des totaux", async () => {
    const res = await GET(new Request("https://drivecord.app/api/avis"));
    expect(res.status).toBe(200);
    expect(JSON.stringify(await res.json())).not.toContain(VOTER);
  });

  it("ignore les lignes qui ne correspondent à rien", () => {
    const r = tally([{ app: "drivecord", question: "mode", rank: 9, votes: 5 }, { app: "x", question: "mode", rank: 1, votes: 5 }], true);
    expect(r.apps).not.toHaveProperty("x");
    expect(r.total.mode).toEqual({ classique: 0, jour: 0, nuit: 0 });
  });
});
