// Network kill group. Blocks quest/orb/shop/collectible/checkpoint/
// wishlist fetches and enrollment underneath, not just the UI.
// Fail-open: anything not matched, and any error in matching, goes to
// the real network. Chat endpoints are never matched (see tests).
import { onModule, patchInstead } from "../metro.ts";

// The prelude can run before React Native installs URL. Accept relative
// API routes and explicit Discord API origins only.
export function pathnameOf(input: unknown): string {
  const raw = typeof input === "string" ? input : (input as any)?.url;
  if (typeof raw !== "string") return "";
  const path = raw.split(/[?#]/, 1)[0].toLowerCase();
  const relative = path.replace(/^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com(?=\/api\/)/, "");
  return relative.replace(/^\/?api\/(?:v\d+\/)?/, "/");
}

// Anchored to first-party API resources. In particular, do not match
// /channels/.../messages, /discovery/applications/search, or arbitrary CDNs.
const feature = /^\/?(?:users\/(?:@me|\d+)\/)?(?:ads|quests?|orbs|virtual-currency|collectibles?(?:-shop|-products|-marketing|-categories|-purchases|-collection-sequenced-offers)?|checkpoint|wishlists?|shop|storefronts?|slayer-storefront|game-shop|avatar-decoration-presets|profile-effects|profile-frames|nameplates|claim-premium-collectibles-product|premium-marketing|promotions|outbound-promotions|user-trial-offers|user-discount-offers|trial-offers|discount-offers|nitro-offers|upsells|referrals|referral-program|premium-groups?|guild-role-subscriptions|role-subscriptions|creator-monetization|guild-powerups|powerups|surveys|qualtrics)(?:\/|$)/;
const billingPromo = /^\/?(?:users\/(?:@me|\d+)\/)?billing\/(?:user-trial-offers|user-discount-offers|user-offer|promotions)(?:\/|$)/;
const guildMonetization = /^\/?guilds\/\d+\/(?:powerups|role-subscriptions|creator-monetization|soundboard-sounds)(?:\/|$)/;
const discovery = /^\/?(?:media\/v1\/collectibles-shop|discovery\/(?:quests|applications\/categories|servers)|activities\/shelf|embedded-activities|soundboard-default-sounds|applications\/trending|premium-marketing(?:\/|$)|store\/browse|entitlements\/gift-codes)(?:\/|$)/;
const decorationAsset = /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/(?:media\/v1\/collectibles-shop|clan-badges|avatar-decoration-presets|assets\/collectibles|collectibles|profile-effects|profile-frames|nameplates)\//;
const trackerHost = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google-analytics\.com|analytics\.google\.com|googletagmanager\.com|app-measurement\.com|doubleclick\.net|googlesyndication\.com|googleadservices\.com|appsflyer\.com|appsflyersdk\.com|sentry\.io|qualtrics\.com)(?:\/|:|$)/;

export function isBlockedUrl(url: unknown): boolean {
  try {
    const path = pathnameOf(url);
    return feature.test(path) || billingPromo.test(path) || guildMonetization.test(path)
      || discovery.test(path) || decorationAsset.test(path) || trackerHost.test(path);
  } catch { return false; }
}

// Analytics/science events for killed features are dropped by name.
// Login/session/app events never match these words.
const BLOCKED_EVENT_WORDS = [
  "quest", "orb", "collectible", "shop", "checkpoint", "wishlist", "ad", "sponsored",
  "nitro", "upsell", "premium", "boost", "powerup", "promo", "promotion",
  "gift", "gifting", "trial", "offer", "referral", "survey", "qualtrics",
];
export function isBlockedAnalyticsEvent(name: unknown): boolean {
  try {
    const n = String(name ?? "").replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().split(/[^a-z]+/);
    return BLOCKED_EVENT_WORDS.some((w) => n.includes(w) || n.includes(w + "s"));
  } catch { return false; }
}

// Empty-but-valid shapes so callers awaiting these fetches resolve
// instead of throwing. Lists get [], balances get 0-ish objects via
// the generic body; exact per-endpoint shapes are unverified on device
// and marked in PLAN.md.
export function blockedApiResult(url: unknown): any {
  const path = pathnameOf(url);
  // The purchases reducer maps response.body directly. The category
  // reducer reads response.body.categories instead.
  const body: any = /\/(?:collectibles-purchases|soundboard-default-sounds)\/?$/.test(path) ? []
    : path.includes("balance") || path.includes("orbs") || path.includes("virtual-currency")
    ? { balance: 0, orbs: 0, total_redeemed: 0 }
    : path.includes("collectibles") || path.includes("shop") || path.includes("quests") || path.includes("wishlist") || path.includes("storefront") || path.includes("soundboard") || path.includes("embedded-activities")
      ? { items: [], quests: [], categories: [], products: [], purchases: [], offers: [] }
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
          json: () => Promise.resolve(JSON.parse(body)), text: () => Promise.resolve(body),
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
  const state = { fetch: false, clients: 0 };
  function patchFetch() {
    try {
      if (typeof g.fetch === "function" && !g.fetch.__barecordWrapped) {
        const wrapped: any = wrapFetch(g.fetch);
        wrapped.__barecordWrapped = true;
        g.fetch = wrapped;
        state.fetch = true;
      }
    } catch { /* fail-open */ }
  }
  patchFetch();
  const analytics = new WeakSet();
  const quests = new WeakSet();
  onModule(exports => {
    // React Native may install its fetch polyfill after our prelude.
    const fetch = Object.getOwnPropertyDescriptor(g, "fetch")?.value;
    if (typeof fetch === "function" && !fetch.__barecordWrapped) patchFetch();
    for (const cand of [exports, exports.default]) {
      if (!cand) continue;
      try {
        // Avoid a synthetic successful enrollment even if HTTP is bypassed.
        if (typeof cand.enrollInQuest === "function" && cand.QuestEnrollmentResultType?.UNKNOWN_ERROR
            && !quests.has(cand)) {
          patchInstead(cand, "enrollInQuest", () =>
            Promise.resolve({type: cand.QuestEnrollmentResultType.UNKNOWN_ERROR}));
          quests.add(cand);
        }
        if (wrapApiClient(cand)) state.clients++;
        const http = Object.getOwnPropertyDescriptor(cand, "HTTP")?.value;
        if (http && wrapApiClient(http)) state.clients++;
        if (!analytics.has(cand) && typeof cand.track === "function" &&
            typeof cand.trackImpression === "function") {
          patchInstead(cand, "track", (args, orig) => {
            if (!isBlockedAnalyticsEvent(args[0])) return orig(...args);
          });
          analytics.add(cand);
        }
      } catch { /* unsupported or frozen module */ }
    }
  });
  return state;
}
