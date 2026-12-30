# Barecord

yet another discord mod, but not a plugin one. just no ads/orbs/nitro bullshit

Privacy and de-bloat mod for Discord on Android. It deletes the ad, upsell, tracking and decoration layers underneath, not just hides them. Messages still go to Discord's servers, that part is impossible to change and Barecord does not pretend otherwise.

- Pinned Discord version: 359.24 Stable, tested. Updates only when necessary, not chasing every release.
- Manager: fork of Revenge Manager (OSL-3.0), stripped down. Settings is Advanced + About, nothing else.
- Barecord settings inside Discord: 1 toggle (brown accent) + About/FAQ. Decorations permanently deleted, no toggle.
- Blurple accent replaced with brown #795548 / tan. Default Discord theme kept. Role, embed and user colors untouched.
- Passkey login button deleted permanently, it never works on mods.
- Welcome screen: dark brown arcs, WELCOME TO BARECORD, "hi. ads aren't allowed in here. log in or make an account below."
- Login screen: "welcome back / log in to barecord below."

![logo](screenshots/logo.png)

## Screenshots

Manager home, real device:

![manager home](screenshots/manager-home.png)

Manager About, real device:

![manager about](screenshots/manager-about.png)

Installer downloading pinned Discord, fun facts rotating:

![installer download](screenshots/installer-download.png)

Installer patching labels:

![installer patching](screenshots/installer-patching-labels.png)

Welcome screen mock:

![welcome](screenshots/welcome-mock.png)

Login screen mock:

![login](screenshots/login-mock.png)

Barecord settings mock (1 toggle + About):

![settings](screenshots/barecord-settings-mock.png)

Barecord About mock:

![about](screenshots/barecord-about-mock.png)

FAQ mock:

![faq](screenshots/faq-mock.png)

Manager home mock:

![manager home mock](screenshots/manager-home-mock.png)

Installer mock:

![installer mock](screenshots/installer-mock.png)

---

## Kill list

# Barecord settings kill list (from Snek's screenshots, Discord 361.5 canary)

## Profile screen
- Wishlist tab
- Checkpoint 2026 card
- Orbs balance row
- Bottom bar: Quests, Shop, Nitro (Settings stays)
- Gift/collectible badges row

## Settings: Payment Settings (whole section)
- Shop
- Quests
- Manage Subscriptions (manage it on the web, not in a chat app)
- Server Boost

## Settings: Account
- Family Centre (parental surveillance slop, not chat)
- Clips (feature creep, storage eater)

## Settings: App
- Phoenix (early access experiment slop)
- App Icon (Barecord has one icon, it is brown, done)

## Settings: Support / What's New
- What's New (changelog begging, manager handles updates)
- Send Feedback (goes to Discord, Barecord users report to Barecord)

## Keep
Account, Content & Social, Data & Privacy, Devices, Connected Apps, Scan QR Code, Voice & Video, Appearance, Accessibility, Language, Chat, Typing Indicator, Web Browser, Notifications, Advanced, Support, Acknowledgements, Log Out, Developer Settings.

## Chat screen
- Gift button in the message bar (Nitro gifting begging next to every message)
- Server/clan tag next to names (MMD tag in screenshot)

## Bot/app profile
- Clan/dev badge chips under the name
- Keep: Open App, Message, Member Since, Note. Bot profiles are already bare.

## Server sheet
- Boosts button (9 Boosts)
- Server Tag row
- Discoverable Server pill
- Server banner art at the top
- Keep: Invite, Notifications, Mark as Read, Browse Channels, per-server profile (minus decoration parts), Show All Channels, Hide Muted Channels, Allow DMs, Allow Message Requests, Report, Leave. Toggles go brown.

## Edit Profile
- Profile Theme (Primary/Accent pickers)
- Avatar Decoration picker
- Profile Effect picker
- Profile Frame picker
- Nameplate picker
- Server Tag picker
- Keep: avatar, banner, display name, pronouns, bio, status. That is a profile. The rest is a shop window.

## Profile tabs
- Activity tab (30 days of recent activity is a tracking diary on ur own profile)
- Wishlist tab (already listed)
- Main is the only tab left, so tabs disappear entirely

## Status prompts
Discord rotates prompt strings in the status bubble ("What's your hot take?", "What have you been reading?"). Replace the whole string table with Barecord ones, see STATUS-PROMPTS.md.

## Messages / friends list
- Activity cards carousel at the top (Groove, mika playing Motor Town). Friends are not a billboard.
- Quest progress bar at the bottom ("Ready when you are... No Quest progress yet")
- Nameplate art behind the bottom user bar
- Clan tag in the bottom user bar (already covered)
- Keep: search, Add Friends, new message button, DM list, online status.

## Message long-press menu
- Bookmark Message (feature creep, nobody bookmarks)
- Create Reminder (Discord is not a calendar)
- Keep: reactions, Forward, Create Thread, Copy Text, Mark Unread, Apps, Message, Copy Message Link, Copy Message ID, Report

## Apps picker
- Promoted section (Wordle, Magic Garden, Farm Merge Valley, Watch Together). Paid placement in a chat app is ads with extra steps.
- Puzzle Games and every other discovery category below it
- Keep: search, Recents, In This Server. Bot commands are chat, promoted games are a store.

## Create / join server
- Join communities recommendations (algorithmic server ads, Wuthering Waves card)
- Template cards and template list (Just to hangout, For gaming, Gaming, School Club, Study Group, Friends, Artists & Creators, Local Community)
- Join a Student Hub button
- Keep: Create a server, I have an invite link, invite link field. Two buttons, done.

## New server onboarding
- "Add some people" forced invite screen after creating a server
- Setup Progress card in the channel list
- Server Boosts row in the channel list
- "Finish setting up your server!" sheet, including the Boosts step
- Creating a server just lands u in #general. Invite link lives behind the invite button where it belongs.

## Time-wasting features (added 2026-12-30)
- Quests and orb grinding
- Checkpoint yearly recap
- Activities and promoted games in apps picker
- Join communities recommendations and server templates
- Server setup progress and finish-setup nags
- Wishlist and shop browsing
- Activity tab and friends activity cards
- Decoration and profile customization pickers
- Nitro upsell popups and gift button
- What's New screens and feedback surveys
- Family Centre, Clips, Phoenix early access
- Status prompt suggestions
- Bookmark Message and Create Reminder
- Student Hub
- Server boost levels and boost upsells
- Collectible drops and limited-time shop rotations
- App icon picker
- Profile notes (nobody uses them, same as bookmarks/reminders)


---

## Extra slop audit

# Barecord extra slop audit

Target: `Discord-359.24-arm64-merged.apk`, Discord 359.24 Stable, versionCode 359024, arm64-v8a, minSdk 24, targetSdk 36.
Method: `aapt2 dump badging`, `aapt2 dump permissions`, `aapt2 dump xmltree` on the binary manifest, plus a python `zipfile` listing of all 11,801 entries. Dex files were only string-scanned for package names, not decompiled. The APK was not modified.
Confidence tags: [confirmed] means seen directly in the manifest, listing, or dex strings. [inferred] means the purpose is guessed from names and needs a code check before patching.

Headline numbers [confirmed]: 232 MB on disk, 317.9 MB uncompressed. Native libs are 152.7 MB across 47 `.so` files. Assets are 100.4 MB across 6,234 files. Resources are 38.7 MB across 5,335 files. Dex is 20.9 MB across 4 files. This is a merged APK, so some weight is a merge artifact rather than what Play would install, see the Phoenix section.

## 1. Extra permissions beyond the known kill list

Known already and not repeated here: `AD_ID`, `ACCESS_ADSERVICES_ATTRIBUTION`, `READ_CONTACTS`, `DETECT_SCREEN_CAPTURE`, `ACCESS_WIFI_STATE`. Everything else in the manifest [confirmed, 36 uses-permissions total]:

Kill candidates, not needed for a chat client:

- `com.android.vending.BILLING` - Play in-app purchases. Only exists for Nitro, Orbs, shop, gifts, role subscriptions. Kill with the shop.
- `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` - Play install referrer, the attribution channel AppsFlyer reads. Kill.
- `com.samsung.android.mapsagent.permission.READ_APP_INFO` and `com.huawei.appmarket.service.commondata.permission.GET_COMMON_DATA` - OEM app-store referrer permissions [inferred: AppsFlyer partner referrers for Samsung and Huawei stores]. Kill.
- `android.permission.RECEIVE_BOOT_COMPLETED` - lets WorkManager and friends reschedule after reboot. Questionable for Barecord, push does not need it. Test before removing, WorkManager may complain.
- `android.permission.BROADCAST_STICKY` - legacy, basically unused on modern Android [inferred: pulled in by an old library]. Kill candidate.
- `android.permission.SYSTEM_ALERT_WINDOW` - draw over other apps, for the voice overlay bubble. Real feature, but it is exactly the kind of permission a de-bloat might drop or gate. User decision.
- `android.permission.USE_FULL_SCREEN_INTENT` - full-screen incoming call UI. Keep only if call UI stays.
- `android.permission.MANAGE_OWN_CALLS` plus two telecom `ConnectionService` services - integrates Discord calls into the system dialer and call log. Privacy angle: call metadata lands in system telecom. Kill candidate if calls stay in-app only.
- `android.permission.BLUETOOTH_CONNECT` - headset routing for voice. Keep if voice stays.
- `com.google.android.c2dm.permission.RECEIVE` - FCM push. Keep only if Firebase Messaging stays, which is already on the known list as a tracker question.

Probably legitimate, keep:

- `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `VIBRATE`, `WAKE_LOCK`.
- `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` for voice and video.
- `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_MEDIA_VISUAL_USER_SELECTED`, plus legacy `READ_EXTERNAL_STORAGE` capped at SDK 32 and `WRITE_EXTERNAL_STORAGE` capped at SDK 28. The legacy pair is dead weight on any modern phone but harmless.
- Foreground service trio: `FOREGROUND_SERVICE`, `_MICROPHONE`, `_CAMERA`, `_MEDIA_PROJECTION`, `_DATA_SYNC`. Note `_DATA_SYNC` [inferred: background upload or sync jobs], worth checking what actually runs under it.
- `com.discord.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` - Discord's own signature permission, normal.

Notable absences [confirmed]: no location permission, no `QUERY_ALL_PACKAGES`, no SMS, no phone state, no exact alarm. The app-visibility question is handled through `<queries>` instead, see section 3.

## 2. SDKs, trackers, services, receivers

Beyond the known AppsFlyer, Sentry, and Firebase set [confirmed from manifest components, root `.properties` files, and dex package strings]:

- Google Analytics is in there separately from Firebase: `com.google.android.gms.analytics.AnalyticsReceiver`, `AnalyticsService`, `AnalyticsJobService`, plus `play-services-analytics` and `play-services-analytics-impl` 18.0.1, `play-services-tagmanager-v4-impl` 18.0.1, and `firebase-measurement-connector` 19.0.0. This is a second analytics stack on top of Discord's own telemetry. Kill.
- Play Age Signals: `com.google.android.play.agesignals.AgeSharingConsentWrapperActivity`, `age-signals` 0.0.4. [inferred: age-verification compliance flow, pairs with the age assurance and family center strings in section 4.] Surprising and worth a deliberate decision, since removing it may affect account standing in regulated regions.
- Play Integrity: `integrity` 1.6.0. [inferred: device and app attestation, possibly used for anti-abuse or login checks.] Removing it can break login if the server demands a verdict, so test, do not blindly strip.
- Play In-App Review: `review` and `review-ktx` 2.0.1. The "rate this app" prompt. Pure slop, kill.
- Play Billing 9.1.0 with `ProxyBillingActivity` and `ProxyBillingActivityV2`, plus a billing test companion query. Kill with the shop.
- Play feature and asset delivery: `asset-delivery` 2.3.0, `feature-delivery` 2.1.0, `AssetPackExtractionService`, `ExtractionForegroundService`, `SessionStateBroadcastReceiver`. This is the on-demand module machinery. [inferred: in the merged APK it mostly exists to fetch the Krisp module, see the `krisp_native` fused-modules meta-data.] If Barecord ships as one APK, this whole stack is dead weight.
- Google Sign-In: `SignInHubActivity`, `RevocationBoundService`, `play-services-auth` 21.1.1, `auth-api-phone`, `auth-blockstore`, `googleid` 1.1.0. [inferred: "continue with Google" and phone-number hint flows.] Kill candidate if login is email and password only.
- Credential Manager and identity: `androidx.credentials` hidden activities, `play-services-identity-credentials` 16.0.0-alpha08, `play-services-fido` 21.3.1. This is the passkey plumbing behind the already-known passkey button. Kill the plumbing too, not just the button.
- Play services odds and ends with no matching permission: `play-services-location` 19.0.0, `play-services-places-placereport` 17.0.0, `play-services-deviceperformance` 16.0.0, `play-services-stats` 17.0.3, `play-services-cronet` 18.1.1. No location permission is declared, so location and places are likely transitive dependencies that never run [inferred], but `deviceperformance` and `stats` are telemetry-shaped and worth confirming dead before ignoring.
- Qualtrics surveys: `modules_qualtrics_cujsurveycard` and `modules_qualtrics_sentimentsurveycard` string bundles [confirmed]. No Qualtrics SDK package in dex, so this is probably Discord's own survey cards using Qualtrics as the backend [inferred]. The in-app "how was your experience" cards. Kill the cards.
- Android Auto: `com.google.android.gms.car.application` meta-data and `res/xml/automotive_app_desc.xml` [confirmed]. Discord in the car. Slop for Barecord purposes, tiny either way.
- Wear leftovers: `res/layout-watch-v20` and `res/drawable-watch-v20` [confirmed]. Two files, negligible, but it means watch code paths exist somewhere.
- Samsung account linking: `com.discord.samsung.SamsungConnectActivity` [confirmed]. Pairs with the Samsung entry in the connected-accounts logos.
- Share-target and shortcuts: `ChooserTargetServiceCompat`, `android.app.shortcuts` meta-data, `res/xml/shortcuts.xml` [confirmed]. Direct-share targets surface recent chats to the system share sheet. Privacy relevant: conversation names leave the app. Consider killing.
- Discord's own background machinery: `BackgroundSyncService`, `BackgroundTaskService`, `HeadlessTasksService`, WorkManager's `SystemJobService`, `SystemForegroundService`, `RescheduleReceiver`, `DiagnosticsReceiver`, and a `play_delivery.WorkManagerStartup` initializer [confirmed]. Worth auditing what jobs actually get scheduled, especially anything analytics-flavored that survives the tracker removal.
- Exported surface worth a look [confirmed]: `com.discord.socialrpc.DiscordRpcService` is exported, which is the local RPC bridge other apps talk to. That is the mobile cousin of rich-presence RPC and a real attack and fingerprinting surface. Also exported: `PublicFileDownloader` receiver, `MuteStateReceiver`, both telecom services, `AssetPackExtractionService`, `FirebaseInstanceIdReceiver`, and the Google sign-in revocation service.
- Manifest meta-data oddities [confirmed]: `android.telephony.PROPERTY_SATELLITE_DATA_OPTIMIZED` set to `com.discord`, `largeHeap=true`, `allowBackup=false`, `supportsRtl=false` despite shipping Arabic-adjacent locales in the string bundles, and a Sentry DSN baked into meta-data as `com.discord.nativeapp.SENTRY_DSN` (value not reproduced here). `io.sentry.auto-init` is false, so Sentry is started manually, which means a patch has to stop the manual init too.
- No Crashlytics, Mixpanel, Amplitude, Braze, Adjust, Branch, OneSignal, or Kochava packages found in dex strings [confirmed absence at string level]. The tracker problem is Google plus AppsFlyer plus Sentry plus Discord itself, not a dozen ad SDKs.

Dex package census [confirmed, string counts]: `com/discord` about 3,300 class refs, `com/facebook` about 1,650 (React Native and Fresco, not the Facebook SDK, and `com.facebook.soloader.enabled` is false), `app/rive` about 1,580, `com/google` about 1,270, `io/sentry` about 920, `com/appsflyer` about 550, `org/webrtc` about 510, `com/margelo` about 620 (Nitro modules), `org/chromium` about 190 (Cronet or WebView glue).

## 3. The `<queries>` app-visibility list

[confirmed] The manifest declares visibility into 35 specific packages plus 12 URI schemes. This is how Discord knows what else is on the phone without `QUERY_ALL_PACKAGES`. The list is a fingerprinting and growth surface: it can detect installed competitors and games, which feeds friend-finding, activity status, and "your friends play X" prompts [inferred purpose, the visibility itself is confirmed].

Messaging and social: WhatsApp, Telegram, Messenger (`com.facebook.orca`), Facebook, Facebook Lite, Instagram, Twitter, TikTok (`com.zhiliaoapp.musically`), Snapchat, LINE, Twitch, Spotify, Xbox app, Roblox.
Games: Minecraft, Fortnite, Genshin Impact, PUBG Mobile (`com.tencent.ig`), Call of Duty Mobile, Clash of Clans, Clash Royale, Brawl Stars, Mobile Legends, Free Fire, Pokemon Go, Pokemon TCG Pocket, Among Us, Monopoly Go, Brawlhalla, Wuthering Waves.
Other: `com.discord` itself, `com.discord.buildOverride`, `com.discord.debug`, Google Play services, Samsung Maps agent.
Schemes: `mailto`, `sms`, `instagram`, `notion`, `snapchat`, `spotify`, `tiktok`, `twitch`, `twitter`, `vnd.youtube`, `xbox`, `roblox`.

For Barecord this whole block can go, except possibly `mailto` and `sms` if invite flows need them. Removing it also removes the install-detection signal entirely, which is a clean privacy win.

## 4. Feature slop visible in resource names

Beyond the known list [confirmed filenames, purpose inferred from names]:

- Guild role subscriptions: 16 files, paid server roles with purchase cards and an onboarding upsell image. A second monetization system next to Nitro and Orbs.
- Premium Groups: `premium_group` invite view, embed image, transition strings. Group Nitro by another name.
- Server boosting leftovers: 67 files with `boost` in the name, about 0.2 MB. Boosting is monetization, decide explicitly.
- Custom app icons: 33 activity-aliases (`MainAngry`, `MainBeanie`, `MainCamo`, `MainCherryBlossom`, `MainManga`, `MainY2K`, `MainZombie`, and friends) with 150 mipmap files at 0.73 MB, plus matching `custom_app_icons` drawables bringing the icon total to about 1.34 MB. This is a Nitro perk. Barecord needs exactly one icon, its own.
- Connected accounts: 128 platform logo files, about 0.54 MB, covering Battle.net, Bluesky, Crunchyroll, eBay, Epic, Facebook, GitHub, Instagram, League of Legends, Letterboxd, Mastodon, PayPal, PlayStation, Reddit, Riot, Samsung, Skype, Spotify, Steam, TikTok, Twitch, Twitter, X, Xbox, YouTube, Amazon Music, Bungie, Meta Quest, Roblox, and domain verification. Each logo is duplicated as PNG and SVG. Account linking is profile decoration plus data sharing, kill candidate.
- Contact sync and friend finding: `modules_contact_sync` onboarding art and empty-suggestions header [confirmed]. This is the growth loop behind `READ_CONTACTS`, so kill the flow, not just the permission.
- Family Center and parent tools: `modules_parent_tools` strings and art [confirmed]. Parental surveillance dashboard. Decide deliberately, it is a safety feature for some users and slop for others.
- Age assurance: `modules_age_assurance` and age-notice string bundles [confirmed], pairing with Play Age Signals above.
- Conjure: 15 files including a home screen, raid calendar, featured backdrop, agent avatar, and presence art [confirmed names]. [inferred: an AI agent or AI companion surface, given `conjure_agent_avatar`.] This one is surprising and worth investigating in the JS bundle before deciding.
- Slayer storefront: `modules_slayer_storefront` strings including a Black Friday game exit promo [confirmed]. [inferred: a games storefront experiment.] Promo slop.
- Global discovery: `modules_global_discovery_games` and guild discovery landing page strings, plus a Discover Steam badge [confirmed]. Server and game discovery surfaces beyond the known activity tab.
- NUF onboarding: `modules_nuf` discoverability header, notification upsell image, pointer-hand art [confirmed]. New-user funnel prompts.
- Soundboard: icon set present [confirmed]. Server soundboard is a Nitro-adjacent toy, user decision.
- Clips: `modules_clips` strings and gallery icon [confirmed]. Stream clip capture, tied to the known screen-capture permission.
- Hangout window, favorites guild, go-live mobile action sheet, server guide empty state, guild onboarding stamp art [confirmed names]. Each is small, together they show how much surface area the JS bundle carries.
- Tenure and profile badges: badge-named files total 38 at about 0.41 MB, including an opal tenure badge [confirmed]. Decoration-adjacent, already spiritually on the kill list.
- Polls, stage channels, forums, scheduled events, threads: all present in names. These are core Discord features rather than slop, listed only so the decision is conscious.
- Halloween call ringtone: `halloween_call_ringing.mp3` at 143 KB, the single biggest sound [confirmed]. Seasonal novelty shipped year-round.

## 5. Asset and resource bloat

Biggest items [confirmed]:

- `lib/arm64-v8a/libapp.so` at 79.7 MB. This is the Phoenix fat-client payload, see section 6. It alone is about a third of the APK.
- `assets/index.android.bundle` at 38.3 MB and `assets/index.android.bundle.patch` at another 38.3 MB uncompressed. The patch is a BSDIFF delta (`MBSDIF43` header) that compresses to about 0.04 MB in the APK, so it costs almost nothing to download but doubles the uncompressed footprint and exists only for delta updates. In a merged, self-distributed Barecord build, the patch file is pure dead weight.
- `libdiscord.so` 12.6 MB, version string `90.0.44-opensles_player` in meta-data. The voice engine.
- `liblibdiscord_wasm_host.so` 8.8 MB. A WebAssembly host runtime [inferred: runs wasm modules such as Krisp or media processing]. Surprising weight for a chat app.
- Krisp noise suppression: `libkrisp-audio-sdk.so` 7.0 MB plus four model files in `assets/thz/` totaling 12.2 MB (`krisp-nc-o-med-v7.kef` 5.9 MB, lite 2.9 MB, nb 2.8 MB, vad 0.6 MB). About 19 MB total for noise cancellation, and it is the `krisp_native` on-demand module fused into this merged APK. If Barecord drops Krisp or ships one model, this is the single biggest honest saving after libapp.
- Rive animation runtime: `librive-android.so` 5.3 MB plus `librive.so` 2.3 MB, about 7.6 MB of runtime serving exactly 3 `.riv` files totaling 1.36 MB, of which the checkpoint character is 1.33 MB. Killing checkpoint, already on the list, should let the whole Rive runtime go if nothing else uses it. The remaining Rive files are microphone and camera icons at about 12 KB each. Lottie is 18 files at about 0.06 MB, mostly tab icons plus Orbs and Nitro gem animations.
- Languages: `res/raw` holds 2,631 `cache_intl` compiled message bundles at 25.9 MB uncompressed, 8.0 MB compressed. Separately, `assets/data` holds string bundles for 29 locales (bg, cs, da, de, el, en-GB, es-ES, fi, fr, hi, hr, hu, it, ja, ko, lt, nl, no, pl, pt-BR, ro, ru, sv-SE, th, tr, uk, vi, zh-CN, zh-TW) across about 25 modules each, including `strings-shop` for every locale. Shipping English plus a handful of locales would cut most of the 8 MB compressed, but note the bundles are also fetched and cached at runtime by name, so stripping files without patching the loader may cause re-downloads [inferred].
- Time4J: 1,251 files in `assets/net/time4j` at 1.48 MB, covering exotic calendar systems (Bahai, Buddhist, Islamic variants, Japanese nengo, and more) in many languages. A date library with its own data tree, on top of `tzdb.bin` at 0.22 MB. Classic transitive bloat.
- Fonts: 20 files in `assets/fonts` at 2.17 MB. Five gg sans weights each in normal and italic, ABC Ginto display fonts in several weights and italics, Source Code Pro, gg mono, and a 3 KB `AIVisualIdentityGlyphs` font, which hints at AI branding glyphs [inferred]. Italics and display weights are the trimmable part.
- Emoji data: `emoji-data.bin` 0.74 MB, `emojis_json.gz` 42 KB, emoji terms bundle 109 KB, `emoji-index.txt` 0.11 MB, plus EmojiCompat. No sticker pack assets are bundled [confirmed: only 11 sticker-named files, all icons], stickers and custom emoji are server-fetched, so there is no local sticker bloat to cut.
- Sounds: 11 mp3 files at 0.47 MB total. Call ringing, mute, deafen, disconnect, message, push-to-talk. Reasonable, apart from the Halloween ringtone.
- Drawables: 1,160 files in `drawable-xxhdpi-v4` at 5.5 MB and 266 in `drawable-mdpi-v4` at 1.8 MB. The mdpi set in an arm64 merged APK is legacy density weight [inferred: kept for the fat-client resource table]. Biggest single drawable is the welcome background at 283 KB, then a blurred-media preview asset, a Nitro Wumpus avatar, and the server guide empty state.
- Premium and Nitro named resources: 214 premium-named files at 1.3 MB and 72 nitro-named files at 2.07 MB [confirmed]. Even after UI patches, these assets stay unless explicitly stripped.
- `assets/manifest.json` at 0.80 MB is a hash manifest of the bundle contents [confirmed from its head]. `assets/phoenix_fat_client_aliases.txt` and `phoenix_fat_client_keep.xml` round out the Phoenix machinery.
- `res/raw/keep.xml` at 0.40 MB is a resource-keep list, a sign of how much the shrinker was told not to touch.
- Baseline profile: `assets/dexopt/baseline.prof` 21 KB. Harmless, actually helps startup.

## 6. Native libraries and the Phoenix fat client

[confirmed] 47 libraries, 152.7 MB, all arm64-v8a, `extractNativeLibs=false`. The manifest names `com.discord.phoenix_launch.FatClientComponentFactory` as the app component factory, with `FatClientHostInstaller`, `PhoenixPushService`, `PhoenixPush$Install`, and `PhoenixCrashTakeover$Handoff` providers and services, plus `com.discord.phoenix.build_kind` set to `release`. [inferred: Phoenix is Discord's system for shipping a small host APK that downloads and swaps in the real app payload, which is what `libapp.so` at 79.7 MB and the bundle patch are for.] For Barecord this matters a lot: patching the merged APK means patching a host plus a payload, and the update machinery (Phoenix push install, crash takeover handoff, asset delivery, feature delivery) is all slop from Barecord's point of view, since Barecord updates through its own manager. Removing it is likely the biggest structural win and also the riskiest patch, because the host decides what actually runs.

Library inventory beyond the big ones in section 5 [confirmed sizes, purpose inferred from names]:

- React Native stack: `libreactnative.so` 6.9 MB, `libhermesvm.so` 3.1 MB, `libappmodules.so` 2.9 MB, `libreanimated.so` 1.7 MB, `libworklets.so` 0.9 MB, `libjsi.so` 0.4 MB, plus codegen libs for screens, svg, gesture handler, slider, safe area, and keyboard controller. This is the app, not slop, but it sets the floor: Barecord cannot get small while it is a React Native patch.
- `liblibdiscore-rn-jsi-module.so` 3.7 MB and `libdiscord_markdown_jni.so` 2.5 MB. Discord core and markdown rendering.
- `libkv_storage.so` 2.1 MB and `libmmkv.so` 0.6 MB. Two key-value stores. [inferred: one is Discord's, one is a library's.] Duplication worth noting.
- `libucrop.so` 1.1 MB for image cropping, `libnative-imagetranscoder.so` 0.6 MB, `libstatic-webp.so` 0.5 MB, `libgifimage.so` 0.3 MB, `libapng-drawable.so` 0.7 MB. Image pipeline, Fresco-adjacent.
- `libdsti.so` 1.1 MB. Unknown from the name alone, worth identifying before shipping.
- `libnitrofetch.so` 0.75 MB and `libNitroModules.so` 0.68 MB. Despite the name this is the Nitro Modules JSI framework by Margelo, not Nitro the subscription [inferred from `com/margelo` in dex]. Do not kill by name.
- `libsentry.so` 0.72 MB plus `libsentry-android.so` and `libcrash-reporting.so`. Native crash reporting for the known Sentry stack.
- `libzstd-jni` 0.6 MB, `libc++_shared.so` 1.3 MB, `liblitr-jni.so` 0.25 MB (video transcoding), `libhermestooling.so`, `libtimezone-hermes-fix.so`, `libnative-filters.so`, `libsizing_util.so`, `libimagepipeline.so` at 9 KB, `libkrisp_module.so` at 4 KB. Small fry individually.
- WebRTC is present as dex package `org/webrtc` and inside `libdiscord.so` [inferred], no separate `libjingle` file.

## 7. Surprising finds, ranked

1. Google Analytics plus Tag Manager plus the Firebase measurement connector, a whole second analytics stack that was not on the known list. [confirmed]
2. The `<queries>` list naming 35 installed apps including WhatsApp, Telegram, TikTok, and 16 games. Install detection as a feature. [confirmed]
3. Conjure, an apparent AI agent surface with its own home screen and raid calendar, hiding in resource names. [confirmed names, inferred purpose]
4. Play Age Signals, age assurance, and Family Center, a compliance and parental-control layer. [confirmed]
5. Qualtrics survey cards and Play In-App Review prompts. Feedback nagging from two directions. [confirmed]
6. Phoenix fat client: a 79.7 MB `libapp.so` payload, a duplicate 38.3 MB bundle patch, and self-update machinery that Barecord does not need. [confirmed files, inferred architecture]
7. Krisp at about 19 MB of models and library, and a Rive runtime at 7.6 MB serving one checkpoint character that is already slated to die. [confirmed]
8. 33 alternate app icons, a Nitro perk, at about 1.34 MB with matching drawables. [confirmed]
9. Guild role subscriptions and Premium Groups, two more monetization systems beyond Nitro, Orbs, and the shop. [confirmed names]
10. Exported `DiscordRpcService`, a local RPC bridge other apps can bind to. [confirmed]
11. Samsung and Huawei store referrer permissions, plus a Samsung account linking activity. [confirmed]
12. Time4J shipping 1,251 files of exotic calendar data. [confirmed]
13. `libdsti.so`, 1.1 MB, unidentified. [confirmed presence]
14. A Halloween ringtone and an AI glyph font. Small, but they sum up the vibe. [confirmed]

## 8. Suggested additions to the kill list

Cheap and safe: Google Analytics and Tag Manager components, In-App Review, Qualtrics cards, the `<queries>` block, alternate app icons, connected-accounts logos, contact sync flow, bundle patch file, Halloween ringtone, Android Auto meta-data, billing and install-referrer permissions, Samsung and Huawei referrer permissions.

Medium effort, test after: Google Sign-In and credential plumbing, share-target service, telecom integration and `MANAGE_OWN_CALLS`, boot receiver, overlay permission, Rive runtime once checkpoint is gone, Krisp models or Krisp entirely, locale bundles beyond a chosen set, Time4J data, mdpi drawables.

Decide consciously, do not strip blind: Play Integrity, Play Age Signals and age assurance, Family Center, Phoenix host machinery, exported RPC service, soundboard, clips, stage and forum and event surfaces, server boosting assets.


---

## FAQ

# Barecord FAQ

**Why so few settings?**
Because settings are where good mods go to become Discord again. One toggle becomes ten, ten becomes a settings page with a search bar, and congratulations, u rebuilt the bloat. Barecord made the decisions so u don't have to. Don't like a decision? Stock Discord has thousands of settings. Enjoy.

**Can I turn the ads back on?**
Sure. Uninstall Barecord, install Discord, and the ads will welcome u back with open arms and a quest.

**Where did my orbs go?**
They're in a better place now. (Discord's servers. Where they always were. They were never real money, u were being paid in arcade tokens to watch ads.)

**What about quest rewards?**
U watched an ad, u got a badge, nobody saw the badge. That whole economy is closed here.

**Why no plugins or themes?**
Because that's every other mod. Barecord is the one that shows up with a trash bag instead of a feature list.

**Can u add [feature]?**
Is the feature "remove something"? Then maybe. Is it anything else? No. The roadmap is just a list of things getting deleted.

**Does it hide my messages from Discord?**
No, and if a mod ever tells u it does, it's lying and u should uninstall it before it does something worse. Ur messages go to Discord. That's Discord. Barecord just stops the app around them from begging and tracking.

**Will I get banned?**
No. Nobody gets banned for using a custom client. People get banned for breaking Discord's rules, selfbotting, spamming, scamming, being a menace. Use Barecord like a normal person and ur account is fine. Use it to do dumb shit and that's on u, same as stock Discord.

**Why brown?**
Blurple is Discord's color and this is not Discord. Also brown looks good and ur one (1) toggle can turn it off if it hurts ur feelings.

**Where did decorations go?**
Deleted. Permanently. Profile effects, nameplates, avatar decorations, rainbow display names, gone, not downloaded, not rendered, not missed. Ur friends' profiles are just profiles again. Tragic.

**But I paid for Nitro?**
Cool, ur uploads are still bigger and ur messages are still longer. What u don't get is an audience forced to watch ur animated nameplate shimmer. That part was never a feature, it was a hostage situation.

**Is it actually smaller?**
Yes. Stuff gets stripped at patch time and the dead features never download their assets. We're not putting "37% smaller!!" in the README like a shampoo ad, but ur storage will notice.

**Why do I need a manager?**
Because we can't just upload Discord's app with our name on it, that's how u get sued. The manager downloads Discord on ur phone and patches it there, so nobody is redistributing Discord's APK. It also keeps Barecord updated when Discord inevitably changes everything again.

**Why is Barecord not on the newest Discord version?**
Because new does not mean better, it usually means more slop. Barecord stays on one tested Discord version for a while and updates when it actually needs to, not every time Discord ships a new quest. If something breaks, report what broke. "Broken pls fix" tells us nothing and will be read with great sadness and no action.

**iOS?**
No. Apple said no, and for once we agree with Apple about something: this is not happening there.

**Is Barecord affiliated with Discord?**
Yes, we're secretly run by Discord and this FAQ is a test. (No.)

**Where's the passkey button?**
Deleted. Passkeys never worked on Discord mods anyway, the button just sat there failing. A button that does nothing is bloat with extra steps.

**Where are bookmarks, reminders and profile notes?**
Deleted. Nobody used them. Bookmarks duplicate pins and search, reminders are Discord pretending to be a calendar, and profile notes are private notes about ur friends inside a chat app, which is unhinged. All three made menus longer for everyone to serve almost no one.

**Why is half of Discord missing?**
Because half of Discord was not chat. Quests, orbs, shop, wishlist, checkpoint, activity tab, promoted games, server templates, setup nags, collectible drops. None of it helps u send a message, so none of it survived. What's left is the part u actually opened the app for.

