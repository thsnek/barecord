import { onModule, patchAfter } from "../metro.ts";

const prompts = [
  "ads aren't allowed in here", "no orbs. no quests. just chat",
  "ur decorations can't hurt me here", "tracking? never met her",
  "nitro? in this economy?", "bare minimum, on purpose",
  "this status cost 0 orbs", "imagine paying for a nameplate",
  "set a status. it's free here", "nothing to sell u today",
];

export function installStatusHooks() {
  onModule(exports => {
    if (exports.default?.name !== "getRandomCustomStatusPrompt") return;
    patchAfter(exports, "default", (_, prompt) => {
      if (typeof prompt?.label !== "function") return prompt;
      const text = prompts[Math.floor(Math.random() * prompts.length)];
      return { ...prompt, label: () => text };
    });
  });
}
