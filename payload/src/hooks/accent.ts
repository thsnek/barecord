// Blurple accent override. Replace Discord blurple tokens with brown
// #795548 / tan. One toggle, default on. Role, embed and user colors
// are not tokens and are untouched. If Discord renames tokens this
// degrades to blurple, it does not break.
import { onModule } from "../metro.ts";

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
  onModule(exports => {
    for (const cand of [exports, exports.default]) {
      if (!cand) continue;
      applyAccentTokens(cand);
      for (const key of ["Colors", "RawColor", "colors"]) {
        applyAccentTokens(Object.getOwnPropertyDescriptor(cand, key)?.value);
      }
    }
  });
}
