import { onModule, patchAfter } from "../metro.ts";

const removed = new Set([
  "SHOP", "QUESTS", "MANAGE_SUBSCRIPTIONS", "SERVER_BOOST", "FAMILY_CENTER",
  "FAMILY_CENTRE", "CLIPS", "PHOENIX", "APP_ICON", "WHATS_NEW", "SEND_FEEDBACK",
]);

function identifier(item: any): string {
  const key = typeof item === "string" ? item : item?.key ?? item?.id;
  return typeof key === "string" ? key.toUpperCase() : "";
}

export function filterSettings(sections: any) {
  if (!Array.isArray(sections)) return sections;
  const result = [];
  for (const section of sections) {
    const key = identifier(section);
    if (key === "PAYMENT_SETTINGS" || removed.has(key)) continue;
    const field = Array.isArray(section?.settings) ? "settings" : "rows";
    const rows = section?.[field];
    if (!Array.isArray(rows)) {
      result.push(section);
      continue;
    }
    const kept = rows.filter((row: unknown) => !removed.has(identifier(row)));
    if (kept.length === rows.length) result.push(section);
    else if (kept.length) result.push({ ...section, [field]: kept });
  }
  return result;
}

export function installSettingsHooks() {
  const seen = new WeakSet();
  onModule(exports => {
    for (const candidate of [exports, exports.default]) {
      if (!candidate || seen.has(candidate)) continue;
      for (const key of ["getSettingScreens", "getSettingListSearchResultItems"]) {
        if (typeof candidate[key] !== "function") continue;
        patchAfter(candidate, key, (_, sections) => filterSettings(sections));
        seen.add(candidate);
      }
    }
  });
}
