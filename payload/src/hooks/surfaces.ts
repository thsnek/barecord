import { nameOf, prune } from "./elements.ts";
import { cleanMenu } from "./chat.ts";
import { isPasskeyButton } from "./auth.ts";
import { onModule, patchAfter, patchBefore, patchInstead } from "../metro.ts";

// These include local (unexported) components. Filter at the JSX call,
// before React mounts them. Never match arbitrary message or bio text.
const omit = new Set([
  "CheckpointProfileEntrypoint", "CheckpointProfileEntrypointRow", "CheckpointGuildsBarEntrypoint",
  "OrbWalletEntryRow", "OrbWalletEntryBadge", "BalanceWidgetMenuWrapper", "OrbsBalanceRow",
  "OrbWalletProfileIntroductionCoachmark", "ProfileBadgeRows", "UserProfileNote", "UserProfileEditNote",
  "YouScreenActivityTabContainer", "YouExpiringTrialOfferCard", "ProfileEditNitroUpsellRow",
  "UserProfilePrimaryGuildEditButton", "UserProfileBadgesEditButton", "UserProfileAvatarDecorationEditButton",
  "UserProfileEffectEditButton", "UserProfileFrameEditButton", "UserProfileNameplateEditButton",
  "UserProfileDisplayNameStylesEditButton", "UserProfileDisplayNameStyleTileButton",
  "UserProfileHexagonCampaignDisplayNameStyleEditButton", "ProfileFrameLayer", "LiveProfileFrame",
  "UserProfileThemePicker", "UserProfileEditTheme", "UserProfileEditableTileNameplateButton",
  "UserProfileEditableTileAvatarDecorationButton", "UserProfileEditableTileProfileEffectButton",
  "ServerTagOption", "ChatInputActionButtonGift", "PremiumAnimatedGiftButton",
  "GuildTagBadge", "BaseGuildTagChiplet", "GuildTagChiplet", "GuildTag", "VoiceGuildTagChiplet",
  "YouBarNameplate", "Nameplate", "WrappedProfileEffect", "ProfileEffectLayerAndroid",
  "GuildProgressButton", "GuildProgressOverview", "GuildProgressBar", "GuildActionSheetProgress",
  "GuildPowerupsChannelRow", "GuildProgressActionSheet", "MessagesItemHappeningNow", "HappeningNowStudentHubAddServer",
  "QuestDockWithEntranceAnimation", "NoFillQuestDock", "QuestDockWithVisibilityContext",
  "RecommendationsBanner", "RecommendationAppRow", "LearnMoreAboutAppsSection",
  "GroupDMNitroUpsellBanner", "NitroUpsellButton", "PasswordlessUpsell",
]);

const flags = [
  "useShouldDisplayGuildTag", "shouldDisplayGuildTag", "useIsCheckpointEnabled",
  "getIsCheckpointEnabled", "useIsCheckpointCardEnabled", "getIsCheckpointCardEnabled",
  "useIsMobileQuestDockRendered", "useIsMobileQuestDockVisibleToUser",
  "useIsEligibleForGuildProgress",
];

const edits = /^(profile theme|avatar decoration|profile effect|profile frame|nameplate|server tag)$/i;

function trimProfile(tree: any) {
  // The tabs and the pager are siblings on the You screen.
  return prune(tree, (props, name) => name === "Tabs" ||
    nameOf(props.children?.type) === "Tabs");
}

export function installSurfaces() {
  const seen = new WeakSet();
  let react: any;
  const closed = new WeakSet();
  let renderingYou = false;
  const mainPages = new WeakMap<any[], any[]>();
  function FinishCreation({onClose}: any) {
    react.useEffect(() => {
      if (closed.has(onClose)) return;
      closed.add(onClose);
      onClose();
    }, [onClose]);
    return null;
  }

  onModule(exports => {
    if (seen.has(exports)) return;
    seen.add(exports);
    if ("useEffect" in exports && "createElement" in exports && "useState" in exports) react = exports;
    if (typeof exports.jsx === "function" && typeof exports.jsxs === "function") {
      for (const key of ["jsx", "jsxs"]) {
        patchInstead(exports, key, (args, render) => {
          const [type, props] = args;
          const name = nameOf(type);
          if (omit.has(name)) return null;
          // Only the home list has a header containing FrecencySection and
          // InThisServerSection. Search uses its own scroller and row types.
          if (name === "AppLauncherFlashList" && props?.ListHeaderComponent &&
              Array.isArray(props.data) && props.data.some((row: any) => row?.type >= 3 && row.type <= 11)) {
            return render(type, {...props, data: []}, ...args.slice(2));
          }
          if (name === "UserProfileEditFormButton" && edits.test(props?.label)) return null;
          // Only the post-create callback transitions into the new guild.
          // Leave ordinary invite sheets and manual share links alone.
          if (name === "GuildInvite" && react && props?.onClose?.name === "onClose"
              && "closeOnEditInvite" in props) {
            return render(FinishCreation, props, ...args.slice(2));
          }
          return render(...args);
        });
      }
    }
    // This hook also measures other users' pages and the profile editor.
    // Narrow the input only while the You screen is rendering synchronously.
    if (typeof exports.useMeasuredTabItems === "function") {
      patchBefore(exports, "useMeasuredTabItems", ([items, ...rest]) => {
        if (!renderingYou || !Array.isArray(items) || items.length < 2) return;
        if (!mainPages.has(items)) mainPages.set(items, items.slice(0, 1));
        return [mainPages.get(items), ...rest];
      });
    }
    if (typeof exports.createGuildProgress === "function" && exports.useIsEligibleForGuildProgress) {
      patchInstead(exports, "createGuildProgress", () => undefined);
    }
    if (typeof exports.useVirtualCurrencyMobileEnabled === "function") {
      patchAfter(exports, "useVirtualCurrencyMobileEnabled", (_, result) =>
        result && typeof result === "object" ? {...result, enabled: false} : result);
    }
    for (const key of flags) {
      if (typeof exports[key] === "function") patchAfter(exports, key, () => false);
    }
    if (typeof exports.useProfileTabIndices === "function" && exports.useProfileSectionTabs) {
      patchBefore(exports, "useProfileTabIndices", () => [false, false, false]);
      patchAfter(exports, "getProfileTabSectionIndex", () => 0);
    }
    if (typeof exports.GuildActionSheetPrimaryActions === "function") {
      patchAfter(exports, "GuildActionSheetPrimaryActions", (_, tree) => prune(tree, p =>
        /^server tag$/i.test(p.label ?? p.title ?? p.text ?? "")));
    }
    const component = exports.default;
    switch (component?.name) {
      case "YouScreenUserProfileContent":
        patchInstead(exports, "default", (args, render) => {
          const previous = renderingYou;
          renderingYou = true;
          try { return render(...args); }
          finally { renderingYou = previous; }
        });
        patchAfter(exports, "default", (_, tree) => trimProfile(tree));
        break;
      case "LongPressMessageActionSheet":
        patchAfter(exports, "default", (_, tree) => cleanMenu(tree));
        break;
      case "Login":
        patchAfter(exports, "default", (_, tree) => prune(tree, isPasskeyButton));
        break;
      case "JoinServer":
        patchAfter(exports, "default", (_, tree) => prune(tree, p =>
          /^(join a student hub|join communities)$/i.test(p.text ?? p.label ?? p.accessibilityLabel ?? "")));
        break;
      case "GuildTemplates":
        patchAfter(exports, "default", (_, tree) => prune(tree, p =>
          /^(join a student hub|join communities)$/i.test(p.text ?? p.label ?? p.accessibilityLabel ?? "") ||
          Array.isArray(p.children) && p.children.length === 6 &&
          p.children.every((v: any) => nameOf(v?.type) === "GuildTemplatesItem")));
        break;
      case "GuildActionSheetTabItems":
        patchAfter(exports, "default", (_, tree) => prune(tree, p =>
          nameOf(p.icon?.type) === "BoostGemIcon" || p.icon?.name === "BoostGemIcon" ||
          /^(?:[0-9,]+ )?(?:server )?boosts?$/i.test(p.accessibilityLabel ?? p.label ?? "")));
        break;
      case "GuildActionSheetHeader":
        patchAfter(exports, "default", (_, tree) => prune(tree, p =>
          "visibility" in p || /^(discoverable|server tag)$/i.test(p.label ?? p.children ?? "")));
        patchBefore(exports, "default", ([props, ...rest]) => {
          if (!props?.guild) return;
          const guild = Object.create(props.guild, {
            banner: {value: null}, splash: {value: null},
          });
          return [{...props, guild}, ...rest];
        });
        break;
    }
  });
}
