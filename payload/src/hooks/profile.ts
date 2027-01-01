import { onModule, patchAfter, patchInstead } from "../metro.ts";

export function installProfileHooks() {
  const seen = new WeakSet();
  onModule(exports => {
    // The pinned YouScreenNavIcon is a memoized default export. Run its
    // render first to preserve hook ordering when a label changes.
    const icon = exports.default;
    if (icon?.type?.name === "YouScreenNavIcon" && !seen.has(icon)) {
      patchInstead(icon, "type", (args, render) => {
        const props = args[0];
        const label = props?.label ?? props?.accessibilityLabel;
        const hide = props?.testID !== "you_tab_settings_button" &&
          typeof label === "string" && /^(quests|shop|nitro|get nitro|try nitro|boost|gifts?|orbs)$/i.test(label.trim());
        const result = render(...args);
        return hide ? null : result;
      });
      seen.add(icon);
    }
    if (seen.has(exports) || typeof exports.useOpenOrbWalletFromYouScreen !== "function"
        || typeof exports.useIsOrbWalletEntryRowShown !== "function") return;
    patchAfter(exports, "useIsOrbWalletEntryRowShown", () => false);
    seen.add(exports);
  });
}
