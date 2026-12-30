# Barecord payload plan (phase 2)
> Historical design notes. See README.md for current loader status. The loader is independently written. Current Revenge Xposed uses GPLv3, so the BSD assumption below does not apply to that repository.

Written 2026-12-30. Manager phase 1 is done and device tested. This is the
Discord payload: the thing the manager downloads and injects. No plugin
system. No theme engine. One toggle (brown accent) plus About/FAQ.

## How injection actually works (verified in manager code)

1. Manager downloads Discord 359.24 splits (base, libs, lang, resources),
   pinned. It does not redistribute Discord.
2. PatchManifestsStep rewrites package name and app label to Barecord and
   renames tracker permissions (AD_ID, ad services, install referrer) to a
   dead name. This already works.
3. DownloadModStep downloads the payload APK from BuildConfig.PAYLOAD_URL.
   Today that is a placeholder
   (github.com/thsnek/barecord/releases/latest/download/barecord-payload.apk)
   and install fails honestly at "Downloading Barecord".
4. AddModStep runs LSPatch (org.lsposed.patch) with the payload APK as an
   embedded Xposed module (-m), level 0, signed with the manager keystore.
   So the payload is an Xposed module APK, not a bare JS file.
5. At runtime the embedded module loads inside Discord's process. The loader
   hooks React Native bundle loading (JSBundleLoaderDelegate
   loadScriptFromAssets / loadScriptFromFile) and runs our JS bundle in
   Discord's Hermes runtime immediately before Discord's own
   assets/index.android.bundle. Our JS then hooks Metro's require (__r/__d)
   so it can find and patch Discord modules as they load, and defers
   AppRegistry until our hooks are in. This is exactly how Revenge/Bunny
   work (revenge-xposed loader plus revenge-bundle JS, BSD-3-Clause).

Consequence: pre-login screens, app icon, app label and native trackers
cannot be fixed from JS alone. Those stay manager-side (asset swap in the
APK zip at patch time, manifest patching, icon step). Everything after
login is JS payload territory.

## Architecture decision

Fork revenge-xposed as the loader, gut it, embed our own JS bundle.

- Keep: Xposed entry (IXposedHookLoadPackage), the script loader hook, the
  fallback bundle asset mechanism (assets/barecord.bundle inside the module
  APK), crash guard so a payload failure still boots stock Discord.
- Delete: plugin system (native and JS), plugin installer, bundle updater
  over network, devtools bridge, experiments UI, themes/fonts machinery.
  The bundle is prebuilt, pinned to Discord 359.24, and never updates
  itself over the network. Updating Barecord means re-running the manager.
- JS bundle: written fresh and small. We reuse the metro-finder idea
  (find modules by exported props, patch with before/after/instead wrappers)
  but not Revenge's plugin/theme/addon layers. If any Revenge/Bunny code is
  copied, keep BSD-3-Clause attribution in the repo.
- Why not write the loader from scratch: the bundle-loading hook has to
  survive Discord's obfuscated builds (the delegate class name changes
  between versions; Revenge already solves finding it). Rewriting that is
  the riskiest part of the whole mod for zero user benefit. Gutting a
  proven loader is less code than a new loader plus its bug tail.
- Why not fork revenge-bundle: it is the plugin/theme system Snek rejected.
  We take the loader, not the bundle.

Payload APK identity: app.barecord.payload (proposed), Xposed module scope
com.discord plus the renamed Barecord package. Signed with the Barecord
release key when phase 2 finishes, per Snek's instruction that final
signing and sending keys happen after the payload.

## File layout

payload/
  PLAN.md            this file
  README.md          what this is, honest status
  package.json       JS bundle build (esbuild + hermes-compiler)
  src/entry.ts       __r/__d hook, defers AppRegistry, runs hooks, fail-open
  src/metro.ts       module finder (by props / by name), patch helpers
  src/hooks/
    network.ts       block quest/orb/shop/collectible fetches
    decorations.ts   never render or fetch decorations, nameplates, effects
    settings.ts      remove settings rows/sections, add Barecord section
    chat.ts          gift button, clan tags, bookmark/reminder menu items
    profile.ts       wishlist/activity tabs, checkpoint card, orbs row
    accent.ts        blurple token override to brown, one toggle
    auth.ts          welcome/login copy, passkey button removal
    status.ts        status prompt strings
  loader/            forked revenge-xposed, gutted (to be cloned by Snek
                     or with his go; not cloned yet)

## Hook list mapped to kill list, with feasibility

Feasibility key: JS = payload JS hook, MGR = manager patch-time,
NATIVE = loader Kotlin. All JS items assume metro finder works on 359.24,
which is the first thing to prove on device.

Network layer (kill underneath, not just hide):
- Quests fetch/enroll/progress endpoints: block in the API client wrapper.
  JS, high. Strings present in bundle (/quests, quest enrollment names).
- Orbs balance/shop/reward fetches: block. JS, high.
- Collectibles/shop categories fetch (useMaybeFetchCollectiblesCategories
  is literally in the bundle strings): block, return empty. JS, high.
- Checkpoint, wishlist, activity fetches: block. JS, high.
- Analytics/science events for killed features: drop at the analytics
  dispatcher. JS, medium (must not break login/session events).
- Tracker SDKs (AppsFlyer, Sentry, GA/Tag Manager, Firebase measurement):
  permissions already renamed by manager. Full SDK kill is NATIVE/MGR
  (manifest component removal) and risks breaking push if Firebase
  Messaging is touched. FCM stays. Medium, do after v1 boots.

UI removal (render nothing, fetch nothing):
- Settings Payment section, Family Centre, Clips, Phoenix, App Icon,
  What's New, Send Feedback rows: filter settings section list. JS, high.
- Profile: wishlist tab, activity tab, checkpoint card, orbs row, badges
  row, bottom Quests/Shop/Nitro: JS, high.
- Edit Profile decoration pickers (theme, avatar decoration, effect,
  frame, nameplate, server tag): JS, high.
- Gift button in message bar, clan/server tags next to names, nameplate
  art in user bar, quest progress bar, friends activity carousel: JS, high.
- Bookmark Message, Create Reminder, profile notes: JS, high.
- Apps picker promoted section and discovery categories: JS, medium
  (keep search/recents/server apps working).
- Create/join server templates, join-communities, Student Hub; new-server
  onboarding nags: JS, medium.
- Server sheet boosts/tag/discoverable/banner: JS, high.
- Passkey login button: JS, high (Passkey/WebAuthn strings present).
- Decorations on other users (avatar decorations, profile effects,
  nameplates, display name styles): strip fields at the user/profile store
  layer so they never render or download. JS, medium-high. This is the
  permanent, no-toggle deletion Snek confirmed.

Branding:
- Blurple accent to brown #795548/tan: override design tokens (BLURPLE /
  5865f2 present in bundle) behind the one toggle. JS, medium. Role, embed
  and user colors untouched. If tokens rename, it degrades to blurple.
- Welcome/login backgrounds: MGR asset swap. Files confirmed in APK:
  res/drawable-xxhdpi-v4/modules_auth_native_images_welcomebg.webp,
  welcome_bg.webp, loginbgtall/loginbgsquare, registerbackgrounddark.
  Swap with barecord-welcome-bg-final.webp at patch time. High, but it is
  a manager change, not payload.
- Welcome/login copy ("WELCOME TO BARECORD", approved subtexts): i18n
  string override in JS if the auth screens render through RN strings;
  exact string keys not yet found (compressed i18n). Medium, needs device
  probing. App label already handled by manager manifest patch.
- Status prompt strings: replace prompt table. JS, high.
- Barecord settings section (1 toggle + About/FAQ) and Developer Options
  easter egg row: inject into settings list using Discord components.
  JS, medium.
- Every Move You Make easter egg also replaces manager dev screen per
  Snek; that part is manager-side and separate from this payload.

Honest limits (same as FAQ): killed feature code stays in Discord's Hermes
bundle, stopped from running/fetching, not deleted bytecode. Server-side
data still exists. Discord can force-upgrade old clients eventually; that
is the necessary-update moment for the pin.

## Build steps

1. Clone revenge-xposed into payload/loader (needs Snek go or his fork).
   Gut plugin/updater/devtools code. Rename to app.barecord.payload.
2. JS: npm install, esbuild bundle src/entry.ts, hermes-compiler to
   bytecode, output barecord.bundle into loader assets.
3. Gradle assembleRelease for the module APK, sign with Barecord key.
4. Publish barecord-payload.apk as a GitHub release asset on
   thsnek/barecord so the existing PAYLOAD_URL placeholder becomes real.
   No manager code change needed if the URL stays as-is. Add SHA-256
   verification in the manager later if Snek wants it (manager change,
   separate decision).
5. Version the payload with the Discord pin: payload v0.1.0 targets
   Discord 359.24 only. Loader refuses other Discord versions with a clear
   message instead of half-breaking.

## Testing route on Moto G77

1. Build payload APK, host it locally, point a test manager build's
   PAYLOAD_URL at it (or sideload payload to module location path).
2. Run manager install flow end to end: download pinned Discord, patch,
   LSPatch embed, install Barecord alongside stock Discord.
3. First boot test is only: does Discord reach login, does our entry log
   run, do metro finders resolve. Hooks land one group at a time
   (network first, then settings, then chat/profile), each verified on
   device before the next. No claiming a kill works without seeing it.
4. Logcat from the G77 for loader/payload errors; fail-open means worst
   case is stock Discord, never a boot loop.

## Top risks

1. Loader hook on 359.24 obfuscated build: if Revenge's delegate-finding
   does not match this build, nothing runs. Prove this first, before
   writing hooks.
2. Metro module shapes differ from canary screenshots (kill list came from
   361.5 canary, pin is 359.24 stable). Some rows may not exist or may be
   named differently. Verify per item on device.
3. Auth screens may render before JS hooks apply, so welcome/login copy
   may need manager-side string/resource patching instead.
4. LSPatch embedded-module installs can trip Play Integrity or login
   checks. Test login early; do not strip Play Integrity blindly.
5. Copyright: full song lyrics in the easter egg and Clyde logo are Snek's
   calls, already flagged. Keep lyric use to the short opening lines.
