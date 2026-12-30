import { initMetro } from "./metro.ts";
import { installAccentHooks } from "./hooks/accent.ts";
import { installDecorationHooks } from "./hooks/decorations.ts";
import { installSettingsHooks } from "./hooks/settings.ts";
import { installNetworkHooks } from "./hooks/network.ts";

try {
  if (initMetro()) {
    installNetworkHooks();
    installSettingsHooks();
    installAccentHooks();
    installDecorationHooks();
  }
} catch { /* continue stock startup */ }
