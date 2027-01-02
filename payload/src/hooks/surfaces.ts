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
  "UserProfileEditableTileNameplateButton",
  "UserProfileEditableTileAvatarDecorationButton", "UserProfileEditableTileProfileEffectButton",
  "ServerTagOption", "ChatInputActionButtonGift", "PremiumAnimatedGiftButton",
  "GuildTagBadge", "BaseGuildTagChiplet", "GuildTagChiplet", "GuildTag", "VoiceGuildTagChiplet",
  "YouBarNameplate", "Nameplate", "WrappedProfileEffect", "ProfileEffectLayerAndroid",
  "GuildProgressButton", "GuildProgressOverview", "GuildProgressBar", "GuildActionSheetProgress",
  "GuildPowerupsProgressBar", "BoostProgressBarCoachmark", "GuildPowerupsChannelRow", "GuildProgressActionSheet",
  "MessagesItemHappeningNow", "HappeningNowStudentHubAddServer",
  "QuestDockWithEntranceAnimation", "NoFillQuestDock", "QuestDockWithVisibilityContext",
  "UserProfileApplicationRoleConnectionsCard", "ChatInputActionButtonApps",
  "GuildFeedBannerContainer", "RecommendationsBanner", "RecommendationAppRow", "LearnMoreAboutAppsSection",
  "GroupDMNitroUpsellBanner", "NitroUpsellButton", "PasswordlessUpsell",
  // Additional inline Nitro, trial/offer, super reaction, gift, boost, role-sub, and survey slop.
  // Never omit *Modal / *Sheet / *ActionSheet content here — hiding a mounted modal's child
  // leaves its full-screen backdrop open and locks touch input.
  "NitroUpsellBanner", "NitroUpsellCard", "NitroUpsellTooltip",
  "NitroUpsellHeader", "NitroUpsellFooter", "NitroUpsellRow", "NitroUpsellBadge",
  "PremiumUpsellBanner", "PremiumUpsellCard", "PremiumUpsellButton",
  "PremiumUpsellRow", "PremiumUpsellTooltip", "PremiumUpsellCoachmark",
  "PremiumUpsellSectionDivider", "PremiumUpsellGradientBackground",
  "PremiumTrialOfferBanner", "PremiumTrialOfferCard", "PremiumOfferBanner", "PremiumOfferPill",
  "TrialOfferCard", "TrialOfferBanner", "ExpiringTrialOfferCard", "ReverseTrialBanner", "ReverseTrialOfferCard",
  "BogoPromotionBanner", "NitroMarketingBanner", "NitroOfferBanner", "NitroTrialBanner", "NitroPerkBanner",
  "PremiumGroupInviteBanner", "PremiumGroupCard", "PremiumGroupUpsell", "PremiumGroupBanner",
  "ReferralProgramBanner", "ReferralProgramCard", "ReferralUpsellBanner", "ReferAFriendBanner", "ShareNitroBanner",
  "ShopMarketingBanner", "ShopUpsellBanner", "CollectiblesUpsellBanner", "CollectiblesShopUpsell",
  "OrbsUpsellBanner", "OrbsCoachmark",
  "BurstReactionUpsell", "SuperReactionUpsell", "SuperReactionPickerUpsell", "BurstReactionTooltip",
  "EmojiPickerNitroUpsell", "StickerPickerPremiumSearchUpsell",
  "SoundboardNitroUpsell", "SoundboardUpsellBanner", "FileUploadNitroUpsell", "UploadLimitNitroUpsell",
  "StreamQualityNitroUpsell", "GoLiveNitroUpsell", "MessageLengthNitroUpsell", "CustomAppIconUpsell",
  "ThemeNitroUpsell", "ClientThemeNitroUpsell", "ProfileThemeNitroUpsell", "BannerNitroUpsell",
  "AvatarNitroUpsell", "PerServerProfileNitroUpsell",
  "GuildRoleSubscriptionUpsell", "GuildRoleSubscriptionBanner", "GuildRoleSubscriptionCard",
  "RoleSubscriptionUpsell", "ServerSubscriptionUpsell", "GuildBoostUpsell", "GuildBoostBanner",
  "GuildBoostCard", "ServerBoostUpsell", "BoostUpsellBanner", "GuildPowerupsUpsell",
  "GuildPowerupsBanner", "GuildPowerupsCard",
  "GiftButton", "GiftNitroButton", "GiftNitroBanner", "GiftUpsellBanner", "SendGiftButton",
  "ProfileGiftButton", "ChatInputGiftButton",
  "QualtricsSurveyCard", "CujSurveyCard", "SentimentSurveyCard", "FeedbackSurveyCard",
  "InAppReviewPrompt", "RateAppPrompt",
]);

// Catch renamed inline Nitro/monetization/survey leaf UI components without ever
// matching React Providers, Contexts, Modals, Sheets, or wrappers with children.
const nitroSlopComponent = /(?:NitroUpsell|PremiumUpsell|TrialOffer|BogoPromotion|OrbsUpsell|ShopUpsell|CollectiblesUpsell|GiftNitro|SuperReactionUpsell|BurstReactionUpsell|RoleSubscriptionUpsell|GuildBoostUpsell|ServerBoostUpsell|GuildPowerups|BoostProgressBar|QuestDock|CheckpointProfile|CheckpointGuilds|OrbWallet|Qualtrics|SentimentSurvey|CujSurvey|ReferralProgram|PremiumGroup)[A-Za-z0-9_]*(?:Banner|Card|Tooltip|Coachmark|Badge|Button|Divider|ProgressBar|Row)$/;
const SAFE_WRAPPER_RE = /(?:Provider|Context|Wrapper|Boundary|Layout|Screen|Container|Root|Manager|Controller|Navigator|Modal|Sheet|Dialog|Popout)$/;

const flags = [
  "useIsAppLauncherEnabled", "getIsAppLauncherEnabled",
  "useShouldDisplayGuildTag", "shouldDisplayGuildTag", "useIsCheckpointEnabled",
  "getIsCheckpointEnabled", "useIsCheckpointCardEnabled", "getIsCheckpointCardEnabled",
  "useIsMobileQuestDockRendered", "useIsMobileQuestDockVisibleToUser",
  "useIsEligibleForGuildProgress",
  "useIsNitroUpsellEnabled", "useShowNitroUpsell", "useHasActiveTrialOffer",
  "useHasActiveDiscountOffer", "useIsPremiumMarketingEnabled", "useShowPremiumUpsell",
  "useIsReferralProgramEnabled", "useIsSuperReactionUpsellEnabled",
  "useIsBurstReactionUpsellEnabled", "useIsGuildPowerupsEnabled",
  "useShowGuildBoostUpsell", "useIsQualtricsSurveyEnabled", "useShowSurveyCard",
];

const nullFlags = [
  "useUserTrialOffer", "useUserDiscountOffer", "usePremiumTrialOffer",
  "usePremiumDiscountOffer", "useOutboundPromotions",
];

const edits = /^(avatar decoration|profile effect|profile frame|nameplate|server tag)$/i;

function trimProfile(tree: any) {
  // The tabs and the pager are siblings on the You screen.
  return prune(tree, (props, name) => name === "Tabs" ||
    nameOf(props.children?.type) === "Tabs");
}

// FastestList checks React.isValidElement before mounting a row. A null
// element breaks that check. A real component may safely render nothing.
function HiddenRow() { return null; }

const hiddenGuildRows = new Set(["guild-premium-progress-bar", "guild-boosts", "@home", "shop", "game-shop"]);

// ContextMenu takes grouped arrays of descriptors, not JSX buttons. Limit
// the walk to the profile overflow menu, never the menu action callbacks.
function withoutApps(node: any, depth = 0): any {
  if (!node || depth > 10) return node;
  const visit = (child: any) => withoutApps(child, depth + 1);
  if (Array.isArray(node)) return node.map(visit).filter(item =>
    item != null && (!Array.isArray(item) || item.length > 0));
  if (typeof node !== "object") return node;
  if (node.props) {
    const props = {...node.props};
    if (Array.isArray(props.items)) props.items = visit(props.items);
    if (props.children) props.children = visit(props.children);
    return {...node, props};
  }
  if (/^apps$/i.test(node.label ?? node.title ?? node.text ?? "")) return null;
  if (Array.isArray(node.items)) return {...node, items: visit(node.items)};
  return node;
}

export function installSurfaces() {
  const seen = new WeakSet();
  let react: any, intl: any;
  let renderingProfile = false;
  const mainPages = new WeakMap<any[], any[]>();
  function FinishCreation({onClose}: any) {
    // Discord recreates onSkip as navigation changes. Advance only once
    // per mounted step, even if React replays the effect.
    const advanced = react.useRef(false);
    react.useEffect(() => {
      if (advanced.current) return;
      advanced.current = true;
      onClose();
    }, [onClose]);
    return null;
  }

  onModule(exports => {
    if (seen.has(exports)) return;
    seen.add(exports);
    if ("useEffect" in exports && "createElement" in exports && "useState" in exports) react = exports;
    if (!intl && exports.intl?.format && exports.t) intl = exports.intl;
    if (typeof exports.jsx === "function" && typeof exports.jsxs === "function") {
      for (const key of ["jsx", "jsxs"]) {
        patchInstead(exports, key, (args, render) => {
          const [type, props] = args;
          const name = nameOf(type);
          const isRegexSlop = typeof name === "string" && nitroSlopComponent.test(name)
              && !SAFE_WRAPPER_RE.test(name) && props?.children == null;
          if (omit.has(name) || isRegexSlop
              || (name === "UserProfileEditFormButton" && edits.test(props?.label))) {
            return render(HiddenRow, props?.key == null ? {} : {key: props.key}, ...args.slice(2));
          }
          // Only the home list has a header containing FrecencySection and
          // InThisServerSection. Search uses its own scroller and row types.
          if (name === "AppLauncherFlashList" && props?.ListHeaderComponent &&
              Array.isArray(props.data) && props.data.some((row: any) => row?.type >= 3 && row.type <= 11)) {
            return render(type, {...props, data: []}, ...args.slice(2));
          }
          // The Servers drawer embeds templates and discovery inside the
          // list header. Keep the existing button group and its callbacks.
          if (name === "GuildUpsellList" && Array.isArray(props?.suggestedGuilds)) {
            const header = props.subheader;
            const children = header?.props?.children;
            const buttons = children?.[3];
            if (Array.isArray(children) && children.length === 5 &&
                Array.isArray(buttons?.props?.children) && buttons.props.children.length === 2) {
              return buttons;
            }
          }
          // Only the post-create callback transitions into the new guild.
          // Leave ordinary invite sheets and manual share links alone.
          if (name === "GuildInvite" && react && props?.onClose?.name === "onClose"
              && "closeOnEditInviteLink" in props) {
            return render(FinishCreation, props, ...args.slice(2));
          }
          return render(...args);
        });
      }
    }
    // Discord uses the disabled flag to leave the card out of the data
    // model entirely, so scrolling offsets and DM hit targets stay aligned.
    const cards = exports.HappeningNowCardsDisabled;
    if (typeof cards?.useSetting === "function" && !seen.has(cards)) {
      patchAfter(cards, "useSetting", () => true);
      seen.add(cards);
    }
    // This hook also measures other users' pages and the profile editor.
    // Narrow the input only while a profile screen is rendering synchronously.
    if (typeof exports.useMeasuredTabItems === "function") {
      patchBefore(exports, "useMeasuredTabItems", ([items, ...rest]) => {
        if (!renderingProfile || !Array.isArray(items) || items.length < 2) return;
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
    const emptyList: any[] = Object.freeze([]) as any;
    for (const key of nullFlags) {
      if (typeof exports[key] === "function") {
        patchInstead(exports, key, (args, orig) => {
          const result = orig(...args);
          return Array.isArray(result) ? emptyList : null;
        });
      }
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
    const memoProfile = component?.type?.name === "UserProfileContent";
    if (memoProfile || component?.name === "UserProfileContent" || component?.name === "YouScreenUserProfileContent") {
        const owner = memoProfile ? component : exports;
        const field = memoProfile ? "type" : "default";
        patchInstead(owner, field, (args, render) => {
          const previous = renderingProfile;
          renderingProfile = true;
          try { return render(...args); }
          finally { renderingProfile = previous; }
        });
        patchAfter(owner, field, (_, tree) => trimProfile(tree));
        return;
    }
    switch (component?.name) {
      case "UserProfileOverflowMenu":
        patchAfter(exports, "default", (_, tree) => withoutApps(tree));
        break;
      case "useGuildActionRows":
        patchAfter(exports, "default", (_, rows) =>
          Array.isArray(rows) ? rows.filter(id => !hiddenGuildRows.has(id)) : rows);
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
      case "CreationIntent":
        // Capture the stock skip link while this screen formats its prompt.
        // Restore the formatter before navigation or any other screen renders.
        patchInstead(exports, "default", (args, render) => {
          if (!react || !intl || !args[0]?.guildTemplate) return render(...args);
          let skip: any;
          const restore = patchBefore(intl, "format", ([, params]) => {
            if (params && typeof params === "object") {
              skip = Object.values(params).find(fn => typeof fn === "function" && fn.name === "onSkip") ?? skip;
            }
          });
          let tree;
          try { tree = render(...args); } finally { restore(); }
          return skip ? react.createElement(FinishCreation, {onClose: skip}) : tree;
        });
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
