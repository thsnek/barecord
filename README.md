<div align="center">

<img src="logo/barecord-logo-512.png" width="128" alt="Barecord logo">

# Barecord Payload

The actual client payload for Barecord. Runs inside Discord on Android and strips out the bloat.

[![Release](https://img.shields.io/github/v/release/thsnek/barecord?color=795548)](https://github.com/thsnek/barecord/releases/latest)
[![Target](https://img.shields.io/badge/Discord-359.24%20Stable-795548)]()
[![Hermes](https://img.shields.io/badge/Hermes-HBC%2098-795548)]()
[![Platform](https://img.shields.io/badge/platform-Android-795548)]()

</div>

> Looking to install Barecord? Grab **Barecord Manager** from [thsnek/barecord-manager](https://github.com/thsnek/barecord-manager/releases/latest). It downloads Discord 359.24 and embeds `barecord-payload.apk` for you. Installing `barecord-payload.apk` by itself does nothing.

## About

This is the Xposed module + Hermes JS bundle that Barecord Manager embeds into Discord 359.24 (`versionCode 359024`) via LSPatch.

It only does what Barecord needs: small Java loader, precompiled Hermes 98 bundle, pinned to one Discord version. If any hook fails or a module shape changes, it falls back to stock Discord instead of crashing on boot.

## How it works

1. **Java loader (`payload/loader/`)**
   - Embedded Xposed module (`app.barecord.payload`, API 82).
   - Remaps `Resources.getIdentifier` from `app.barecord` back to `com.discord` so repackaged splits can still resolve Discord's resources.
   - Stubs out native tracker SDKs at runtime (Google Analytics, Firebase Analytics/Measurement, Ad ID, AdServices, Play Install Referrer, Play Billing, AppsFlyer, Sentry). Leaves FCM alone so push notifications keep working.
   - Hooks `JSBundleLoaderDelegate` (`loadScriptFromAssets` / `loadScriptFromFile`) and injects `assets/barecord.bundle` into Hermes right before Discord runs `index.android.bundle`.
2. **JS hooks (`payload/src/`)**
   - Wraps Metro's `__d` / `__r` so hooks see modules lazily as Discord loads them.
   - Patches stores, hooks, network requests, and React components to cut out ads, upsells, trackers, decorations, and extra clutter.

## Layout

```text
payload/
├── loader/
│   ├── AndroidManifest.xml     # Xposed module manifest (app.barecord.payload)
│   ├── build.sh                # Builds JS, Hermes bytecode, DEX, and debug APK
│   ├── src/Loader.java         # Prelude injection, resource remap, native tracker hooks
│   ├── src/Bundle.java         # 359024 version check + extracts bundle to codeCacheDir
│   └── test/BundleTest.java    # Host-side extraction and package checks
├── src/
│   ├── entry.ts                # Sets up Metro hooks and loads each hook group
│   ├── metro.ts                # Module registry and class-safe before/after/instead patchers
│   └── hooks/
│       ├── network.ts          # Blocks tracker domains, promo/shop/quest/soundboard routes and telemetry
│       ├── privacy.ts          # Revokes usage/personalization/3P quest consents on the account
│       ├── emoji.ts            # Filters unusable emojis and stickers using Discord's own checks
│       ├── cleanup.ts          # Notifications, Add Friends, onboarding skips, empty DMs, VC cleanup
│       ├── surfaces.ts         # Inline upsells, server/profile/apps picker clutter
│       ├── settings.ts         # Filters Settings overview and search
│       ├── decorations.ts      # Strips avatar decorations, effects, nameplates, frames, clan tags
│       ├── chat.ts             # Message long-press menu cleanup
│       ├── profile.ts          # You-tab shortcuts and Orbs row
│       ├── auth.ts             # Removes Passkey login button
│       ├── accent.ts           # Brown (#795548) accent override
│       ├── status.ts           # Replaces status prompt strings
│       ├── about.ts            # Adds "About Barecord" to Settings
│       └── elements.ts         # React element tree pruning helpers
├── test/client.mjs             # 36 Node VM tests covering Free, Nitro Basic, and Nitro accounts
├── compile.cjs                 # Compiles dist/barecord.js to Hermes bytecode (HBC 98)
└── tools/prepare.py            # Optional manifest permission stripper for local tests
```

## Nitro compatibility

Barecord leaves paid Nitro and Nitro Basic features working. It reads Discord's own `getEmojiUnavailableReason` and `StickerSendability` checks instead of spoofing `premiumType`, so free accounts only see emojis and stickers they can actually send, while subscribers keep cross-server/animated emojis, stickers, profile theme colors, and Super Reactions.

## Building

### JS bundle and tests

Needs **Node 22+**.

```sh
cd payload
npm ci
npm test          # tsc, esbuild, Hermes 98 compile, and 36 tests
```

Use `npm run build` if you only want `dist/barecord.js` and `dist/barecord.bundle`. `compile.cjs` checks that the compiled header matches HBC 98.

### Android module APK

Needs Linux, **JDK 17 or 21**, and **Android SDK** (`platforms/android-35` and `build-tools/35.0.0`).

```sh
cd payload
export ANDROID_HOME=/path/to/android-sdk
npm ci
./loader/build.sh
```

This runs the JS tests, compiles the loader to DEX with `d8`, packs `assets/barecord.bundle` into `dist/barecord-payload-debug.apk`, and runs `BundleTest`.

To test on a phone, embed the APK into Discord 359.24 via LSPatch or Barecord Manager and check `adb logcat | grep Barecord` for `Barecord: submitted prelude` and `Barecord: prelude executed`.

## Limits

- Removed features still sit in Discord's bytecode. Barecord stops them from rendering or fetching at runtime.
- Static `<service>` and `<receiver>` entries for Google Analytics/AdServices stay in Discord's manifest unless the manager strips them; runtime calls are intercepted in `Loader.java` and `network.ts`.
- FCM stays intact so push notifications work.
- Messages and account data still go through Discord's servers.

## Links

- Manager: [thsnek/barecord-manager](https://github.com/thsnek/barecord-manager)
- Discord: [discord.gg/pvSUMgxGqY](https://discord.gg/pvSUMgxGqY)

## Credits

Made by thsnek.

Loader approach based on [Revenge Xposed](https://github.com/revenge-mod/revenge-xposed) (reimplemented from scratch here). Credits to Palm, oSumAtrIX, Nexpid, Pylix, Fiery, Maisy, Wing, Kasi, rushii, and Xinto for Revenge, Bunny, and Vendetta.

Not affiliated with Discord.
