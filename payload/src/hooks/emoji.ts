// Nitro-compatible Emoji & Sticker Picker, search, reactions, and autocomplete filter.
// Reuses Discord's own eligibility checks (getEmojiUnavailableReason & StickerSendability)
// without ever spoofing or overriding subscription status or premium entitlements.
import { nameOf } from "./elements.ts";
import { onModule, patchAfter, patchBefore, patchInstead } from "../metro.ts";

let currentUserGetter: (() => any) | null = null;
let rawUnavailableReason: ((opts: any) => any) | null = null;
let rawEmojiUtils: any = null;
let rawIsSendableSticker: ((sticker: any, user: any, channel: any) => boolean) | null = null;
let rawGetStickerSendability: ((sticker: any, user: any, channel: any) => number) | null = null;
let stickerSendableValue = 0;

// Read-only check of Discord's own UserStore premiumType (0 = free,
// 1 = Nitro Classic, 2 = Nitro, 3 = Nitro Basic). Never modifies user state.
export function getCurrentPremiumType(): number {
  try {
    const user = currentUserGetter?.();
    const type = user?.premiumType ?? user?.premium_type ?? 0;
    return typeof type === "number" ? type : 0;
  } catch { return 0; }
}

export function isNitroSubscriber(): boolean {
  return getCurrentPremiumType() > 0;
}

function isEmojiUsable(emoji: any, channel: any, guildId: any, intention: any): boolean {
  if (!emoji || typeof emoji !== "object") return false;
  // Standard Unicode emojis have no custom snowflake id (or type === 0).
  if (emoji.id == null && emoji.type !== 1 && emoji.type !== "GUILD" && emoji.type !== "PACK") {
    return true;
  }
  if (rawUnavailableReason) {
    try {
      const gid = guildId ?? channel?.guild_id ?? channel?.getGuildId?.();
      const reason = rawUnavailableReason.call(rawEmojiUtils, {
        emoji,
        channel,
        guildId: gid,
        intention,
      });
      return reason == null;
    } catch { /* fail-open to avoid breaking emoji rendering */ }
  }
  return true;
}

function isStickerUsable(sticker: any, channel: any): boolean {
  if (!sticker || typeof sticker !== "object") return false;
  const user = currentUserGetter?.();
  if (rawIsSendableSticker && user) {
    try { return Boolean(rawIsSendableSticker(sticker, user, channel)); } catch { /* fallback */ }
  }
  if (rawGetStickerSendability && user) {
    try { return rawGetStickerSendability(sticker, user, channel) === stickerSendableValue; } catch { /* fallback */ }
  }
  if (sticker.available === false) return false;
  // Fallback only if StickerSendability hasn't loaded yet: never block Nitro subscribers.
  if (isNitroSubscriber()) return true;
  const gid = channel?.guild_id ?? channel?.getGuildId?.();
  if (sticker.guild_id != null) return gid != null && sticker.guild_id === gid;
  return true;
}

// Inline banners/dividers ONLY — never omit *Modal/*Sheet/*ActionSheet components,
// because hiding a mounted modal's content leaves an invisible touch-blocking backdrop.
const EMOJI_UPSELL_COMPONENTS = new Set([
  "EmojiPickerNitroBanner", "EmojiPickerUpsellBanner", "EmojiPickerPremiumBanner",
  "EmojiPickerNitroFooter", "EmojiPickerPremiumUpsell",
  "EmojiPickerLockedDivider", "EmojiPickerNitroDivider", "EmojiPickerNitroLockedDivider",
  "NitroLockedDivider", "PremiumLockedDivider", "EmojiLockedDivider",
  "EmojiUpsellBanner", "StickerPickerPremiumSearchUpsell",
  "PremiumUpsellSectionDivider", "PremiumUpsellGradientBackground",
]);

const EMOJI_UPSELL_RE = /(?:EmojiPicker(?:Nitro|Premium|Upsell|Locked)(?:Banner|Footer|Divider)|(?:Nitro|Premium)Locked.*Divider|StickerPickerPremiumSearchUpsell)$/;

const UPSELL_SHEET_KEYS = /(?:emoji.*upsell|upsell.*emoji|sticker.*upsell|upsell.*sticker|nitro.*upsell|premium.*upsell|emoji_picker_upsell|sticker_picker_upsell|STICKER_PACK_DETAIL)/i;

function HiddenEmoji() { return null; }

function isEmojiCategoryLike(cat: any): boolean {
  return Boolean(
    cat && typeof cat === "object" &&
    ("isNitroLocked" in cat || "emojisDisabled" in cat || Array.isArray(cat.emojis))
  );
}

export function filterEmojiCategories(
  categories: any[],
  channel?: any,
  intention?: any,
): any[] {
  if (!Array.isArray(categories)) return categories;
  const out: any[] = [];
  let changed = false;
  const guildId = channel?.guild_id ?? channel?.getGuildId?.();

  for (const cat of categories) {
    if (!cat || typeof cat !== "object") {
      out.push(cat);
      continue;
    }
    if (cat.type === "UNICODE") {
      if (cat.isNitroLocked) {
        changed = true;
        out.push({ ...cat, isNitroLocked: false });
      } else {
        out.push(cat);
      }
      continue;
    }

    if (Array.isArray(cat.emojis)) {
      const disabled: Set<any> | null = cat.emojisDisabled instanceof Set ? cat.emojisDisabled : null;
      const source: any[] = cat.emojis;
      const kept = source.filter((emoji: any) => {
        if (!emoji) return false;
        if (disabled && emoji.id != null && disabled.has(emoji.id)) return false;
        return isEmojiUsable(emoji, channel, guildId, intention);
      });
      if (kept.length === 0) {
        // Drop empty server / recent / top categories completely so neither
        // section headers nor navigation bar icons appear.
        changed = true;
        continue;
      }
      const hadDisabled = disabled != null && disabled.size > 0;
      if (kept.length !== source.length || hadDisabled || cat.isNitroLocked) {
        changed = true;
        const copy: any = { ...cat, emojis: kept, isNitroLocked: false };
        if (disabled) copy.emojisDisabled = new Set();
        if ("emojisPremiumLockedCount" in copy) copy.emojisPremiumLockedCount = 0;
        if ("emojiNitroLocked" in copy) copy.emojiNitroLocked = false;
        out.push(copy);
      } else {
        out.push(cat);
      }
      continue;
    }

    // Category header/nav item without an embedded emoji list: drop if locked.
    if (cat.isNitroLocked === true) {
      changed = true;
      continue;
    }
    out.push(cat);
  }

  return changed ? out : categories;
}

export function filterStickerCategories(categories: any[], channel?: any): any[] {
  if (!Array.isArray(categories)) return categories;
  const out: any[] = [];
  let changed = false;

  for (const cat of categories) {
    if (!cat || typeof cat !== "object") {
      out.push(cat);
      continue;
    }
    if (cat.type === "EMPTY_GUILD_UPSELL" || cat.type === "GUILD_UPSELL") {
      changed = true;
      continue;
    }
    if (Array.isArray(cat.stickers)) {
      const kept = cat.stickers.filter((s: any) => isStickerUsable(s, channel));
      if (kept.length === 0) {
        changed = true;
        continue;
      }
      if (kept.length !== cat.stickers.length || cat.isNitroLocked) {
        changed = true;
        out.push({ ...cat, stickers: kept, isNitroLocked: false });
      } else {
        out.push(cat);
      }
      continue;
    }
    if (cat.isNitroLocked === true) {
      changed = true;
      continue;
    }
    out.push(cat);
  }

  return changed ? out : categories;
}

function textMatchesInlineBanner(props: any, name: string): boolean {
  // Never hide Modal/Sheet/Dialog content — only inline banners.
  if (/(?:Modal|Sheet|Dialog|Popout)/i.test(name)) return false;
  const candidates = [props?.title, props?.text, props?.label];
  for (const c of candidates) {
    if (typeof c === "string" && /^unlock every emoji with nitro/i.test(c.trim())) return true;
  }
  return false;
}

function sanitizeEmojiPickerProps(props: any): any {
  if (!props || typeof props !== "object") return props;
  let next: any = null;
  const ensure = () => (next ??= { ...props });

  if (Array.isArray(props.categories) && props.categories.some(isEmojiCategoryLike)) {
    const filtered = filterEmojiCategories(
      props.categories,
      props.channel,
      props.emojiPickerIntention ?? props.intention,
    );
    if (filtered !== props.categories) ensure().categories = filtered;
  }
  if (Array.isArray(props.lockedCategories) && props.lockedCategories.length > 0 &&
      props.lockedCategories.some(isEmojiCategoryLike)) {
    ensure().lockedCategories = [];
  }
  if (Array.isArray(props.nitroLockedCategories) && props.nitroLockedCategories.length > 0) {
    ensure().nitroLockedCategories = [];
  }
  if (Array.isArray(props.lockedEmojis) && props.lockedEmojis.length > 0) {
    ensure().lockedEmojis = [];
  }
  for (const flag of ["showNitroUpsell", "showPremiumUpsell", "hasNitroLockedEmojis", "showLockedDivider", "isNitroLocked"]) {
    if (props[flag] === true) ensure()[flag] = false;
  }
  return next ?? props;
}

export function installEmojiHooks() {
  const seen = new WeakSet();
  const seenCand = new WeakSet();

  onModule(exports => {
    if (!exports || seen.has(exports)) return;
    seen.add(exports);

    // 1. Track UserStore.getCurrentUser (read-only) & StickerSendability (read-only)
    //    so filtering always uses Discord's real entitlement & permission checks.
    for (const cand of [exports, exports.default]) {
      if (!cand || typeof cand !== "object") continue;
      if (typeof cand.getCurrentUser === "function" && typeof cand.getUser === "function") {
        if (!currentUserGetter) currentUserGetter = () => cand.getCurrentUser();
      }
      if (typeof cand.getStickerSendability === "function") {
        rawGetStickerSendability = cand.getStickerSendability;
        if (typeof cand.isSendableSticker === "function") {
          rawIsSendableSticker = cand.isSendableSticker;
        }
        if (cand.StickerSendability && typeof cand.StickerSendability.SENDABLE === "number") {
          stickerSendableValue = cand.StickerSendability.SENDABLE;
        }
      }
    }

    // 2. Patch Discord's shared EmojiUtils, StickerHooks, EmojiStore, and upsell openers.
    for (const cand of [exports, exports.default]) {
      if (!cand || typeof cand !== "object" || seenCand.has(cand)) continue;

      if (typeof cand.getEmojiUnavailableReason === "function" &&
          typeof cand.getEmojiUnavailableReasons === "function") {
        seenCand.add(cand);
        const origGetReason = cand.getEmojiUnavailableReason;
        rawUnavailableReason = origGetReason;
        rawEmojiUtils = cand;

        patchInstead(cand, "getEmojiUnavailableReasons", (args, orig) => {
          const params = args[0];
          if (!params || !Array.isArray(params.categoryEmojis)) return orig(...args);
          const usable: any[] = [];
          for (const emoji of params.categoryEmojis) {
            const reason = origGetReason.call(cand, {
              emoji,
              channel: params.channel,
              guildId: params.guildId,
              intention: params.intention,
              forceIncludeExternalGuilds: params.forceIncludeExternalGuilds,
              bypassPremiumEmojiEntitlement: params.bypassPremiumEmojiEntitlement,
            });
            if (reason == null) usable.push(emoji);
          }
          return {
            emojisDisabled: new Set(),
            emojisUnfiltered: usable,
            emojisPremiumLockedCount: 0,
            emojiNitroLocked: false,
          };
        });

        if (typeof cand.isEmojiFiltered === "function") {
          patchInstead(cand, "isEmojiFiltered", (args, orig) => {
            if (orig(...args)) return true;
            return origGetReason.apply(cand, args) != null;
          });
        }

        if (typeof cand.isEmojiCategoryNitroLocked === "function") {
          patchInstead(cand, "isEmojiCategoryNitroLocked", () => false);
        }
      }

      // EmojiStore search & autocomplete
      if (typeof cand.searchWithoutFetchingLatest === "function") {
        seenCand.add(cand);
        patchAfter(cand, "searchWithoutFetchingLatest", (args, result) => {
          if (!result || typeof result !== "object") return result;
          const opts = args[0] ?? {};
          const channel = opts.channel;
          const guildId = opts.guildId ?? channel?.guild_id ?? channel?.getGuildId?.();
          const intention = opts.intention;
          const hasLocked = Array.isArray(result.locked) && result.locked.length > 0;
          const unlocked = Array.isArray(result.unlocked)
            ? result.unlocked.filter((e: any) => isEmojiUsable(e, channel, guildId, intention))
            : result.unlocked;
          if (!hasLocked && unlocked === result.unlocked) return result;
          return { ...result, unlocked, locked: [] };
        });
      }

      // Sticker category hooks (used by StickerPicker, StickerPickerList, StickerPickerCategories)
      for (const hookName of ["useStickerCategories", "useStickerPackCategories", "useFilteredStickerPackCategories"]) {
        if (typeof cand[hookName] !== "function") continue;
        patchAfter(cand, hookName, (args, categories) => filterStickerCategories(categories, args[0]));
      }

      // Sticker picker search results & list data
      if (typeof cand.useStickerPickerListData === "function") {
        patchBefore(cand, "useStickerPickerListData", ([opts, ...rest]) => {
          if (!opts?.searchResults) return;
          const sr = opts.searchResults;
          const restStickers = Array.isArray(sr.rest)
            ? sr.rest.filter((s: any) => isStickerUsable(s, opts.channel))
            : sr.rest;
          const hasLocked = Array.isArray(sr.nitroLocked) && sr.nitroLocked.length > 0;
          if (!hasLocked && restStickers === sr.rest) return;
          return [{ ...opts, searchResults: { ...sr, rest: restStickers, nitroLocked: [] } }, ...rest];
        });
      }

      // Suppress Nitro upsell bottom sheets / modals BEFORE any overlay backdrop opens.
      for (const opener of ["openLazy", "showActionSheet", "openActionSheet"]) {
        if (typeof cand[opener] !== "function") continue;
        patchInstead(cand, opener, (args, orig) => {
          const key = args.find((a: any) => typeof a === "string" && UPSELL_SHEET_KEYS.test(a));
          if (key) return undefined;
          return orig(...args);
        });
      }
      for (const opener of ["openPremiumModal", "openPremiumUpsellModal", "showPremiumUpsell"]) {
        if (typeof cand[opener] !== "function") continue;
        patchInstead(cand, opener, () => undefined);
      }
    }

    // 3. Patch default-exported expression picker components and upsell openers.
    const def = exports.default;
    const defName = nameOf(def);
    if (typeof defName === "string") {
      if (defName === "useStickerPickerListData") {
        patchBefore(exports, "default", ([opts, ...rest]) => {
          if (!opts?.searchResults) return;
          const sr = opts.searchResults;
          const restStickers = Array.isArray(sr.rest)
            ? sr.rest.filter((s: any) => isStickerUsable(s, opts.channel))
            : sr.rest;
          const hasLocked = Array.isArray(sr.nitroLocked) && sr.nitroLocked.length > 0;
          if (!hasLocked && restStickers === sr.rest) return;
          return [{ ...opts, searchResults: { ...sr, rest: restStickers, nitroLocked: [] } }, ...rest];
        });
      } else if (defName === "openPremiumModal") {
        patchInstead(exports, "default", () => undefined);
      } else if (defName === "openStickerPackDetailActionSheet") {
        // Only suppress the Nitro upsell pack sheet for non-Nitro accounts.
        patchInstead(exports, "default", (args, orig) => {
          if (!isNitroSubscriber()) return undefined;
          return orig(...args);
        });
      } else if (/^(?:EmojiPickerList|EmojiPickerCategories|EmojiPickerCategoryBar|EmojiPickerCategoryList|EmojiPickerNavigation|ReactionEmojiPickerList)$/.test(defName)) {
        const owner = typeof def?.type === "function" ? def : exports;
        const field = typeof def?.type === "function" ? "type" : "default";
        patchBefore(owner, field, ([props, ...rest]) => {
          const next = sanitizeEmojiPickerProps(props);
          return next === props ? undefined : [next, ...rest];
        });
      }
    }

    // 4. JSX-level filtering for inline Nitro banners, purple paywall dividers,
    //    and inline emoji category-bearing components (never hide mounted modals/sheets).
    if (typeof exports.jsx === "function" && typeof exports.jsxs === "function") {
      for (const key of ["jsx", "jsxs"]) {
        patchInstead(exports, key, (args, render) => {
          const [type, props] = args;
          const name = nameOf(type) ?? "";
          if (name && (EMOJI_UPSELL_COMPONENTS.has(name) || EMOJI_UPSELL_RE.test(name))) {
            return render(HiddenEmoji, props?.key == null ? {} : { key: props.key }, ...args.slice(2));
          }
          if (props && textMatchesInlineBanner(props, name)) {
            return render(HiddenEmoji, props?.key == null ? {} : { key: props.key }, ...args.slice(2));
          }
          if (props && typeof props === "object" &&
              ((Array.isArray(props.categories) && props.categories.some(isEmojiCategoryLike)) ||
               Array.isArray(props.nitroLockedCategories) ||
               props.showLockedDivider === true)) {
            const next = sanitizeEmojiPickerProps(props);
            if (next !== props) return render(type, next, ...args.slice(2));
          }
          return render(...args);
        });
      }
    }
  });
}
