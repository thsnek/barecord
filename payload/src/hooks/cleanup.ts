// UI cleanup hooks for Notifications (Bookmarks/Reminders), Add Friends,
// Account Onboarding (NUF), Empty Messages screen, and VC Soundboard/Activities.
// Preserves all legitimate Nitro/Nitro Basic entitlements, core VC controls,
// authentication/verification flows, and Settings controls.
import { nameOf, prune } from "./elements.ts";
import { onModule, patchAfter, patchBefore, patchInstead } from "../metro.ts";

// --- 1. Notifications tab: Bookmarks & Reminders ---
const FOR_LATER_LABEL_RE = /^(?:bookmarks?|saved messages?|for later|reminders?)$/i;
const FOR_LATER_COMPONENTS = new Set([
  "ForLaterHeaderButton", "BookmarksHeaderButton", "RemindersHeaderButton",
  "SavedMessagesHeaderButton", "NotificationCenterBookmarksButton",
  "NotificationCenterRemindersButton", "NotificationsBookmarksButton",
  "NotificationsRemindersButton", "ForLaterButton", "SavedMessagesButton",
  "BookmarksActionSheetRow", "RemindersActionSheetRow", "ForLaterEntrypoint",
  "ForLaterUpsell", "ForLaterEmptyState", "BookmarksEmptyState", "RemindersEmptyState",
]);
const FOR_LATER_COMPONENT_RE = /(?:ForLater|SavedMessages|Notification(?:s|Center)(?:Bookmarks|Reminders))(?:Button|HeaderButton|Row|Entrypoint|Upsell|EmptyState|Tab)/;
const FOR_LATER_FLAGS = [
  "useIsForLaterEnabled", "isForLaterEnabled", "useIsSavedMessagesEnabled",
  "isSavedMessagesEnabled", "useShowForLater", "useIsBookmarksEnabled",
  "useIsRemindersEnabled",
];
const FOR_LATER_EXPERIMENT_HOOKS = [
  "useForLaterExperiment", "useSavedMessagesExperiment", "getForLaterConfig",
];
const NOTIFICATIONS_SCREEN_RE = /^(?:NotificationCenter|Notifications|NotificationsHeader|NotificationsActionSheet|NotificationsOverflow|NotificationsSettingsSheet|ActivityFeed)/;

function isBookmarkOrReminderNode(props: any, name?: string): boolean {
  if (typeof name === "string" && (FOR_LATER_COMPONENTS.has(name) || FOR_LATER_COMPONENT_RE.test(name))) {
    return true;
  }
  const text = firstString(props?.label, props?.title, props?.text, props?.accessibilityLabel, props?.testID);
  if (text && FOR_LATER_LABEL_RE.test(text)) return true;
  const iconName = iconNameOf(props?.icon ?? props?.leadingIcon);
  if (iconName && /^(?:BookmarkIcon|BookmarkOutlineIcon)$/i.test(iconName)) return true;
  return false;
}

// --- 2. Add Friends: remove Contact Sync card & per-app share shortcuts ---
const EXTERNAL_SHARE_APP_RE = /^(?:messages|sms|email|mail|messenger|telegram|whatsapp|snapchat|instagram|twitter|x|facebook|line|tiktok|wechat|viber|signal|kakaotalk)$/i;
const CONTACT_SYNC_PROMO_COMPONENTS = new Set([
  "FindYourFriendsCard", "ContactSyncCard", "ContactSyncUpsell", "ContactSyncUpsellCard",
  "ContactSyncBanner", "ContactSyncPrompt", "AddFriendsContactSyncCard",
  "AddFriendsFindFriendsCard", "FindFriendsBanner", "FindFriendsUpsell",
  "ContactSyncEmptyState", "ContactSyncSuggestionsUpsell",
]);
const CONTACT_SYNC_PROMO_RE = /(?:FindYourFriends|ContactSync(?:Card|Upsell|Banner|Prompt)|AddFriends(?:ContactSync|FindFriends))/;
const ADD_FRIENDS_SCREEN_RE = /^(?:AddFriends|AddFriend|FriendsAdd|AddFriendsShare|FriendInviteShare|ShareInviteButtons|SocialShareButtons|InviteShareButtons)/;

function isExternalShareItem(item: any): boolean {
  if (!item || typeof item !== "object") return false;
  const candidates = [
    item.label, item.title, item.text, item.name, item.accessibilityLabel,
    item.channel, item.platform, item.type, item.id,
    item.props?.label, item.props?.title, item.props?.text, item.props?.accessibilityLabel,
  ];
  return candidates.some(v => typeof v === "string" && EXTERNAL_SHARE_APP_RE.test(v.trim()));
}

function isContactSyncCardTree(node: any): boolean {
  const text = collectText(node, 6);
  return /find your friends/i.test(text) && /sync your phone contacts|find people you know/i.test(text);
}

export function cleanAddFriendsTree(tree: any): any {
  const cleanArray = (arr: any[]) => {
    const kept = arr.filter(item => !isExternalShareItem(item));
    return kept.length === arr.length ? arr : kept;
  };
  const walk = (node: any, depth = 0): any => {
    if (!node || depth > 12) return node;
    if (Array.isArray(node)) {
      const next = node.map(c => walk(c, depth + 1)).filter(c => c != null);
      return next.length === node.length && next.every((v, i) => v === node[i]) ? node : next;
    }
    if (typeof node !== "object" || !node.props) return node;
    const name = nameOf(node.type);
    if (typeof name === "string" && (CONTACT_SYNC_PROMO_COMPONENTS.has(name) || CONTACT_SYNC_PROMO_RE.test(name))) {
      return null;
    }
    if (isExternalShareItem(node)) return null;
    // Remove only the self-contained Find Your Friends card (not the whole screen).
    if (depth > 0 && isContactSyncCardTree(node) && !/add by username|copy link|qr code/i.test(collectText(node, 6))) {
      return null;
    }
    const props = node.props;
    let nextProps: any = null;
    const ensure = () => (nextProps ??= { ...props });
    for (const key of ["items", "buttons", "options", "shareOptions", "channels", "data"]) {
      if (Array.isArray(props[key]) && props[key].some(isExternalShareItem)) {
        ensure()[key] = cleanArray(props[key]);
      }
    }
    if ("children" in props) {
      const nextChildren = walk(props.children, depth + 1);
      if (nextChildren !== props.children) ensure().children = nextChildren;
    }
    return nextProps ? { ...node, props: nextProps } : node;
  };
  return walk(tree);
}

// --- 3. Account Onboarding (NUF): auto-skip optional discoverability/avatar/promos ---
const SKIP_BUTTON_RE = /^(?:skip|skip for now|not now)$/i;
const NUF_OPTIONAL_SCREEN_RE = /^(?:NUFDiscoverability|DiscoverabilityStep|FindYourFriendsStep|FindFriendsOnboarding|ContactSyncOnboarding|ContactSyncStep|NUFContactSync|NUFFindFriends|RegistrationFindFriends|OnboardingDiscoverability|NUFAvatar|NUFProfilePicture|ChooseAvatar|ChooseProfilePicture|AvatarOnboarding|UploadAvatarStep|RegistrationAvatar|OnboardingAvatar|ProfilePictureStep|NUFNotificationUpsell|NUFNitroUpsell|OnboardingNitroUpsell|RegistrationNitroUpsell|WelcomeNitroUpsell)$/;
const NUF_SKIP_MODAL_RE = /^(?:SkipAvatarModal|SkipProfilePictureModal|AvatarSkipConfirmation|ConfirmSkipAvatar)$/;
const NUF_OPTIONAL_STEPS = new Set([
  "AVATAR", "PROFILE_PICTURE", "CHOOSE_AVATAR", "UPLOAD_AVATAR",
  "DISCOVERABILITY", "FIND_FRIENDS", "FIND_YOUR_FRIENDS", "CONTACT_SYNC",
  "NOTIFICATIONS_UPSELL", "NITRO_UPSELL",
]);
// Never skip required authentication, verification, security, or Settings screens.
const PROTECTED_AUTH_RE = /(?:Login|Register|SignUp|Verify|Verification|Captcha|Mfa|TwoFactor|Totp|AgeGate|AgeAssurance|Password|Security|Settings)/i;

function findSkipAction(node: any, depth = 0): (() => void) | null {
  if (!node || depth > 10) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findSkipAction(child, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  const props = node.props;
  if (props && typeof props === "object") {
    const label = firstString(props.label, props.title, props.text, props.accessibilityLabel,
      typeof props.children === "string" ? props.children : undefined);
    const handler = typeof props.onPress === "function" ? props.onPress
      : typeof props.onClick === "function" ? props.onClick : null;
    if (handler && label && SKIP_BUTTON_RE.test(label)) return handler;
    // Handle button wrapping a nested <Text>Skip</Text> child.
    if (handler && !label) {
      const nested = collectText(props.children, 3).trim();
      if (nested && SKIP_BUTTON_RE.test(nested)) return handler;
    }
    for (const key of ["actions", "buttons"]) {
      if (Array.isArray(props[key])) {
        for (const item of props[key]) {
          const itemLabel = firstString(item?.label, item?.title, item?.text);
          const itemFn = typeof item?.onPress === "function" ? item.onPress : null;
          if (itemFn && itemLabel && SKIP_BUTTON_RE.test(itemLabel)) return itemFn;
        }
      }
    }
    if ("children" in props) return findSkipAction(props.children, depth + 1);
  }
  return null;
}

function isOptionalOnboardingTree(tree: any): boolean {
  const text = collectText(tree, 8);
  if (/help your friends find you/i.test(text) && /email address or phone number|allow people to find me/i.test(text)) {
    return true;
  }
  if (/choose profile picture/i.test(text) && /choose a photo that represents you|or choose a discord avatar/i.test(text)) {
    return true;
  }
  if (/skip uploading a picture\?/i.test(text) && /skip for now/i.test(text)) {
    return true;
  }
  return false;
}

// --- 4. Empty Messages Screen ---
const EMPTY_DM_COMPONENTS = new Set([
  "DirectMessagesEmptyState", "PrivateChannelsEmptyState", "MessagesEmptyState",
  "EmptyPrivateChannels", "EmptyDirectMessages", "DMsEmptyState",
  "NoDirectMessages", "EmptyMessageList", "PrivateChannelListEmpty",
]);
const EMPTY_DM_TITLE_RE = /^dms with superpowers$/i;
const EMPTY_DM_DESC_RE = /invite your friends to play games,\s*listen to music together/i;
const ILLUSTRATION_RE = /(?:Image|FastImage|Lottie|Svg|Illustration|Artwork|Graphic|Banner)/i;

const SIMPLE_EMPTY_TITLE = "No messages yet";
const SIMPLE_EMPTY_DESC = "Start a conversation above.";

function isPromoEmptyMessagesProps(props: any): boolean {
  if (!props || typeof props !== "object") return false;
  const title = firstString(props.title, props.heading, props.header);
  const desc = firstString(props.description, props.body, props.subtitle, props.subTitle);
  return Boolean((title && EMPTY_DM_TITLE_RE.test(title)) || (desc && EMPTY_DM_DESC_RE.test(desc)));
}

export function cleanEmptyMessagesProps(props: any): any {
  const next: any = { ...props };
  for (const key of ["title", "heading", "header"]) {
    if (typeof next[key] === "string" && EMPTY_DM_TITLE_RE.test(next[key].trim())) {
      next[key] = SIMPLE_EMPTY_TITLE;
    }
  }
  for (const key of ["description", "body", "subtitle", "subTitle"]) {
    if (typeof next[key] === "string" && EMPTY_DM_DESC_RE.test(next[key].trim())) {
      next[key] = SIMPLE_EMPTY_DESC;
    }
  }
  for (const drop of [
    "image", "source", "illustration", "artwork", "icon", "renderImage",
    "button", "cta", "actions", "primaryAction", "secondaryAction",
    "buttonText", "ctaText", "onPress", "onAction",
  ]) {
    if (drop in next) next[drop] = undefined;
  }
  return next;
}

export function cleanEmptyMessagesTree(tree: any): any {
  const text = collectText(tree, 8);
  if (!EMPTY_DM_DESC_RE.test(text) && !/dms with superpowers/i.test(text)) return tree;
  const walk = (node: any, depth = 0): any => {
    if (!node || depth > 12) return node;
    if (typeof node === "string") {
      if (EMPTY_DM_TITLE_RE.test(node.trim())) return SIMPLE_EMPTY_TITLE;
      if (EMPTY_DM_DESC_RE.test(node.trim())) return SIMPLE_EMPTY_DESC;
      return node;
    }
    if (Array.isArray(node)) {
      const next = node.map(c => walk(c, depth + 1)).filter(c => c != null);
      return next.length === node.length && next.every((v, i) => v === node[i]) ? node : next;
    }
    if (typeof node !== "object" || !node.props) return node;
    const name = nameOf(node.type) ?? "";
    const props = node.props;
    // Remove promotional illustration.
    if (ILLUSTRATION_RE.test(name) || ("source" in props && !("children" in props))) {
      return null;
    }
    // Remove duplicate Add Friends CTA button inside the empty state.
    const label = firstString(props.text, props.label, props.title, props.accessibilityLabel)
      || (typeof props.onPress === "function" ? collectText(props.children, 3).trim() : "");
    if (/^add friends$/i.test(label) && (typeof props.onPress === "function" || /Button|Pressable|Touchable/i.test(name))) {
      return null;
    }
    let nextProps: any = null;
    const ensure = () => (nextProps ??= { ...props });
    for (const key of ["title", "heading", "text", "label"]) {
      if (typeof props[key] === "string" && EMPTY_DM_TITLE_RE.test(props[key].trim())) {
        ensure()[key] = SIMPLE_EMPTY_TITLE;
      }
    }
    for (const key of ["description", "body", "subtitle", "text"]) {
      if (typeof props[key] === "string" && EMPTY_DM_DESC_RE.test(props[key].trim())) {
        ensure()[key] = SIMPLE_EMPTY_DESC;
      }
    }
    if ("children" in props) {
      const nextChildren = walk(props.children, depth + 1);
      if (nextChildren !== props.children) ensure().children = nextChildren;
    }
    return nextProps ? { ...node, props: nextProps } : node;
  };
  return walk(tree);
}

// --- 5. Voice Channel Soundboard & Activities ---
// Exact verified Discord Mobile 359.24 components (inline leaves only; never Modal/Sheet/Class).
const VC_SLOP_COMPONENTS = new Set([
  "SoundboardButton", "VoicePanelSoundboardButton", "SoundboardButtonCoachmark",
  "VoicePanelControlsAppLauncher", "ActivityShelfItem", "ActivityShelfItemSummary",
  "ActivityItemMissingCard", "VoicePanelActivityButton", "VoicePanelActivitiesButton",
  "ActivitiesButton", "LeaveActivitiesButton", "ShareActivityLogsButton",
  "ToggleShowActivitiesDebugOverlay", "EmbeddedActivitiesButton", "ActivityShelfButton",
  "VoiceChannelEffectsButton", "VoiceChannelEffectsOverlay",
]);
const VC_SLOP_COMPONENT_RE = /(?:Soundboard(?:Button|Coachmark|Upsell|Row)|VoicePanel(?:Soundboard|Activit(?:y|ies)|ControlsAppLauncher)|ActivityShelfItem)/;
const VC_SLOP_FLAGS = [
  "useIsSoundboardEnabled", "isSoundboardEnabled", "useCanUseSoundboard",
  "useShowSoundboardButton", "useIsEmbeddedActivitiesEnabled",
  "isEmbeddedActivitiesEnabled", "useActivitiesEnabled",
  "useShowActivitiesButton", "useIsActivityShelfEnabled",
  "useCanLaunchActivity", "useVoiceChannelEffectsEnabled",
];
const VC_SLOP_EXPERIMENTS = [
  "useSoundboardExperiment", "useEmbeddedActivitiesExperiment",
];

// --- Utilities ---
function firstString(...values: any[]): string {
  for (const v of values) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function iconNameOf(icon: any): string {
  if (!icon) return "";
  if (typeof icon === "string") return icon;
  return nameOf(icon?.type) ?? icon?.name ?? "";
}

function isClassCtor(fn: any): boolean {
  if (typeof fn !== "function") return false;
  if (fn.prototype?.isReactComponent) return true;
  try { return /^\s*class\b/.test(Function.prototype.toString.call(fn)); } catch { return false; }
}

function collectText(node: any, maxDepth = 6, depth = 0): string {
  if (node == null || depth > maxDepth) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(c => collectText(c, maxDepth, depth + 1)).filter(Boolean).join(" ");
  if (typeof node !== "object") return "";
  const parts: string[] = [];
  const p = node.props;
  if (p) {
    for (const k of ["title", "heading", "header", "description", "body", "subtitle", "label", "text"]) {
      if (typeof p[k] === "string") parts.push(p[k]);
    }
    if ("children" in p) {
      const c = collectText(p.children, maxDepth, depth + 1);
      if (c) parts.push(c);
    }
  }
  return parts.join(" ");
}

export function installCleanupHooks() {
  const seen = new WeakSet();
  let react: any = null;

  function AutoSkip({ onSkip }: { onSkip: () => void }) {
    const fired = react.useRef(false);
    react.useEffect(() => {
      if (fired.current) return;
      fired.current = true;
      onSkip();
    }, [onSkip]);
    return null;
  }

  function HiddenCleanup() { return null; }

  onModule(exports => {
    if (!exports || seen.has(exports)) return;
    seen.add(exports);

    if ("useEffect" in exports && "createElement" in exports && "useRef" in exports) {
      react = exports;
    }

    // Feature flag hooks for Notifications Bookmarks/Reminders & VC Soundboard/Activities
    for (const key of [...FOR_LATER_FLAGS, ...VC_SLOP_FLAGS]) {
      if (typeof exports[key] === "function") patchAfter(exports, key, () => false);
    }
    for (const key of [...FOR_LATER_EXPERIMENT_HOOKS, ...VC_SLOP_EXPERIMENTS]) {
      if (typeof exports[key] === "function") {
        patchAfter(exports, key, (_, res) =>
          res && typeof res === "object" ? { ...res, enabled: false } : false);
      }
    }

    // Exact Discord Mobile VC Soundboard hook (modules/voice_panel/native/hooks/useSoundboardConfig.tsx)
    for (const cand of [exports, exports.default]) {
      if (!cand) continue;
      if (typeof cand === "function" && cand.name === "useSoundboardConfig" && cand === exports.default) {
        patchAfter(exports, "default", (_, res) =>
          res && typeof res === "object" ? { ...res, visible: false, disabled: true } : res);
      } else if (typeof cand === "object" && typeof cand.useSoundboardConfig === "function") {
        patchAfter(cand, "useSoundboardConfig", (_, res) =>
          res && typeof res === "object" ? { ...res, visible: false, disabled: true } : res);
      }
    }

    // Exact Discord Mobile VC drawer buttons (modules/voice_panel/native/controls/VoicePanelVoiceControlsButtons.tsx)
    if (typeof exports.SoundboardButton === "function" && typeof exports.ActivitiesButton === "function") {
      for (const btn of [
        "SoundboardButton", "ActivitiesButton", "LeaveActivitiesButton",
        "ShareActivityLogsButton", "ToggleShowActivitiesDebugOverlay",
      ]) {
        if (typeof exports[btn] === "function" && !isClassCtor(exports[btn])) {
          patchInstead(exports, btn, () => null);
        }
      }
    }

    // Exact Discord Mobile VC Activity launchability check
    if (typeof exports.getEmbeddedActivityLaunchability === "function") {
      patchAfter(exports, "getEmbeddedActivityLaunchability", () => 0);
    }

    // NUF / Onboarding step list hooks: strip optional discoverability/avatar/promo steps
    for (const key of ["useNUFSteps", "getNUFSteps", "useOnboardingSteps", "useRegistrationSteps"]) {
      if (typeof exports[key] === "function") {
        patchAfter(exports, key, (_, steps) => {
          if (!Array.isArray(steps)) return steps;
          return steps.filter((s: any) => {
            const id = typeof s === "string" ? s : s?.id ?? s?.step ?? s?.name;
            return !(typeof id === "string" && NUF_OPTIONAL_STEPS.has(id.toUpperCase()));
          });
        });
      }
    }

    // Intercept alert/modal openers for "Skip uploading a picture?" confirmation dialog
    // Discord 359.24 calls openAlert(key, <AlertModal title=... actions=... />)
    for (const opener of ["openAlert", "showAlert", "openModal", "openModalLazy"]) {
      if (typeof exports[opener] !== "function") continue;
      patchInstead(exports, opener, (args, orig) => {
        for (const arg of args) {
          if (!arg || typeof arg !== "object") continue;
          const title = firstString(arg.title, arg.props?.title, arg.props?.header, arg.props?.heading);
          if (title && /^skip uploading a picture\?$/i.test(title)) {
            const skip = findSkipAction(arg.props ? arg : { props: arg });
            if (skip) { skip(); return undefined; }
          }
        }
        return orig(...args);
      });
    }

    // JSX interception for direct component removal, empty DM replacement, and modal skipping
    if (typeof exports.jsx === "function" && typeof exports.jsxs === "function") {
      for (const key of ["jsx", "jsxs"]) {
        patchInstead(exports, key, (args, render) => {
          const [type, props] = args;
          const name = nameOf(type) ?? "";
          const hide = () => render(HiddenCleanup, props?.key == null ? {} : { key: props.key }, ...args.slice(2));

          // Notifications Bookmarks/Reminders buttons & rows (never hide server channels!)
          if (FOR_LATER_COMPONENTS.has(name) || FOR_LATER_COMPONENT_RE.test(name)) {
            return hide();
          }
          if (props && !props.channel && !props.guildId &&
              /(?:IconButton|HeaderButton|NavButton|ActionSheetRow|TableRow|MenuRow)$/i.test(name)) {
            const label = firstString(props.label, props.title, props.text, props.accessibilityLabel);
            if (label && FOR_LATER_LABEL_RE.test(label)) return hide();
            if (label && /^(?:soundboard|open soundboard|start an? activity|launch activity)$/i.test(label)) {
              return hide();
            }
            if (iconNameOf(props.icon ?? props.leadingIcon) === "SoundboardIcon") return hide();
          }

          // Add Friends Contact Sync cards
          if (CONTACT_SYNC_PROMO_COMPONENTS.has(name) || CONTACT_SYNC_PROMO_RE.test(name)) {
            return hide();
          }

          // Voice Channel Soundboard & Activities buttons/items (never Modals/Sheets/Classes)
          if (VC_SLOP_COMPONENTS.has(name) || (VC_SLOP_COMPONENT_RE.test(name) && !/(?:Modal|Sheet|Dialog|Provider|Context)$/.test(name))) {
            return hide();
          }

          // Empty Messages Screen (prop-based EmptyState)
          if (props && isPromoEmptyMessagesProps(props)) {
            return render(type, cleanEmptyMessagesProps(props), ...args.slice(2));
          }

          // Fast structural checks for minified/unnamed containers (O(1) shallow sibling check)
          if (props && Array.isArray(props.children) && props.children.length >= 2 && props.children.length <= 12) {
            const childTexts = props.children.map((c: any) =>
              typeof c?.props?.children === "string" ? c.props.children.trim()
                : firstString(c?.props?.title, c?.props?.label, c?.props?.text, c?.props?.accessibilityLabel));

            // 1. Empty Messages screen container ("DMs with superpowers")
            if (childTexts.some((t: string) => EMPTY_DM_TITLE_RE.test(t))) {
              const el = render(...args);
              try { return cleanEmptyMessagesTree(el); } catch { return el; }
            }

            // 2. Add Friends "Find Your Friends" contact sync card
            if (childTexts.some((t: string) => /^find your friends$/i.test(t)) &&
                childTexts.some((t: string) => /sync your phone contacts|find friends/i.test(t)) &&
                !childTexts.some((t: string) => /add by username|copy link|qr code/i.test(t))) {
              return hide();
            }

            // 3. Add Friends horizontal share row (has Copy Link / QR Code + per-app shortcuts)
            if (childTexts.some((t: string) => /^(?:copy link|qr code|share invite)$/i.test(t)) &&
                props.children.some(isExternalShareItem)) {
              const kept = props.children.filter((c: any) => !isExternalShareItem(c));
              return render(type, { ...props, children: kept }, ...args.slice(2));
            }

            // 4. Optional onboarding screens rendered in an unnamed container
            if (react && !PROTECTED_AUTH_RE.test(name)) {
              const hasOptionalHeading = childTexts.some((t: string) =>
                /^(?:help your friends find you|choose profile picture|skip uploading a picture\?)$/i.test(t));
              if (hasOptionalHeading) {
                const skip = findSkipAction({ props });
                if (skip) return render(AutoSkip, { onSkip: skip });
              }
            }
          }

          // Skip uploading a picture? confirmation modal rendered inline via AlertModal/Dialog
          if (react && props && /Alert|Modal|Dialog/i.test(name)) {
            const title = firstString(props.title, props.header, props.heading);
            if (/^skip uploading a picture\?$/i.test(title)) {
              const skip = findSkipAction({ props });
              if (skip) return render(AutoSkip, { onSkip: skip });
            }
          }

          return render(...args);
        });
      }
    }

    // Patch default-exported function screens and sheets cleanly (never ES6 class constructors!)
    const def = exports.default;
    const defName = nameOf(def) ?? "";
    if (!def || !defName) return;
    const targetFn = typeof def?.type === "function" ? def.type : def;
    if (isClassCtor(targetFn)) return;
    const owner = typeof def?.type === "function" ? def : exports;
    const field = typeof def?.type === "function" ? "type" : "default";

    // Notifications header & overflow action sheet
    if (NOTIFICATIONS_SCREEN_RE.test(defName)) {
      patchAfter(owner, field, (_, tree) => prune(tree, isBookmarkOrReminderNode));
      return;
    }

    // Add Friends screen & share row
    if (ADD_FRIENDS_SCREEN_RE.test(defName) && !/Settings/i.test(defName)) {
      patchAfter(owner, field, (_, tree) => cleanAddFriendsTree(tree));
      return;
    }

    // Empty Messages screen (tree-based)
    if (EMPTY_DM_COMPONENTS.has(defName)) {
      patchAfter(owner, field, (_, tree) => cleanEmptyMessagesTree(tree));
      return;
    }

    // Optional Account Onboarding screens & Skip Avatar confirmation modal
    if ((NUF_OPTIONAL_SCREEN_RE.test(defName) || NUF_SKIP_MODAL_RE.test(defName)) &&
        !PROTECTED_AUTH_RE.test(defName)) {
      patchInstead(owner, field, (args, render) => {
        const props = args[0] ?? {};
        let headerSkip: (() => void) | null = null;
        const nav = props.navigation;
        const restoreNav = nav && typeof nav.setOptions === "function"
          ? patchBefore(nav, "setOptions", ([opts]) => {
            if (opts && typeof opts.headerRight === "function") {
              try {
                const el = opts.headerRight();
                headerSkip = findSkipAction(el) ?? headerSkip;
              } catch { /* ignore if headerRight uses hooks */ }
            }
          })
          : null;
        let tree: any;
        try { tree = render(...args); } finally { restoreNav?.(); }
        if (!react) return tree;
        const skip = (typeof props.onSkip === "function" ? props.onSkip
          : typeof props.skip === "function" ? props.skip
          : typeof props.handleSkip === "function" ? props.handleSkip
          : null) ?? headerSkip ?? findSkipAction(tree);
        if (skip && (NUF_OPTIONAL_SCREEN_RE.test(defName) || NUF_SKIP_MODAL_RE.test(defName) || isOptionalOnboardingTree(tree))) {
          return react.createElement(AutoSkip, { onSkip: skip });
        }
        return tree;
      });
    }
  });
}
