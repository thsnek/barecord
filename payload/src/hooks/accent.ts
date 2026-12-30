// Blurple accent override. Replace Discord blurple tokens with brown
// #795548 / tan. One toggle, default on. Role, embed and user colors
// are not tokens and are untouched. If Discord renames tokens this
// degrades to blurple, it does not break.
import { onModule, patchAfter } from "../metro.ts";

export const BROWN = "#795548";
export const TAN = "#d8b496";
export function replaceBlurpleValue(value: unknown): unknown {
  return typeof value === "string" && /^(#?5865f2|rgb\(88,\s*101,\s*242\))$/i.test(value.trim())
    ? BROWN : value;
}

// Never serialize or recursively walk arbitrary Metro exports.
export function applyAccentTokens<T>(tokens: T): T {
  if (!tokens || typeof tokens !== "object") return tokens;
  for (const key of ["BLURPLE", "BRAND_500", "BRAND_PRIMARY", "brand500"]) {
    const descriptor = Object.getOwnPropertyDescriptor(tokens, key);
    if (!descriptor?.writable) continue;
    const value = replaceBlurpleValue(descriptor.value);
    if (value !== descriptor.value) Reflect.set(tokens, key, value);
  }
  return tokens;
}

export function installAccentHooks(enabled = true) {
  if (!enabled) return;
  const selected = new Set<unknown>();
  const wrapped = new WeakSet();
  onModule(exports => {
    for (const cand of [exports, exports.default]) {
      if (!cand) continue;
      // FormSwitch resolves semantic token objects through useToken. Keep the
      // original hook call and match by token identity, never by screen color.
      const colors = cand.colors;
      for (const key of ["SWITCH_BACKGROUND_SELECTED_DEFAULT", "SWITCH_BORDER_SELECTED_DEFAULT"]) {
        const token = colors?.[key];
        if (token && typeof token === "object") selected.add(token);
      }
      if (typeof cand.useToken === "function" && !wrapped.has(cand)) {
        patchAfter(cand, "useToken", ([token], value) =>
          selected.has(token) && typeof value === "string" ? BROWN : value);
        wrapped.add(cand);
      }
      applyAccentTokens(cand);
      for (const key of ["Colors", "RawColor", "colors"]) {
        applyAccentTokens(Object.getOwnPropertyDescriptor(cand, key)?.value);
      }
    }
  });
}
