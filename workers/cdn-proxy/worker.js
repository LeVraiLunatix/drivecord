// Proxy Discord CDN → navigateur (contourne le CORS), hors Vercel : le trafic ne compte plus en Fast Origin Transfer.
// Même contrat que /api/proxy : GET ?u=<url signée cdn.discordapp.com | media.discordapp.net>, Range transmis.
const HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net"]);
const FORWARD_REQ = ["range", "if-range", "if-none-match", "if-modified-since"];
const FORWARD_RES = ["content-type", "content-length", "content-range", "accept-ranges", "last-modified", "etag"];
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
  "access-control-allow-headers": "range, if-range, if-none-match, if-modified-since",
  "access-control-expose-headers": "content-length, content-range, accept-ranges, content-type, etag",
  "access-control-max-age": "86400",
};

const allowed = (s) => {
  try {
    const u = new URL(s);
    return u.protocol === "https:" && HOSTS.has(u.hostname) && !u.port && !u.username && !u.password && s.length <= 2048;
  } catch { return false; }
};
const fail = (status, msg) => new Response(msg, { status, headers: { ...CORS, "cache-control": "no-store" } });

export default {
  async fetch(req) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== "GET" && req.method !== "HEAD") return fail(405, "Method not allowed");
    const target = new URL(req.url).searchParams.get("u");
    if (!target) return fail(400, "Missing `u` query parameter");
    if (!allowed(target)) return fail(403, "Forbidden URL");

    const headers = new Headers();
    for (const h of FORWARD_REQ) { const v = req.headers.get(h); if (v) headers.set(h, v); }

    let current = target;
    let upstream;
    try {
      for (let hop = 0; ; hop++) {
        // Une URL signée sert toujours les mêmes octets : cache Cloudflare 24 h (gère aussi les Range).
        upstream = await fetch(current, { method: req.method, headers, redirect: "manual", cf: { cacheEverything: true, cacheTtl: 86400 } });
        const loc = upstream.headers.get("location");
        if (upstream.status < 300 || upstream.status >= 400 || !loc) break;
        if (hop >= 3) return fail(502, "Too many redirects");
        current = new URL(loc, current).toString();
        if (!allowed(current)) return fail(403, "Forbidden redirect");
      }
    } catch (e) {
      return fail(502, `Upstream fetch failed: ${e.message}`);
    }

    const out = new Headers(CORS);
    for (const h of FORWARD_RES) { const v = upstream.headers.get(h); if (v) out.set(h, v); }
    if (!out.has("accept-ranges")) out.set("accept-ranges", "bytes");
    const ok = upstream.status === 200 || upstream.status === 206;
    out.set("cache-control", ok ? "public, max-age=86400, immutable" : "no-store");
    return new Response(upstream.body, { status: upstream.status, headers: out });
  },
};
