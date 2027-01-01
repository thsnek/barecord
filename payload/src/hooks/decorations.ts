// Decoration kill. Strip decoration fields from user/profile objects so
// they never render and their assets never download. Permanent, no
// toggle, per Snek. Pure function is unit tested; store wiring is
// subscription based and honest about unverified shapes.
import { onModule, patchAfter, patchInstead } from "../metro.ts";

export const DECORATION_FIELDS = [
  "avatar_decoration", "avatarDecoration", "avatar_decoration_data", "avatarDecorationData",
  "profile_effect", "profileEffect", "profile_effect_id", "profileEffectId",
  "nameplate", "nameplate_id",
  "display_name_style", "displayNameStyle", "display_name_styles", "displayNameStyles",
  "collectibles", "profile_frame", "profileFrame",
  "profileFrameId", "profile_frame_id", "nameplateId", "avatarDecorationId",
  "theme_colors", "themeColors", "primary_guild", "primaryGuild", "clan",
];

// Strip in place, return same object. Theme colors are only removed
// inside a profile_theme/theme object so role/embed colors elsewhere
// are untouched.
export function stripDecorations<T>(obj: T, depth = 0): T {
  if (!obj || typeof obj !== "object" || depth > 4) return obj;
  const rec: any = obj as any;
  for (const field of DECORATION_FIELDS) {
    if (field in rec) rec[field] = null;
  }
  for (const key of ["profile_theme", "profileTheme"]) {
    if (rec[key] && typeof rec[key] === "object") rec[key] = null;
  }
  for (const key of ["user", "profile", "member", "author"]) {
    if (rec[key] && typeof rec[key] === "object") stripDecorations(rec[key], depth + 1);
  }
  return obj;
}

const USER_GETTERS = ["getUser", "getCurrentUser", "getProfile", "getMember"];
export function installDecorationHooks(): { patched: string[] } {
  const patched: string[] = [];
  const seen = new WeakSet();
  onModule((exports: any) => {
    // Match the native "asset absent" results before an image loader can
    // request the URL. Regular avatars and user banners have separate APIs.
    if (!seen.has(exports)) {
      seen.add(exports);
      // The editor watches the blocked purchase request for errors.
      // Keep Discord's hook sequence intact and leave other toasts alone.
      if (exports.default?.name === "useCollectiblesPurchasesLoadFailedToast") {
        patchInstead(exports, "default", (_, render) => render(null));
      }
      for (const key of ["getCollectiblesItemAssetUrl", "getAvatarDecorationURL", "getGuildTagBadgeUrl"]) {
        if (typeof exports[key] === "function") {
          patchInstead(exports, key, () => key === "getGuildTagBadgeUrl" ? undefined : null);
        }
      }
    }
    for (const cand of [exports, exports?.default]) {
      if (!cand || typeof cand !== "object" || cand.__barecordDecoWrapped) continue;
      const getters = USER_GETTERS.filter((g) => typeof cand[g] === "function");
      // Require at least two user-store-ish getters to avoid patching
      // random modules. Exact 359.24 store shape is unverified.
      if (getters.length < 2) continue;
      for (const g of getters) {
        patchAfter(cand, g, (_args, result) => stripDecorations(result));
        patched.push(g);
      }
      cand.__barecordDecoWrapped = true;
    }
  });
  return { patched };
}
