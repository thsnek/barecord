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
behavior in place. The accent defaults on. The settings toggle, About/FAQ,
auth, chat, status and profile screen hooks are still pending.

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
