<div align="center">

<img src="logo/barecord-logo-512.png" width="128" alt="Barecord logo">

# Barecord Payload

The client payload for Barecord — the part that actually runs inside Discord on Android and strips out the bloat.

[![Release](https://img.shields.io/github/v/release/thsnek/barecord?color=795548)](https://github.com/thsnek/barecord/releases/latest)
[![Target](https://img.shields.io/badge/Discord-359.24%20Stable-795548)]()
[![Hermes](https://img.shields.io/badge/Hermes-HBC%2098-795548)]()
[![Platform](https://img.shields.io/badge/platform-Android-795548)]()

</div>

> **Just want to install Barecord?** You're in the wrong repo. Grab **Barecord Manager** from [thsnek/barecord-manager](https://github.com/thsnek/barecord-manager/releases/latest) instead — it downloads Discord 359.24 and embeds `barecord-payload.apk` automatically. Don't install `barecord-payload.apk` by itself, it's not a standalone app.

## What this repo is

This is the payload that Barecord Manager embeds into Discord via LSPatch. No plugin system, no theme engine, no remote bundle updater. Just a small Xposed prelude loader + a precompiled Hermes 98 JS bundle pinned to **Discord 359.24 Stable** (`versionCode 359024`).

Everything runs fail-open: if a hook misses or throws, Discord falls back to stock behavior instead of boot-looping.

## How it works

1. **Native loader (`payload/loader/`)**:
   - Minimal Xposed module (`app.barecord.payload`, API 82) embedded into the patched Discord APK by LSPatch.
   - Hooks `Resources.getIdentifier` when Discord is repackaged under `app.barecord` so resource lookups still resolve against `com.discord`.
   - Neutralizes third-party/Google tracker SDKs at runtime (Google Analytics, Firebase Analytics/Measurement, Advertising ID, AdServices, Play Install Referrer, Play Billing, AppsFlyer, Sentry) while leaving FCM push notifications untouched.
   - Hooks Discord's `JSBundleLoaderDelegate` (`loadScriptFromAssets` / `loadScriptFromFile`) and submits `assets/barecord.bundle` into Hermes right before Discord loads its own `index.android.bundle`.
2. **Metro runtime & hooks (`payload/src/`)**:
   - Wraps Metro's `__d` / `__r` module registration so hooks observe Discord modules lazily as they load, without eagerly requiring half the app on startup.
   - Patches targeted stores, hooks, network calls, and React components to remove ads, upsells, trackers, decorations, and clutter while keeping core chat, voice, and paid Nitro/Nitro Basic entitlements intact.

## Repo layout

```text
payload/
├── loader/
│   ├── AndroidManifest.xml     # Xposed module manifest (app.barecord.payload)
│   ├── build.sh                # End-to-end JS + Hermes + DEX + APK build script
│   ├── src/Loader.java         # Bundle prelude hook, resource remap, native tracker hooks
│   ├── src/Bundle.java         # Version guard (359024) + bundle extraction to codeCacheDir
│   └── test/BundleTest.java    # Host-side loader package & extraction tests
├── src/
│   ├── entry.ts                # Bootstraps Metro hooks and registers hook groups
│   ├── metro.ts                # Module registry + ES6-class-safe before/after/instead patchers
│   └── hooks/
│       ├── network.ts          # Blocks tracker hosts, promo/shop/quest/soundboard endpoints & analytics
│       ├── privacy.ts          # Auto-revokes usage/personalization/3P quest consents
│       ├── emoji.ts            # Nitro-safe emoji & sticker picker/search/autocomplete filtering
│       ├── cleanup.ts          # Notifications, Add Friends, NUF onboarding, Empty DMs, VC cleanup
│       ├── surfaces.ts         # Inline Nitro upsells, server/profile/apps picker clutter
│       ├── settings.ts         # Filters Settings overview and both Settings search paths
│       ├── decorations.ts      # Strips avatar decorations, effects, nameplates, frames, clan tags
│       ├── chat.ts             # Message long-press menu cleanup
│       ├── profile.ts          # You-tab nav shortcuts and Orbs row
│       ├── auth.ts             # Removes Passkey login button
│       ├── accent.ts           # Brown (#795548) accent token override
│       ├── status.ts           # Custom status prompt replacements
│       ├── about.ts            # Injects "About Barecord" into Settings
│       └── elements.ts         # Shallow React element tree pruning helpers
├── test/client.mjs             # 36 isolated Node VM tests (Free, Nitro Basic, Full Nitro, regressions)
├── compile.cjs                 # Compiles dist/barecord.js -> Hermes bytecode (HBC 98)
└── tools/prepare.py            # Optional manifest permission stripper for local testing
```

## Nitro compatibility

Barecord strips Nitro advertising, upsell banners, and unavailable locked items — not paid features.

- Never spoofs or mutates `UserStore.getCurrentUser().premiumType` or entitlement checks.
- Reuses Discord's own `getEmojiUnavailableReason` and `StickerSendability` checks so free accounts only see emojis/stickers they can actually send, while Nitro and Nitro Basic subscribers keep all entitled custom/animated/cross-server emojis, stickers, profile theme colors, and Super Reactions.

## Building & testing

### JS bundle + unit tests

Requires **Node 22+**.

```sh
cd payload
npm ci
npm test          # tsc + esbuild + Hermes 98 compile + 36 unit tests
```

Run `npm run build` to build `dist/barecord.js` and `dist/barecord.bundle` without running tests. `compile.cjs` verifies the Hermes magic bytes and bytecode version (`98`) match Discord 359.24.

### Android payload APK

Requires Linux, **JDK 17 or 21**, and **Android SDK** (`platforms/android-35` + `build-tools/35.0.0`).

```sh
cd payload
export ANDROID_HOME=/path/to/android-sdk
npm ci
./loader/build.sh
```

`build.sh` runs the full JS test suite, compiles the Java loader into DEX (`d8`), packages `assets/barecord.bundle` into `dist/barecord-payload-debug.apk`, and runs `BundleTest` on the host.

> To test locally on a phone, embed the built APK into Discord 359.24 via LSPatch or Barecord Manager and watch `adb logcat | grep Barecord` for `Barecord: submitted prelude` and `Barecord: prelude executed`.

## Honest limits

- This is a runtime patch, not a rebuilt client. Removed Discord features still exist in Discord's bytecode — they're just stopped from rendering or fetching.
- Static manifest declarations (`<service>` / `<receiver>` entries for Google Analytics/AdServices) stay in Discord's APK unless stripped by the manager; runtime SDK calls are blocked by `Loader.java` and `network.ts`.
- FCM (`FirebaseMessaging`) is intentionally kept so push notifications still work.
- Messages and account data still go to Discord's servers. Don't treat this as an anonymous client.

## Community & links

- **Manager / Installer**: [thsnek/barecord-manager](https://github.com/thsnek/barecord-manager)
- **Discord server**: [discord.gg/pvSUMgxGqY](https://discord.gg/pvSUMgxGqY)

## Credits

Made by **thsnek**.

Loader design inspired by [Revenge Xposed](https://github.com/revenge-mod/revenge-xposed) (written independently here; no upstream source bundled). Credits to Palm, oSumAtrIX, Nexpid, Pylix, Fiery, Maisy, Wing, Kasi, rushii, and Xinto for Revenge, Bunny, and Vendetta.

Not affiliated with Discord.
