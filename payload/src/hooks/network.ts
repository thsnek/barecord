// Network kill group. Blocks quest/orb/shop/collectible/checkpoint/
// wishlist fetches and enrollment underneath, not just the UI.
// Fail-open: anything not matched, and any error in matching, goes to
// the real network. Chat endpoints are never matched (see tests).
import { findAllByProps, onModule, patchInstead } from "../metro.ts";

// Path fragments, matched against the URL pathname only. Query strings
// and hosts are ignored so CDN/media URLs containing these words in a
// filename do not get blocked unless the path segment matches.
const BLOCKED_SEGMENTS = [
  "quests",
  "quest",
  "orbs",
  "collectibles",
  "collectible",
  "checkpoint",
  "wishlist",
  "shop",
  "storefront",
];

// Endpoints that must always pass even if a segment above appears.
// Sending/reading messages, auth, gateway, guilds, channels, users.
const ALLOW_PREFIXES = [
  "/channels/",
  "/guilds/",
  "/auth/",
  "/gateway",
  "/users/@me/channels",
  "/users/@me/guilds",
  "/users/@me/relationships",
  "/science", // handled separately by event name, see below
];

export function pathnameOf(url: unknown): string {
  try {
    const raw = typeof url === "string" ? url : (url as any)?.url ?? String(url ?? "");
    // Discord API client often passes relative paths like "/users/@me/quests".
    const parsed = new URL(raw, "https://discord.com/api/v9/");
    return parsed.pathname.toLowerCase();
  } catch {
    return "";
  }
}

export function isBlockedUrl(url: unknown): boolean {
  try {
    const path = pathnameOf(url);
    if (!path) return false;
    if (ALLOW_PREFIXES.some((p) => path.includes(p))) return false;
    const segments = path.split("/").filter(Boolean);
    return segments.some((s) => BLOCKED_SEGMENTS.includes(s));
  } catch {
    return false; // fail-open
  }
}

// Analytics/science events for killed features are dropped by name.
// Login/session/app events never match these words.
const BLOCKED_EVENT_WORDS = ["quest", "orb", "collectible", "shop", "checkpoint", "wishlist"];
export function isBlockedAnalyticsEvent(name: unknown): boolean {
  try {
    const n = String(name ?? "").toLowerCase();
    return BLOCKED_EVENT_WORDS.some((w) => n.includes(w));
  } catch { return false; }
}

// Empty-but-valid shapes so callers awaiting these fetches resolve
// instead of throwing. Lists get [], balances get 0-ish objects via
// the generic body; exact per-endpoint shapes are unverified on device
// and marked in PLAN.md.
export function blockedApiResult(url: unknown): any {
  const path = pathnameOf(url);
  const body: any = path.includes("balance") || path.includes("orbs")
    ? { balance: 0, orbs: 0 }
    : path.includes("collectibles") || path.includes("shop") || path.includes("quests")
      ? { items: [], quests: [], categories: [], products: [] }
      : {};
  return { ok: true, status: 200, body, text: JSON.stringify(body), barecordBlocked: true };
}

export function wrapFetch(origFetch: Function): Function {
  return function (input: any, init?: any) {
    try {
      const url = typeof input === "string" ? input : input?.url;
      if (isBlockedUrl(url)) {
        const body = JSON.stringify(blockedApiResult(url).body);
        if (typeof Response !== "undefined") {
          return Promise.resolve(new Response(body, {
            status: 200, headers: { "content-type": "application/json" },
          }));
        }
        return Promise.resolve({
          ok: true, status: 200, barecordBlocked: true,
          json: async () => JSON.parse(body), text: async () => body,
        });
      }
    } catch { /* fail-open */ }
    return origFetch.call(this, input, init);
  };
}

// Discord's API client module exposes get/post/put/patch/delete taking
// either a path string or an options object with .url. Exact export
// shape on 359.24 is unverified; we patch every candidate module that
// has all five methods and let isBlockedUrl decide per call.
const API_METHODS = ["get", "post", "put", "patch", "delete"];

export function wrapApiClient(client: any): boolean {
  if (!client || client.__barecordNetworkWrapped) return false;
  if (!API_METHODS.every((m) => typeof client[m] === "function")) return false;
  for (const method of API_METHODS) {
    patchInstead(client, method, (args, orig) => {
      try {
        const target = args[0];
        const url = typeof target === "string" ? target : target?.url;
        if (isBlockedUrl(url)) return Promise.resolve(blockedApiResult(url));
      } catch { /* fail-open */ }
      return orig(...args);
    });
  }
  client.__barecordNetworkWrapped = true;
  return true;
}

export function installNetworkHooks(g: any = globalThis): { fetch: boolean; clients: number } {
  let fetchPatched = false;
  try {
    if (typeof g.fetch === "function" && !g.fetch.__barecordWrapped) {
      const wrapped: any = wrapFetch(g.fetch);
      wrapped.__barecordWrapped = true;
      g.fetch = wrapped;
      fetchPatched = true;
    }
  } catch { /* fail-open */ }

  let clients = 0;
  const tryWrap = (exports: any) => {
    for (const cand of [exports, exports?.default]) {
      try { if (wrapApiClient(cand)) clients++; } catch { /* skip */ }
    }
  };
  for (const m of findAllByProps(...API_METHODS)) tryWrap(m);
  // Modules that load after us (most of Discord) via subscription.
  onModule((exports) => {
    try {
      if (API_METHODS.every((m) => typeof (exports as any)[m] === "function")) tryWrap(exports);
    } catch { /* skip */ }
  });
  return { fetch: fetchPatched, clients };
}
