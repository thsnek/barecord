import { installPrivacy } from "./hooks/privacy.ts";
import { installAbout } from "./hooks/about.ts";
import { installSurfaces } from "./hooks/surfaces.ts";
import { installStatusHooks } from "./hooks/status.ts";
import { installProfileHooks } from "./hooks/profile.ts";
import { initMetro } from "./metro.ts";
import { installAccentHooks } from "./hooks/accent.ts";
import { installDecorationHooks } from "./hooks/decorations.ts";
import { installSettingsHooks } from "./hooks/settings.ts";
import { installNetworkHooks } from "./hooks/network.ts";

try {
  if (initMetro()) {
    installNetworkHooks();
    installPrivacy();
    installSettingsHooks();
    installAbout();
    installSurfaces();
    installStatusHooks();
    installProfileHooks();
    installAccentHooks();
    installDecorationHooks();
  }
} catch { /* continue stock startup */ }

// A successful native submission alone does not establish JS execution.
try {
  (globalThis as any).nativeLoggingHook?.("Barecord: prelude executed", 1);
} catch { /* Logging may be unavailable before React Native startup. */ }
