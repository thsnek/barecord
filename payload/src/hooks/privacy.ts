import { onModule } from "../metro.ts";

// These are account preferences. Leave Discord's reads and error UI intact.
// Wait for the signed-in user's consent store and defer writes past Flux dispatch.
export function installPrivacy() {
  let store: any, actions: any, queued = false;
  const settings = new Map<string, any>();
  const attempted = new Set<string>();
  const keys = ["DropsOptedOut", "Quests3PDataOptedOut", "PinotMemberOptedOut"];

  function send(key: string, update: () => any) {
    if (attempted.has(key)) return;
    attempted.add(key);
    try { Promise.resolve(update()).catch(() => {}); } catch { /* Retry next session. */ }
  }

  function schedule() {
    if (queued || !store) return;
    queued = true;
    Promise.resolve().then(() => {
      queued = false;
      if (!store.fetchedConsents && !store.receivedConsentsInConnectionOpen) {
        attempted.clear();
        return;
      }
      if (actions) {
        const revoke = ["usage_statistics", "personalization"].filter(id => store.hasConsented(id) === true);
        // 359.24 setConsents(grant, revoke)
        if (revoke.length) send("consents", () => actions.setConsents([], revoke));
      }
      for (const [key, setting] of settings) {
        try {
          if (setting.getSetting() === false) send(key, () => setting.updateSetting(true));
        } catch { /* Unavailable setting. */ }
      }
    }).catch(() => {});
  }

  onModule(exports => {
    for (const mod of [exports, exports.default]) {
      if (!mod) continue;
      if (!store && typeof mod.hasConsented === "function" && typeof mod.addChangeListener === "function"
          && "fetchedConsents" in mod) {
        store = mod;
        store.addChangeListener(schedule);
        schedule();
      }
      if (!actions && typeof mod.setConsents === "function" && typeof mod.fetchConsents === "function") {
        actions = mod;
        schedule();
      }
      for (const key of keys) {
        if (settings.has(key)) continue;
        const setting = mod[key];
        if (typeof setting?.updateSetting === "function" && typeof setting.getSetting === "function") {
          settings.set(key, setting);
          schedule();
        }
      }
    }
  });
}
