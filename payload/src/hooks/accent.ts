// Blurple accent override. Replace Discord blurple tokens with brown
// #795548 / tan. One toggle, default on. Role, embed and user colors
// are not tokens and are untouched. If Discord renames tokens this
// degrades to blurple, it does not break.
import { onModule } from "../metro.ts";

export const BROWN = "#795548";
export const TAN = "#d8b496";
const BLURPLE_VALUES = new Set(["#5865f2", "5865f2", "#5865F2", "rgb(88, 101, 242)"]);

export function replaceBlurpleValue(value: unknown): unknown {
  if (typeof value === "string" && BLURPLE_VALUES.has(value.trim())) return BROWN;
  return value;
}

// Walk a token object: keys mentioning blurple/brand/primary get brown,
// any string value that is exactly blurple becomes brown.
export function applyAccentTokens<T>(tokens: T, depth = 0): T {
  if (!tokens || typeof tokens !== "object" || depth > 5) return tokens;
  const rec: any = tokens as any;
  for (const key of Object.keys(rec)) {
    const v = rec[key];
    if (typeof v === "string") {
      if (BLURPLE_VALUES.has(v.trim()) || /blurple/i.test(key)) rec[key] = BROWN;
    } else if (v && typeof v === "object") {
      applyAccentTokens(v, depth + 1);
    }
  }
  return tokens;
}

export function installAccentHooks(enabled = true): { applied: number } {
  const state = { applied: 0 };
  if (!enabled) return state;
  onModule((exports: any) => {
    for (const cand of [exports, exports?.default]) {
      if (!cand || typeof cand !== "object" || cand.__barecordAccentDone) continue;
      // Token modules carry BLURPLE or Colors/Theme keys per bundle
      // strings. Only touch objects that actually contain blurple.
      try {
        const json = JSON.stringify(cand);
        if (json && /5865f2/i.test(json) && json.length < 200000) {
          applyAccentTokens(cand);
          cand.__barecordAccentDone = true;
          state.applied++;
        }
      } catch { /* circular or getter-heavy module, skip */ }
    }
  });
  return state;
}
