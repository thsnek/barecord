# Barecord payload

Experimental JS payload for Discord 359.24 Stable. See PLAN.md for the
loader design and upstream Revenge/Bunny credits. No plugin or theme engine.

## Build and test

Use Node 22.18+ and npm. Run `npm ci` and `npm test` here to type-check,
build and exercise dist/barecord.js in isolated Node contexts. Run
`npm run build` for just the JS and dist/barecord.bundle. The compiler
is pinned. HERMESC can point to an equivalent local executable. The build
checks the Hermes magic and bytecode version (98) against the header seen
in the supplied Discord-359.24-arm64-merged.apk.

## Verification limits

The tests simulate Metro factories, loaded records, API and analytics calls,
settings lists, user stores and brand tokens. The APK contains the strings
getSettingScreens, getSettingListSearchResultItems, trackImpression and
BRAND_500. Export locations, writable properties, row IDs, return shapes
and startup timing remain unconfirmed. Unknown shapes may leave stock
behavior in place. The accent defaults on. A toggle and full FAQ
are still pending.

The network filters cover selected routes and named feature events only.
They cannot guarantee tracker removal. Native SDKs, alternate transports,
cached assets and references captured before installation can bypass them.
Removing fields from returned user records can affect shared store objects.

## Android module

Run `npm ci`, set ANDROID_HOME to an SDK with platform android-35 and
build-tools 35.0.0, then run `./loader/build.sh` from this directory.
Use Linux, JDK 17 or 21, curl, sha256sum and zip. ECJ_JAR optionally
selects Eclipse's Java compiler in place of javac. The script checks
the compile-only Xposed API 82 download, builds and tests the JS,
compiles DEX, signs with a local debug key, verifies the APK and runs
host-side extraction tests. Keep dist/android/debug.keystore local.

`dist/barecord-payload-debug.apk` is an embedded Xposed module for the
manager's LSPatch step. Installing it alone provides no launcher or
Discord client. It contains no Discord APK, updater or plugin host.
Do not publish this debug build as a release.

The loader is an independent Java implementation of the prelude approach
used by [Revenge Xposed](https://github.com/revenge-mod/revenge-xposed).
Upstream HEAD 38a1e69 uses GPLv3. No upstream source is bundled here.
The concrete delegate h8.d, interface, method signatures and version
359024 were checked against the supplied merged ARM64 APK. A different
split or Phoenix build may use another class. Only com.discord is
confirmed. app.barecord and com.barecord are provisional renamed hosts.
Confirm the manager's actual package ID before device testing.

### Device verification still required

Embed the module in a local test install via LSPatch. Cold-start the app
and check logcat for Barecord messages. The native submission message
only confirms a method return. Look for "prelude executed" from JS if
nativeLoggingHook is available. Verify Metro module matches separately,
then check login, chat and feature behavior as described in PLAN.md.
The hook leaves the stock load in place on synchronous errors. It cannot
recover from a native crash or guarantee asynchronous script ordering.
The module path, AndroidAppHelper availability, exact main bundle path,
and actual injection remain unverified under LSPatch.

### Second device build (0.1.1)

The first patched app reached Advanced on a phone. A selected radio was
brown and the Developer Mode switch was blue. Nitro remained visible.
For this build the overview filter targets createList and toSettingListItems
before section flattening. Search uses the setting field. FormSwitch uses
separate selected background and border tokens. The You tab filter relies
on English labels and the memoized YouScreenNavIcon name. These are UI
changes only. Test the main settings list, settings search, the You tab and
Advanced again. Keep Settings and privacy controls accessible.

### Third device build (0.1.2)

The 0.1.1 screenshots showed the Settings shortcut alone and the payment
section gone. Activity, Wishlist, Checkpoint, Orbs and badges remained.
This build targets those elements and the main profile pager. It adds
a dark About Barecord row and modal to Settings using React Native.
It also filters chat and profile actions, guild creation prompts, app
discovery, quest enrollment, selected API paths and decoration URL builders.
These changes have host-side fixture tests only. Some buttons use English
labels. The About row requires React and React Native exports to resolve.

For a phone test, embed the new debug module with LSPatch in a fresh
copy of the pinned original. Check Settings → About Barecord, Android
Back, the You screen and horizontal swiping. Check profile editing, status,
the message composer, long press, server settings and the apps picker.
Verify Recents, In This Server, search and bot commands. The post-create
hook calls the existing completion handler. Discord chooses the default
channel. A channel named #general is not guaranteed. Student Hub, server
recommendations, limited-time offers and upsells can have other entry points.

### Optional local manifest preparation

Embedding the module alone cannot remove permissions from Android's
manifest. For the supplied merged 359024 ARM64 APK only, use Python 3 and
Android Build Tools 35 on Linux before LSPatch. From this directory run

```sh
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
python3 tools/prepare.py original.apk unsigned.apk
apksigner sign --ks dist/android/debug.keystore --ks-pass pass:android --out local-input.apk unsigned.apk
apksigner verify local-input.apk
aapt dump permissions local-input.apk
```

This uses the local debug key created by loader/build.sh. Keep the
original and your signing keys. Use local-input.apk only for a separate
LSPatch test. Re-signing changes the app identity and can prevent updates
or login. Never distribute the modified Discord APK. Check permissions
again after patching. The script removes five permission declarations
(AD_ID, attribution and Play, Samsung and Huawei referrers). It leaves
SDKs and push messaging alone. LSPatch on this input is untested.

### 0.1.3 device checks

On Discord 359.24, switch from a server to DMs and back several times.
Check the server boost goal, Feed, profile overflow menus, attachment tray
and Edit Profile collectibles warning. Search Settings for Nitro and check
that Account still appears in search. About Barecord uses the Support row
near Acknowledgements. Check Android Back closes its details.
Tests use simulated Metro exports. These changes still need device verification.

### 0.1.4 privacy and device checks

This build automatically requests account-wide opt-outs for usage statistics,
personalization, both sponsored content settings and Discoverable web display.
When the consent store is ready, Barecord checks the available settings and
requests each change at most once per session. A later launch can opt out
again if you re-enable a setting. Discord may reject or restrict changes.
The switches still display Discord's values. Check them again after restarting
and on another client. No live account changes were tested during the build.

Check About Barecord opens a readable Discord dialog and closes normally.
The Android alert serves as a fallback. Check the three removed Settings rows
and search results. The Servers drawer should keep Create and Join by link.
Test server naming, skipping the optional question and invite step, and
opening a manual invite afterward. These paths still need device verification.
