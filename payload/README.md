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

There is no Android loader here yet. The bundle is not an installable APK.
Before release, verify startup and module matches on the pinned client,
then check login, message delivery, settings search, role colors and
network activity for each hook group on device as described in PLAN.md.
