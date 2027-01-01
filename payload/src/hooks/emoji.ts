// Nitro-compatible Emoji Picker, search, reactions, and autocomplete filter.
// Reuses Discord's own eligibility checks (getEmojiUnavailableReason) without
// ever spoofing or overriding subscription status or premium entitlements.
import { nameOf } from "./elements.ts";
import { onModule, patchAfter, patchBefore, patchInstead } from "../metro.ts";

let currentUserGetter: (() => any) | null = null;
let rawUnavailableReason: ((opts: any) => any) | null = null;
let rawEmojiUtils: any = null;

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

const EMOJI_UPSELL_COMPONENTS = new Set([
  "EmojiPickerNitroBanner", "EmojiPickerUpsellBanner", "EmojiPickerPremiumBanner",
  "EmojiPickerNitroFooter", "EmojiPickerPremiumUpsell", "EmojiPickerUpsell",
  "EmojiPickerLockedDivider", "EmojiPickerNitroDivider", "EmojiPickerNitroLockedDivider",
  "NitroLockedDivider", "PremiumLockedDivider", "EmojiLockedDivider",
  "EmojiUpsellBanner", "EmojiUpsellSheet", "EmojiUpsellActionSheet", "EmojiUpsellModal",
  "EmojiPurchaseSheet", "NitroEmojiUpsell", "NitroEmojiUpsellSheet", "NitroEmojiUpsellModal",
  "CustomEmojiUpsell", "AnimatedEmojiUpsell", "ReactionEmojiUpsell",
]);

const EMOJI_UPSELL_RE = /(?:EmojiPicker(?:Nitro|Premium|Upsell|Locked)|(?:Emoji|Reaction)(?:Upsell|Purchase|NitroUpsell)|(?:Nitro|Premium)Locked.*Divider|UpYourEmojiGame)/;

const EMOJI_UPSELL_SHEET_KEYS = /(?:emoji.*upsell|upsell.*emoji|nitro.*emoji|premium.*emoji.*upsell|emoji_picker_upsell)/i;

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

function textMatchesUpsell(props: any): boolean {
  const candidates = [props?.title, props?.header, props?.heading, props?.body, props?.description, props?.text, props?.label];
  for (const c of candidates) {
    if (typeof c !== "string") continue;
    if (/^(?:unlock every emoji with nitro|up your emoji game)/i.test(c.trim())) return true;
    if (/custom emojis anywhere\. available with nitro/i.test(c)) return true;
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

    // 1. Track UserStore.getCurrentUser (read-only) so other hooks can check
    //    real Nitro status without ever mutating or spoofing it.
    for (const cand of [exports, exports.default]) {
      if (cand && typeof cand.getCurrentUser === "function" && typeof cand.getUser === "function") {
        if (!currentUserGetter) currentUserGetter = () => cand.getCurrentUser();
      }
    }

    // 2. Patch Discord's shared EmojiUtils module (used by Emoji Picker,
    //    Frequently Used, Reactions, Search, and Autocomplete).
    for (const cand of [exports, exports.default]) {
      if (!cand || typeof cand !== "object" || seenCand.has(cand)) continue;
      if (typeof cand.getEmojiUnavailableReason === "function" &&
          typeof cand.getEmojiUnavailableReasons === "function") {
        seenCand.add(cand);
        const origGetReason = cand.getEmojiUnavailableReason;
        rawUnavailableReason = origGetReason;
        rawEmojiUtils = cand;

        // Reuse Discord's own eligibility check per emoji; exclude any emoji
        // that cannot be used in the current channel/intention/subscription.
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

        // Treat any unavailable/Nitro-locked emoji as filtered in picker/search/
        // autocomplete/reactions. Message rendering never calls isEmojiFiltered,
        // and outgoing validation uses isEmojiPremiumLocked (left untouched).
        if (typeof cand.isEmojiFiltered === "function") {
          patchInstead(cand, "isEmojiFiltered", (args, orig) => {
            if (orig(...args)) return true;
            return origGetReason.apply(cand, args) != null;
          });
        }

        // Visible categories only contain usable emojis, so never show locked styling.
        if (typeof cand.isEmojiCategoryNitroLocked === "function") {
          patchInstead(cand, "isEmojiCategoryNitroLocked", () => false);
        }
      }

      // 3. Patch EmojiStore search & autocomplete (searchWithoutFetchingLatest)
      //    so locked emojis never surface in search results or :autocomplete:.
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

      // 4. Suppress emoji Nitro purchase bottom sheets if triggered directly.
      for (const opener of ["openLazy", "showActionSheet", "openActionSheet"]) {
        if (typeof cand[opener] !== "function") continue;
        patchInstead(cand, opener, (args, orig) => {
          const key = args.find((a: any) => typeof a === "string" && EMOJI_UPSELL_SHEET_KEYS.test(a));
          if (key) return undefined;
          return orig(...args);
        });
      }
    }

    // 5. Patch EmojiPickerList / EmojiPickerCategoryBar / category components
    //    directly when exported as default (memoized or plain).
    const def = exports.default;
    const defName = nameOf(def);
    if (typeof defName === "string" &&
        /^(?:EmojiPickerList|EmojiPickerCategories|EmojiPickerCategoryBar|EmojiPickerCategoryList|EmojiPickerNavigation|ReactionEmojiPickerList)$/.test(defName)) {
      const owner = typeof def?.type === "function" ? def : exports;
      const field = typeof def?.type === "function" ? "type" : "default";
      patchBefore(owner, field, ([props, ...rest]) => {
        const next = sanitizeEmojiPickerProps(props);
        return next === props ? undefined : [next, ...rest];
      });
    }

    // 6. JSX-level filtering for Nitro banners, purple paywall dividers,
    //    emoji purchase bottom sheets, and inline category-bearing components.
    if (typeof exports.jsx === "function" && typeof exports.jsxs === "function") {
      for (const key of ["jsx", "jsxs"]) {
        patchInstead(exports, key, (args, render) => {
          const [type, props] = args;
          const name = nameOf(type);
          if (typeof name === "string" &&
              (EMOJI_UPSELL_COMPONENTS.has(name) || (EMOJI_UPSELL_RE.test(name) && !/(?:Provider|Context|Wrapper)$/.test(name)))) {
            return render(HiddenEmoji, props?.key == null ? {} : { key: props.key }, ...args.slice(2));
          }
          if (props && textMatchesUpsell(props)) {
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
