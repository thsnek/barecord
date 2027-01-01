import { onModule, patchAfter, patchBefore } from "../metro.ts";

// MobileUserSettings IDs used by the 359.24 overview. Never match localized
// labels or substrings (e.g. data usage controls for sponsored content).
const removed = new Set([
  "ACKNOWLEDGEMENTS", "TYPING_INDICATOR", "WEB_BROWSER",
  "SPONSORED_CONTENT", "SPONSORED", "ADS", "SPONSORED_CONTENT_SETTINGS",
  "PREMIUM", "NITRO", "COLLECTIBLES_SHOP", "COLLECTIBLES", "QUEST_HOME",
  "PREMIUM_MANAGE_SUBSCRIPTIONS", "PREMIUM_MANAGE_PLAN", "PREMIUM_PLAN_SELECT",
  "PREMIUM_SUBSCRIPTION", "PREMIUM_GROUP", "PREMIUM_GROUPS", "PREMIUM_REFERRAL",
  "NITRO_HOME", "NITRO_GIFTING", "NITRO_PERKS", "NITRO_OFFERS", "NITRO_TRIAL",
  "GIFT_INVENTORY", "BILLING", "SUBSCRIPTIONS", "PERKS",
  "PREMIUM_GUILD_BOOSTING", "PREMIUM_GIFTING", "GUILD_ROLE_SUBSCRIPTIONS",
  "GUILD_ROLE_SUBSCRIPTION", "PREMIUM_RESTORE_SUBSCRIPTION", "PAYMENT_SETTINGS",
  "SHOP", "SHOP_HOME", "QUESTS", "ORBS", "VIRTUAL_CURRENCY",
  "MANAGE_SUBSCRIPTIONS", "SERVER_BOOST", "SERVER_BOOSTS", "GUILD_BOOSTING",
  "SUPER_REACTIONS", "CUSTOM_APP_ICON", "APP_THEME", "APPEARANCE_PREMIUM",
  "PROMOTIONS", "REFERRAL_PROGRAM", "REFER_A_FRIEND",
  "FAMILY_CENTER", "FAMILY_CENTRE", "CLIPS", "PHOENIX", "APP_ICON", "APP_ICONS",
  "CHANGE_LOG", "WHATS_NEW", "SEND_FEEDBACK", "FEEDBACK", "DISCORD_FEED", "UPLOAD_DEBUG_LOGS",
]);

function hidden(item: any): boolean {
  const id = typeof item === "string" ? item : item?.setting ?? item?.key ?? item?.id;
  return typeof id === "string" && removed.has(id.toUpperCase());
}

export function filterSettings(sections: any) {
  if (!Array.isArray(sections)) return sections;
  const result = [];
  let changed = false;
  for (const section of sections) {
    if (hidden(section) || section?.setting === "SUPPORT") {
      changed = true;
      continue;
    }
    const field = Array.isArray(section?.settings) ? "settings" : "rows";
    const rows = section?.[field];
    if (!Array.isArray(rows)) {
      result.push(section);
      continue;
    }
    const kept = rows.filter((row: unknown) => !hidden(row));
    // Retain the registered Support identifier for the native About row.
    // Search results are flat and must not navigate to the old support target.
    if (kept.includes("SUPPORT")) {
      changed = true;
      result.push({...section, label: "About", [field]: kept});
    } else if (kept.length === rows.length) result.push(section);
    else {
      changed = true;
      if (kept.length) result.push({ ...section, [field]: kept });
    }
  }
  return changed ? result : sections;
}

function filterList(list: any) {
  if (!Array.isArray(list?.sections)) return list;
  const sections = filterSettings(list.sections);
  return sections === list.sections ? list : { ...list, sections };
}

export function installSettingsHooks() {
  const seen = new WeakSet();
  onModule(exports => {
    for (const candidate of [exports, exports.default]) {
      if (!candidate || seen.has(candidate)) continue;
      if (typeof candidate.createList === "function" && typeof candidate.createRoute === "function"
          && typeof candidate.createToggle === "function") {
        patchAfter(candidate, "createList", (_, list) => filterList(list));
        seen.add(candidate);
      }
      // Filter before flattening so header/footer and row positions stay aligned.
      if (typeof candidate.toSettingListItems === "function") {
        patchBefore(candidate, "toSettingListItems", ([list, ...rest]) => [filterList(list), ...rest]);
        seen.add(candidate);
      }
      for (const key of ["getSettingListSearchResultItems", "getScoredSettingListSearchResultItems"]) {
        if (typeof candidate[key] !== "function") continue;
        patchAfter(candidate, key, (_, items) => filterSettings(items));
        seen.add(candidate);
      }
    }
  });
}
