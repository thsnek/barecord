import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync("dist/barecord.js", "utf8");
function boot(extra = {}) {
  const g = vm.createContext(extra);
  vm.runInContext(source, g);
  let id = 0;
  g.__d = (factory, key) => factory(g, null, null, null, { exports: {} });
  return exports => g.__d((a,b,c,d,module) => { module.exports = exports; }, ++id);
}

test("existing and lazy records, frozen modules and user colors", () => {
  const Colors = { BRAND_500: "#5865F2", role: "#5865f2" };
  const modules = {
    0: Object.freeze({ factory() {} }),
    1: { isInitialized: true, publicModule: { exports: { Colors } } },
    2: { factory() { return 42; } },
  };
  boot({ modules });
  assert.equal(Colors.BRAND_500, "#795548");
  assert.equal(Colors.role, "#5865f2");
  const exports = { BLURPLE: "#5865f2", embed: { color: "#5865f2" } };
  assert.equal(modules[2].factory(null,null,null,null,{ exports }), 42);
  assert.equal(exports.BLURPLE, "#795548");
  assert.equal(exports.embed.color, "#5865f2");
});

test("late default API, protected paths and single dispatch on failure", async () => {
  let calls = 0;
  const send = () => { calls++; throw Error("offline"); };
  const client = { get: send, post: send, put: send, patch: send, delete: send };
  boot()({ default: client });
  assert.equal((await client.get({url:"/users/@me/quests"})).barecordBlocked, true);
  assert.equal(calls, 0);
  assert.throws(() => client.post("/channels/123/messages"), /offline/);
  assert.equal(calls, 1);
});

test("fetch without URL or Response polyfills", async () => {
  const g = { fetch: () => "sent" };
  vm.runInNewContext(source, g);
  assert.equal((await g.fetch("https://discord.com/api/v10/orbs")).barecordBlocked, true);
  for (const url of ["/auth/login?shop", "/channels/1/messages/quest", "/gateway",
      "https://cdn.discordapp.com/quests/file", "https://other.example/api/shop"]) {
    assert.equal(g.fetch(url), "sent");
  }
});

test("feature analytics preserve request and session events", () => {
  const events = [];
  const analytics = { track(name) { events.push(name); }, trackImpression() {} };
  boot()(analytics);
  for (const event of ["QUEST_STARTED", "ShopOpened", "REQUEST_SENT", "SESSION_START"]) analytics.track(event);
  assert.deepEqual(events, ["REQUEST_SENT", "SESSION_START"]);
});

test("settings keep unknown rows and preserve source", () => {
  const rows = Object.freeze(["ACCOUNT", "SHOP", "DATA_PRIVACY", "UNKNOWN"]);
  const settings = { toSettingListItems: list => list.sections };
  boot()(settings);
  const filtered = settings.toSettingListItems({sections: [{key:"PAYMENT_SETTINGS"}, {rows}]});
  assert.equal(filtered.length, 1);
  assert.deepEqual(filtered[0].rows, ["ACCOUNT", "DATA_PRIVACY", "UNKNOWN"]);
  assert.equal(rows.length, 4);
});

test("decorations leave account theme intact", () => {
  const user = { avatarDecorationData: {}, theme: { dark: true }, accent_color: 1 };
  const store = { getUser: () => user, getCurrentUser: () => user };
  boot()(store);
  assert.deepEqual(store.getUser(), { avatarDecorationData: null, theme: { dark: true }, accent_color: 1 });
});

test("flat settings search results and unknown return types", () => {
  const opaque = new Map();
  const settings = {
    getSettingListSearchResultItems: () => [{ id: "QUESTS" }, { id: "VOICE" }],
    getSettingScreens: () => opaque,
  };
  boot()({ default: settings });
  const result = settings.getSettingListSearchResultItems();
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "VOICE");
  assert.equal(settings.getSettingScreens(), opaque);
});

test("prelude reports execution without requiring a logging bridge", () => {
  const messages = [];
  boot({ nativeLoggingHook: message => messages.push(message) });
  assert.deepEqual(messages, ["Barecord: prelude executed"]);
  boot({ nativeLoggingHook() { throw Error("not ready"); } });
});

test("359.24 overview drops payments before flattening and keeps privacy controls", () => {
  const load = boot();
  const builder = { createRoute() {}, createToggle() {}, createList: list => list };
  const renderer = {
    toSettingListItems: (list, flag) => [list.sections.flatMap(s => s.settings), flag],
    getScoredSettingListSearchResultItems: () => [{setting:"QUEST_HOME"}, {setting:"ACCOUNT"}],
  };
  load(builder);
  load(renderer);
  const list = Object.freeze({ sections: [
    {settings: ["PREMIUM", "ACCOUNT", "SPONSORED_CONTENT", "DATA_AND_PRIVACY", "CLIPS"]},
    {settings: ["COLLECTIBLES_SHOP", "QUEST_HOME", "PREMIUM_MANAGE_SUBSCRIPTIONS",
      "PREMIUM_GUILD_BOOSTING", "PREMIUM_GIFTING", "GUILD_ROLE_SUBSCRIPTIONS", "PREMIUM_RESTORE_SUBSCRIPTION"]},
    {settings: ["APP_ICONS", "PHOENIX", "ADVANCED", "CHANGE_LOG", "SUPPORT"]},
  ] });
  assert.equal(builder.createList(list).sections.length, 2);
  const [ids, flag] = renderer.toSettingListItems(list, true);
  assert.equal(flag, true);
  assert.equal(ids.join(","), "ACCOUNT,DATA_AND_PRIVACY,ADVANCED,SUPPORT");
  assert.equal(list.sections.length, 3);
  assert.equal(renderer.getScoredSettingListSearchResultItems()[0].setting, "ACCOUNT");
});

test("selected switch tokens only, independent of load order", () => {
  const load = boot();
  const hooks = { useToken: () => "#5865F2" };
  load(hooks);
  const colors = { SWITCH_BACKGROUND_SELECTED_DEFAULT: {}, SWITCH_BORDER_SELECTED_DEFAULT: {} };
  load({colors});
  for (const token of Object.values(colors)) assert.equal(hooks.useToken(token), "#795548");
  assert.equal(hooks.useToken({}), "#5865F2");
});

test("You tab keeps settings, unknown icons and hook execution", () => {
  const load = boot();
  let calls = 0;
  const icon = { type: function YouScreenNavIcon() { calls++; return "visible"; } };
  load({default:icon});
  for (const label of ["Shop", "Quests", "Nitro"]) assert.equal(icon.type({label}), null);
  assert.equal(icon.type({label:"Settings"}), "visible");
  assert.equal(icon.type({}), "visible");
  assert.equal(calls, 5);
  const wallet = {useOpenOrbWalletFromYouScreen() {}, useIsOrbWalletEntryRowShown: () => true};
  load(wallet);
  assert.equal(wallet.useIsOrbWalletEntryRowShown(), false);
});

test("About opens from Settings and closes without replacing the existing list", () => {
  const load = boot();
  let dialog;
  const h = (type, props, ...children) => ({type, props, children});
  load({createElement:h, useMemo(){}, useState(){}});
  load({View:"view", ScrollView:"scroll", Modal:"modal", Pressable:"button", Text:"text"});
  const screen = {default: function SettingsOverviewScreen() { return "original"; }};
  load(screen);
  assert.equal(screen.default(), "original");
  function TableRow() {}
  TableRow.Arrow = "arrow";
  TableRow.Icon = "icon";
  load({TableRow, CircleInformationIcon:"info", AlertModal:"discord-alert", AlertActionButton:"action",
    openAlert(key, node) { dialog = node; }});
  const renderer = {renderSettingItem: item => item.setting};
  load(renderer);
  assert.equal(renderer.renderSettingItem({setting:"ACCOUNT"}), "ACCOUNT");
  const slot = renderer.renderSettingItem({setting:"SUPPORT", start:true, end:false});
  const row = slot.type(slot.props);
  assert.equal(row.type,TableRow);
  assert.equal(row.props.label,"About Barecord");
  assert.equal(row.props.start,true);
  row.props.onPress();
  assert.equal(dialog.type, "discord-alert");
  assert.match(dialog.props.content, /Don't treat Barecord as an anonymous client/);
  assert.match(dialog.props.content, /Made by thsnek/);
  assert.equal(dialog.props.actions.props.text, "Close");
});

const element = (type, props) => ({type, props});
test("hidden leaf components, real profile fields and app search", () => {
  const load = boot();
  const runtime = {jsx:element, jsxs:element};
  load(runtime);
  for (const component of [function CheckpointProfileEntrypoint(){}, function OrbWalletEntryRow(){},
      function ProfileBadgeRows(){}, function GuildTagChiplet(){}, function ChatInputActionButtonGift(){},
      function UserProfileNote(){}, function UserProfileFrameEditButton(){}, function YouBarNameplate(){},
      function MessagesItemHappeningNow(){}, function GuildPowerupsChannelRow(){}]) {
    const hidden = runtime.jsx(component, {});
    assert.equal(typeof hidden.type, "function");
    assert.equal(hidden.type(), null);
  }
  for (const component of [function UserProfileEditableTileAvatarButton(){},
      function UserProfileEditableTileBannerImageButton(){}, function UserProfileEditFormTextField(){},
      function InThisServerSection(){}, function FrecencySection(){}]) {
    assert.equal(runtime.jsxs(component, {}).type, component);
  }
  function AppLauncherFlashList() {}
  const data = [{type:3},{type:7}];
  assert.equal(runtime.jsx(AppLauncherFlashList, {data,ListHeaderComponent:{}}).props.data.length, 0);
  assert.equal(runtime.jsx(AppLauncherFlashList, {data}).props.data, data);
});

test("profile keeps page content, custom status and unrelated tabs", () => {
  const load = boot();
  const modules = {
    useProfileTabIndices: (...args) => args, useProfileSectionTabs() {}, getProfileTabSectionIndex: () => 2,
    useVirtualCurrencyMobileEnabled: () => ({enabled:true}),
    default: function getRandomCustomStatusPrompt() { return {id: 1, label: () => "stock"}; },
  };
  load(modules);
  assert.equal(modules.useProfileTabIndices(true,true,true).join(), "false,false,false");
  assert.equal(modules.getProfileTabSectionIndex(), 0);
  assert.equal(modules.useVirtualCurrencyMobileEnabled().enabled, false);
  assert.equal(modules.default().id, 1);
  assert.notEqual(modules.default().label(), "stock");
  const page = element("Page", {children:"Bio"});
  const tab = element(function Tabs(){}, {});
  const tree = element("View", {children:[tab,page]});
  const profile = {default: function YouScreenUserProfileContent(){return tree;}};
  load(profile);
  assert.equal(profile.default().props.children.length, 1);
  assert.equal(profile.default().props.children[0], page);
  assert.equal(tree.props.children[0], tab);
});

test("message menu, login, server creation and server sheet preserve core actions", () => {
  const load = boot();
  const list = (...labels) => element("group", {children:labels.map(label => element("row",{label}))});
  const menu = {default:function LongPressMessageActionSheet(){return list("Bookmark Message","Create Reminder","Report","Copy Text");}};
  const login = {default:function Login(){return list("Log in with a passkey","Log in");}};
  const guild = {default:function GuildActionSheetHeader({guild}){return element("header",{guild,children:list("Discoverable","Invite")});}};
  const buttons = {default:function GuildActionSheetTabItems(){return list("9 Boosts","Notifications");}};
  const templates = {default:function GuildTemplates(){return element("view", {children:[
    list("Create a server"), element("group", {children:Array.from({length:6}, () => element(function GuildTemplatesItem(){},{}))}),
    list("I have an invite link")]});}};
  for (const module of [menu,login,guild,buttons,templates]) load(module);
  assert.equal(menu.default().props.children.map(r => r.props.label).join(), "Report,Copy Text");
  assert.equal(login.default().props.children[0].props.label, "Log in");
  assert.equal(buttons.default().props.children[0].props.label, "Notifications");
  assert.equal(templates.default().props.children.length, 2);
  const original = Object.freeze({banner:"picture",name:"server"});
  const header = guild.default({guild:original});
  assert.equal(header.props.guild.banner,null);
  assert.equal(header.props.guild.name,"server");
  assert.equal(original.banner,"picture");
  assert.equal(header.props.children.props.children.length,1);
});

test("only the create-server invite step uses the existing completion callback", () => {
  const load = boot();
  const runtime = {jsx:element,jsxs:element};
  load(runtime);
  let ref = {current:false};
  load({useEffect:fn => fn(),useRef:()=>ref,createElement:element,useState(){}});
  let closed = 0;
  function GuildInvite() {}
  const props = {closeOnEditInviteLink:false, onClose(){closed++;}};
  const next = runtime.jsx(GuildInvite, props);
  next.type(props);
  next.type(props);
  assert.equal(closed,1);
  assert.equal(runtime.jsx(GuildInvite, {onClose:props.onClose}).type,GuildInvite);
});

test("late fetch and nested HTTP filter targeted routes without blocking user content", async () => {
  const context = {};
  const load = boot(context);
  const send = () => "sent";
  context.fetch = send;
  const HTTP = {get:send,put:send,post:send,patch:send,delete:send};
  load({HTTP});
  for (const url of ["/ads/quests","/users/@me/virtual-currency/balance","/quests/123/enroll",
      "/collectibles-categories/v2","/users/@me/collectibles-purchases","/users/@me/wishlists/2",
      "/activities/shelf","/premium-marketing/promotions","/storefront/products/skus",
      "https://cdn.discordapp.com/avatar-decoration-presets/abc.png"]) {
    assert.equal((await HTTP.post({url})).barecordBlocked,true,url);
    assert.equal((await context.fetch(url)).barecordBlocked,true,url);
  }
  for (const url of ["/channels/1/messages","/discovery/applications/search","/users/@me/profile",
      "/guilds/1/channels","/auth/login","https://cdn.discordapp.com/avatars/1/orbs.png",
      "https://example.com/ads/quests"]) assert.equal(context.fetch(url),"sent",url);
  const assets = {getAvatarDecorationURL:send,getCollectiblesItemAssetUrl:send,getAvatarURL:send};
  load(assets);
  assert.equal(assets.getAvatarDecorationURL(),null);
  assert.equal(assets.getCollectiblesItemAssetUrl(),null);
  assert.equal(assets.getAvatarURL(),"sent");
});

test("quest action rejects enrollment locally and unrelated actions still run", async () => {
  const load = boot();
  let calls = 0;
  const actions = {QuestEnrollmentResultType:{UNKNOWN_ERROR:"unknown_error"},
    enrollInQuest(){calls++;}, sendHeartbeat(){calls++;}};
  load(actions);
  assert.equal((await actions.enrollInQuest("example")).type,"unknown_error");
  assert.equal(calls,0);
  actions.sendHeartbeat();
  assert.equal(calls,1);
});

test("profile pager is Main only without changing other measured lists", () => {
  const load = boot();
  const tabs = {useMeasuredTabItems: items => items};
  const items = ["Main","Activity","Wishlist"];
  const profile = {default:function YouScreenUserProfileContent(){
    return element("page", {items:tabs.useMeasuredTabItems(items)});
  }};
  load(tabs);
  load(profile);
  assert.equal(profile.default().props.items.join(), "Main");
  assert.equal(tabs.useMeasuredTabItems(items),items);
});

test("DM FastestList gets one keyed element and the card setting stays local", () => {
  const load = boot();
  const cards = {useSetting: () => false, getSetting: () => false};
  load({HappeningNowCardsDisabled: cards});
  assert.equal(cards.useSetting(),true);
  assert.equal(cards.getSetting(),false);
  const marker = Symbol("React element");
  const jsx = (type, props, key) => ({type, props, key, $$typeof:marker});
  const runtime = {jsx,jsxs:jsx};
  load(runtime);
  function fastestListChildJSX(row) {
    if (row?.$$typeof !== marker) throw Error("Must return a single child element.");
    return row;
  }
  const row = fastestListChildJSX(runtime.jsx({type:function MessagesItemHappeningNow(){}}, {}, "cards"));
  assert.equal(row.key,"cards");
  assert.equal(row.type(),null);
  function PrivateChannelItemInner() {}
  assert.equal(fastestListChildJSX(runtime.jsx(PrivateChannelItemInner, {})).type,PrivateChannelItemInner);
});

test("boost goal and guild feed removed before channel list measurement", () => {
  const rows = Object.freeze(["guild-premium-progress-bar","guild-boosts","@home","browse-channels","favorites","mod"]);
  const guild = {default:function useGuildActionRows(){return rows;}};
  boot()(guild);
  assert.deepEqual(guild.default(),["browse-channels","favorites","mod"]);
  assert.equal(rows.length,6);
});

test("collectible purchases can map an empty body while categories stay wrapped", async () => {
  const g = {fetch(){throw Error("unexpected network");}};
  boot(g);
  const purchases = await (await g.fetch("/users/@me/collectibles-purchases?country=GB")).json();
  assert.equal(purchases.map(x=>x).length,0);
  assert.equal((await (await g.fetch("/collectibles-categories/v2")).json()).categories.length,0);
});

test("profile overflow preserves safety actions and ordinary context menus", () => {
  const load = boot();
  const groups = [[{label:"Copy User Info"},{label:"Apps"}],[{label:"Ignore"}],[{label:"Block"},{label:"Report User Profile"}]];
  const menu = element("View",{children:element("ContextMenu",{items:groups})});
  const profile = {default:function UserProfileOverflowMenu(){return menu;}};
  load(profile);
  const result = profile.default().props.children.props.items;
  assert.equal(result.flat().map(x=>x.label).join(","),"Copy User Info,Ignore,Block,Report User Profile");
  assert.equal(groups[0].length,2);
  const keyboard = {useIsAppLauncherEnabled:()=>true,getIsAppLauncherEnabled:()=>true, getMediaKeyboardDefault:()=>"photos"};
  load(keyboard);
  assert.equal(keyboard.useIsAppLauncherEnabled(),false);
  assert.equal(keyboard.getIsAppLauncherEnabled(),false);
  assert.equal(keyboard.getMediaKeyboardDefault(),"photos");
});

test("other profiles keep Main and remove activity tabs", () => {
  const load = boot();
  const tabs = {useMeasuredTabItems: items => items};
  load(tabs);
  const profile = {default:{type:function UserProfileContent(){
    return element("profile",{children:[element(function Tabs(){},{}),element("pager",{items:tabs.useMeasuredTabItems(["Main","Activity"])})]});
  }}};
  load(profile);
  const children = profile.default.type().props.children;
  assert.equal(children.length,1);
  assert.equal(children[0].props.items.join(),"Main");
});

test("support section becomes About and hides the removed rows", () => {
  const renderer = {toSettingListItems:list=>list.sections,getSettingListSearchResultItems:()=>[{setting:"SUPPORT"},{setting:"ACKNOWLEDGEMENTS"}]};
  boot()(renderer);
  const sections = renderer.toSettingListItems({sections:[{label:"Feedback & Support",settings:["WEB_BROWSER","TYPING_INDICATOR","SUPPORT","UPLOAD_DEBUG_LOGS","ACKNOWLEDGEMENTS","SEND_FEEDBACK","DISCORD_FEED"]}]});
  assert.equal(sections[0].label,"About");
  assert.equal(sections[0].settings.join(),"SUPPORT");
  assert.equal(renderer.getSettingListSearchResultItems().length,0);
});

test("Manage Nitro and plan selection stay out of both Settings search paths", () => {
  const account = {setting:"ACCOUNT"};
  const results = () => [{setting:"PREMIUM_MANAGE_PLAN"}, account, {setting:"PREMIUM_PLAN_SELECT"}, {setting:"NITRO_HOME"}];
  const search = {getSettingListSearchResultItems:results, getScoredSettingListSearchResultItems:results};
  boot()(search);
  for (const getResults of Object.values(search)) {
    const rows = getResults();
    assert.equal(rows.length, 1);
    assert.equal(rows[0], account);
  }
});

test("Servers drawer retains the original create and join actions", () => {
  const runtime = {jsx:element, jsxs:element};
  boot()(runtime);
  function GuildUpsellList() {}
  const buttons = element("group", {children:["Create","Join"]});
  const subheader = element("view", {children:["title","description","templates",buttons,"communities"]});
  assert.equal(runtime.jsx(GuildUpsellList,{suggestedGuilds:[1],subheader}), buttons);
  assert.equal(runtime.jsx(GuildUpsellList,{suggestedGuilds:[1]}).type,GuildUpsellList);
});

test("creation uses Discord's skip callback and restores formatting", () => {
  const load = boot();
  let ref = {current:false};
  load({useEffect:fn => fn(),useRef:()=>ref,createElement:element,useState(){}});
  const format = () => "prompt";
  const intl = {format};
  load({intl,t:{}});
  let skipped = 0;
  const screen = {default:function CreationIntent(){
    return intl.format("question",{onSkip(){skipped++;}});
  }};
  load(screen);
  const step = screen.default({guildTemplate:{}});
  assert.equal(intl.format,format);
  step.type(step.props);
  const rerender = screen.default({guildTemplate:{}});
  assert.notEqual(step.props.onClose,rerender.props.onClose);
  rerender.type(rerender.props);
  assert.equal(skipped,1);
  // A new server creation must still be able to advance.
  ref = {current:false};
  const next = screen.default({guildTemplate:{}});
  next.type(next.props);
  assert.equal(skipped,2);
});

test("privacy only revokes enabled account choices after consent load", async () => {
  const load = boot();
  const writes = [];
  let notify;
  const store = {fetchedConsents:false, addChangeListener(fn){notify=fn;},
    hasConsented:id => id === "personalization"};
  load({default:store});
  load({fetchConsents(){},setConsents:(grant,revoke)=>writes.push([grant.join(),revoke.join()])});
  for (const key of ["DropsOptedOut","Quests3PDataOptedOut","PinotMemberOptedOut","Unrelated"]) {
    load({[key]:{getSetting:()=>key==="DropsOptedOut",updateSetting:v=>writes.push([key,v])}});
  }
  await Promise.resolve();
  assert.equal(writes.length,0);
  store.fetchedConsents=true;
  notify();
  await Promise.resolve();
  notify();
  await Promise.resolve();
  assert.deepEqual(writes,[["","personalization"],["Quests3PDataOptedOut",true],["PinotMemberOptedOut",true]]);
});

test("only the collectibles purchase warning sees an absent error", () => {
  const load = boot();
  const calls = [];
  const purchases = {default:function useCollectiblesPurchasesLoadFailedToast(error){calls.push(error);}};
  const profile = {default:function useProfileSaveFailedToast(error){calls.push(error);}};
  load(purchases);
  load(profile);
  const failure = new Error("failed");
  purchases.default(null);
  purchases.default(failure);
  profile.default(failure);
  assert.deepEqual(calls,[null,null,failure]);
});

test("Google and third-party tracker hosts plus Nitro marketing endpoints are blocked", async () => {
  const g = { fetch: () => "sent" };
  vm.runInNewContext(source, g);
  for (const url of [
    "https://www.google-analytics.com/g/collect?v=2",
    "https://analytics.google.com/g/collect",
    "https://www.googletagmanager.com/gtm.js",
    "https://app-measurement.com/a",
    "https://stats.g.doubleclick.net/r/collect",
    "https://inapps.appsflyersdk.com/api/v6.0/androidevent",
    "https://o123.ingest.sentry.io/api/1/envelope/",
    "https://discord.qualtrics.com/jfe/form/SV_123",
    "https://discord.com/api/v10/users/@me/billing/user-trial-offers",
    "https://discord.com/api/v10/billing/user-discount-offers",
    "https://discord.com/api/v10/users/@me/referrals",
    "https://discord.com/api/v10/premium-marketing/hero",
    "https://discord.com/api/v10/guilds/12345/soundboard-sounds",
    "https://discord.com/api/v10/soundboard-default-sounds",
    "https://discord.com/api/v10/embedded-activities",
  ]) {
    assert.equal((await g.fetch(url)).barecordBlocked, true, `expected blocked: ${url}`);
  }
  for (const url of [
    "https://discord.com/api/v10/channels/123/messages",
    "https://discord.com/api/v10/auth/login",
    "https://cdn.discordapp.com/avatars/1/abc.png",
  ]) {
    assert.equal(g.fetch(url), "sent", `expected allowed: ${url}`);
  }
});

test("extra Nitro upsells, Super Reactions, surveys, offer hooks, and theme_colors are stripped", () => {
  const load = boot();
  const runtime = { jsx: element, jsxs: element };
  load(runtime);
  for (const component of [
    function EmojiPickerNitroUpsell() {},
    function SuperReactionUpsell() {},
    function PremiumGroupInviteBanner() {},
    function CustomNitroUpsellBanner() {},
    function QualtricsSurveyCard() {},
    function GiftNitroBanner() {},
  ]) {
    const hidden = runtime.jsx(component, {});
    assert.equal(hidden.type(), null, `expected hidden: ${component.name}`);
  }
  // Legitimate chat/profile primitives must stay untouched.
  for (const component of [function MessageRow() {}, function ChannelList() {}]) {
    assert.equal(runtime.jsx(component, {}).type, component);
  }
  const offers = {
    useIsNitroUpsellEnabled: () => true,
    useShowPremiumUpsell: () => true,
    useUserTrialOffer: () => ({ id: "trial" }),
    useOutboundPromotions: () => [{ id: "promo" }],
  };
  load(offers);
  assert.equal(offers.useIsNitroUpsellEnabled(), false);
  assert.equal(offers.useShowPremiumUpsell(), false);
  assert.equal(offers.useUserTrialOffer(), null);
  assert.deepEqual([...offers.useOutboundPromotions()], []);

  const menu = {
    default: function LongPressMessageActionSheet() {
      return element("group", {
        children: ["Add Super Reaction", "Copy Text"].map(label => element("row", { label })),
      });
    },
  };
  load(menu);
  assert.deepEqual(menu.default().props.children.map(r => r.props.label), ["Copy Text"]);

  const user = { theme_colors: [1, 2], profile_theme: { primary: 1 }, primary_guild: { tag: "CLAN" }, theme: { dark: true } };
  const store = { getUser: () => user, getCurrentUser: () => user };
  load(store);
  assert.deepEqual(store.getUser(), { theme_colors: [1, 2], profile_theme: { primary: 1 }, primary_guild: null, theme: { dark: true } });
});

test("emoji picker hides unusable custom emojis for free users and preserves all Nitro Basic & full Nitro entitlements", () => {
  const load = boot();
  const runtime = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
  };
  load(runtime);

  let currentUser = { id: "u1", premiumType: 0 };
  const userStore = {
    getCurrentUser: () => currentUser,
    getUser: () => currentUser,
  };
  load(userStore);

  const canUseExternal = (ch) => ch?.allowExternal !== false;
  const emojiUtils = {
    default: {
      getEmojiUnavailableReason({ emoji, channel, guildId }) {
        if (!emoji?.id) return null; // Unicode
        const gid = guildId ?? channel?.guild_id ?? null;
        const internal = gid != null && emoji.guildId === gid;
        if (emoji.available === false) return 3; // GUILD_SUBSCRIPTION_UNAVAILABLE
        if (!internal && !canUseExternal(channel)) return 1; // DISALLOW_EXTERNAL
        const hasNitro = (currentUser.premiumType ?? 0) > 0; // Nitro Classic (1), Full Nitro (2), Nitro Basic (3)
        if (!internal && !hasNitro) return 4; // PREMIUM_LOCKED
        if (emoji.animated && !hasNitro) return 4; // PREMIUM_LOCKED
        return null;
      },
      getEmojiUnavailableReasons({ categoryEmojis, channel, guildId, intention }) {
        const emojisDisabled = new Set();
        const emojisUnfiltered = [];
        let emojisPremiumLockedCount = 0;
        let emojiNitroLocked = false;
        for (const emoji of categoryEmojis) {
          const r = this.getEmojiUnavailableReason({ emoji, channel, guildId, intention });
          if (r == null) { emojisUnfiltered.push(emoji); continue; }
          if (r !== 1) emojisUnfiltered.push(emoji);
          if (r === 4 || r === 3) {
            emojisDisabled.add(emoji.id);
            if (r === 4) { emojiNitroLocked = true; emojisPremiumLockedCount++; }
          }
        }
        return { emojisDisabled, emojisUnfiltered, emojisPremiumLockedCount, emojiNitroLocked };
      },
      isEmojiFiltered(opts) {
        return this.getEmojiUnavailableReason(opts) === 1;
      },
      isEmojiPremiumLocked(opts) {
        return this.getEmojiUnavailableReason(opts) === 4;
      },
      isEmojiCategoryNitroLocked({ categoryEmojis, channel, guildId, intention }) {
        return categoryEmojis.length > 0 && categoryEmojis.every(
          e => this.getEmojiUnavailableReason({ emoji: e, channel, guildId, intention }) === 4
        );
      },
    },
  };
  load(emojiUtils);

  const emojiStore = {
    searchWithoutFetchingLatest({ channel, intention }) {
      const all = [unicodeSmile, guildAStatic, guildAAnim, guildBStatic, guildBAnim];
      const unlocked = [];
      const locked = [];
      for (const e of all) {
        const r = emojiUtils.default.getEmojiUnavailableReason({ emoji: e, channel, intention });
        if (r == null) unlocked.push(e);
        else if (r === 4) locked.push(e);
      }
      return { unlocked, locked };
    },
  };
  load(emojiStore);

  const unicodeSmile = { name: "smile", surrogates: "😄" };
  const guildAStatic = { id: "e1", name: "a_static", guildId: "guildA", animated: false };
  const guildAAnim = { id: "e2", name: "a_anim", guildId: "guildA", animated: true };
  const guildBStatic = { id: "e3", name: "mee6_1", guildId: "guildB", animated: false };
  const guildBAnim = { id: "e4", name: "mee6_anim", guildId: "guildB", animated: true };

  const dmChannel = { id: "dm1", guild_id: null, allowExternal: true };
  const guildAChannel = { id: "c1", guild_id: "guildA", allowExternal: true };
  const restrictedChannel = { id: "c2", guild_id: "guildA", allowExternal: false };

  // 1. FREE ACCOUNT in DM: only Unicode usable; MEE6 server completely removed; no Nitro spoofing
  currentUser = { id: "u1", premiumType: 0 };
  assert.equal(currentUser.premiumType, 0);
  assert.equal(emojiUtils.default.isEmojiPremiumLocked({ emoji: guildBStatic, channel: dmChannel }), true);
  assert.equal(emojiUtils.default.isEmojiFiltered({ emoji: guildBStatic, channel: dmChannel }), true);
  assert.equal(emojiUtils.default.isEmojiFiltered({ emoji: unicodeSmile, channel: dmChannel }), false);
  const dmReasons = emojiUtils.default.getEmojiUnavailableReasons({
    categoryEmojis: [guildBStatic, guildBAnim], channel: dmChannel, intention: 3,
  });
  assert.deepEqual([...dmReasons.emojisUnfiltered], []);
  assert.equal(dmReasons.emojiNitroLocked, false);
  assert.equal(dmReasons.emojisPremiumLockedCount, 0);
  assert.equal(emojiUtils.default.isEmojiCategoryNitroLocked({
    categoryEmojis: [guildBStatic], channel: dmChannel, intention: 3,
  }), false);

  // Search & autocomplete for Free in DM: zero locked results, only usable emojis
  const dmSearch = emojiStore.searchWithoutFetchingLatest({ channel: dmChannel, intention: 3 });
  assert.deepEqual([...dmSearch.unlocked].map(e => e.name), ["smile"]);
  assert.deepEqual([...dmSearch.locked], []);

  // 2. FREE ACCOUNT in Guild A: keeps Guild A static, hides Guild A animated & Guild B
  const guildASearch = emojiStore.searchWithoutFetchingLatest({ channel: guildAChannel, intention: 3 });
  assert.deepEqual([...guildASearch.unlocked].map(e => e.name), ["smile", "a_static"]);
  assert.deepEqual([...guildASearch.locked], []);

  // EmojiPickerList & CategoryBar drop empty locked server categories (MEE6) and clear locked flags
  let capturedPickerProps = null;
  const EmojiPickerList = (props) => { capturedPickerProps = props; return { type: "list", props }; };
  const pickerMod = { default: { type: EmojiPickerList } };
  load(pickerMod);

  const makeCategories = () => [
    { id: "recent", type: "RECENT", name: "Frequently Used", emojis: [unicodeSmile, guildBStatic], emojisDisabled: new Set(["e3"]), isNitroLocked: false },
    { id: "guildA", type: "GUILD", name: "Guild A", emojis: [guildAStatic, guildAAnim], emojisDisabled: new Set(["e2"]), isNitroLocked: false },
    { id: "guildB", type: "GUILD", name: "MEE6 Support", emojis: [guildBStatic, guildBAnim], emojisDisabled: new Set(["e3", "e4"]), isNitroLocked: true },
    { id: "unicode", type: "UNICODE", name: "People", isNitroLocked: false },
  ];

  // Free in DM -> guildA & guildB dropped completely; recent keeps only unicodeSmile
  pickerMod.default.type({ categories: makeCategories(), channel: dmChannel, emojiPickerIntention: 3, showLockedDivider: true, showNitroUpsell: true });
  assert.deepEqual([...capturedPickerProps.categories].map(c => c.id), ["recent", "unicode"]);
  assert.deepEqual([...capturedPickerProps.categories[0].emojis].map(e => e.name), ["smile"]);
  assert.equal(capturedPickerProps.showLockedDivider, false);
  assert.equal(capturedPickerProps.showNitroUpsell, false);

  // Switch to Guild A (still Free) -> guildA kept with static emoji only, guildB dropped
  pickerMod.default.type({ categories: makeCategories(), channel: guildAChannel, emojiPickerIntention: 3 });
  assert.deepEqual([...capturedPickerProps.categories].map(c => c.id), ["recent", "guildA", "unicode"]);
  assert.deepEqual([...capturedPickerProps.categories[1].emojis].map(e => e.name), ["a_static"]);
  assert.equal(capturedPickerProps.categories[1].isNitroLocked, false);

  // 3. NITRO BASIC (premiumType = 3) in DM -> ALL standard, custom, animated, cross-server emojis preserved!
  currentUser = { id: "u2", premiumType: 3 };
  assert.equal(userStore.getCurrentUser().premiumType, 3);
  const basicSearch = emojiStore.searchWithoutFetchingLatest({ channel: dmChannel, intention: 3 });
  assert.deepEqual([...basicSearch.unlocked].map(e => e.name), ["smile", "a_static", "a_anim", "mee6_1", "mee6_anim"]);
  const basicCategories = [
    { id: "recent", type: "RECENT", name: "Frequently Used", emojis: [unicodeSmile, guildBStatic], emojisDisabled: new Set(), isNitroLocked: false },
    { id: "guildA", type: "GUILD", name: "Guild A", emojis: [guildAStatic, guildAAnim], emojisDisabled: new Set(), isNitroLocked: false },
    { id: "guildB", type: "GUILD", name: "MEE6 Support", emojis: [guildBStatic, guildBAnim], emojisDisabled: new Set(), isNitroLocked: false },
    { id: "unicode", type: "UNICODE", name: "People", isNitroLocked: false },
  ];
  pickerMod.default.type({ categories: basicCategories, channel: dmChannel, emojiPickerIntention: 3 });
  assert.deepEqual([...capturedPickerProps.categories].map(c => c.id), ["recent", "guildA", "guildB", "unicode"]);
  assert.deepEqual([...capturedPickerProps.categories[2].emojis].map(e => e.name), ["mee6_1", "mee6_anim"]);

  // 4. FULL NITRO (premiumType = 2) in Guild A with USE_EXTERNAL_EMOJIS denied -> respects Discord's channel permission check!
  currentUser = { id: "u3", premiumType: 2 };
  const restrictedSearch = emojiStore.searchWithoutFetchingLatest({ channel: restrictedChannel, intention: 3 });
  assert.deepEqual([...restrictedSearch.unlocked].map(e => e.name), ["smile", "a_static", "a_anim"]);

  // Nitro subscriber keeps Add Super Reaction in message menu; Free account hides it
  const menu = {
    default: function LongPressMessageActionSheet() {
      return element("group", {
        children: ["Add Super Reaction", "Bookmark Message", "Create Reminder", "Copy Text"].map(label => element("row", { label })),
      });
    },
  };
  load(menu);
  assert.deepEqual(menu.default().props.children.map(r => r.props.label), ["Add Super Reaction", "Copy Text"]);
  currentUser = { id: "u1", premiumType: 0 };
  assert.deepEqual(menu.default().props.children.map(r => r.props.label), ["Copy Text"]);

  // Inline Nitro banners and purple dividers render null via a valid React element
  for (const comp of [
    function EmojiPickerNitroBanner() {},
    function EmojiPickerLockedDivider() {},
    function PremiumUpsellSectionDivider() {},
    function PremiumUpsellGradientBackground() {},
  ]) {
    assert.equal(runtime.jsx(comp, {}).type(), null, `expected removed: ${comp.name}`);
  }
  assert.equal(runtime.jsx(function Banner() {}, { title: "Unlock every emoji with Nitro" }).type(), null);
  // Already-mounted modal/sheet content must NOT be replaced with HiddenRow (prevents invisible touch-blocking backdrop)
  const mountedModal = function PremiumUpsellModal() {};
  assert.equal(runtime.jsx(mountedModal, {}).type, mountedModal);

  let openedSheet = null;
  const sheetMgr = { openLazy: (_loader, key) => { openedSheet = key; } };
  load(sheetMgr);
  sheetMgr.openLazy(() => {}, "emoji-upsell-sheet");
  assert.equal(openedSheet, null);
  sheetMgr.openLazy(() => {}, "user-profile-sheet");
  assert.equal(openedSheet, "user-profile-sheet");
});

test("notifications bookmarks/reminders, Add Friends, onboarding skip, empty messages, and VC soundboard/activities", () => {
  const load = boot();
  const effects = [];
  const React = {
    useRef: (initial) => ({ current: initial }),
    useEffect: (fn) => effects.push(fn),
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  };
  const runtime = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
  };
  load(React);
  load(runtime);

  // 1. Notifications tab header buttons & overflow sheet remove Bookmarks & Reminders
  const notifFlags = {
    useIsForLaterEnabled: () => true,
    useIsBookmarksEnabled: () => true,
    useIsRemindersEnabled: () => true,
    useForLaterExperiment: () => ({ enabled: true, variant: 1 }),
  };
  load(notifFlags);
  assert.equal(notifFlags.useIsForLaterEnabled(), false);
  assert.equal(notifFlags.useIsBookmarksEnabled(), false);
  assert.equal(notifFlags.useIsRemindersEnabled(), false);
  assert.equal(notifFlags.useForLaterExperiment().enabled, false);

  const notifHeader = {
    default: function NotificationCenterHeader() {
      return element("row", {
        children: [
          element("IconButton", { accessibilityLabel: "Bookmarks", icon: "BookmarkIcon" }),
          element("IconButton", { accessibilityLabel: "Reminders", icon: "ClockIcon" }),
          element("IconButton", { accessibilityLabel: "More options", icon: "MoreHorizontalIcon" }),
        ],
      });
    },
  };
  load(notifHeader);
  assert.deepEqual(
    notifHeader.default().props.children.map(c => c.props.accessibilityLabel),
    ["More options"],
  );

  const notifSheet = {
    default: function NotificationsActionSheet() {
      return element("sheet", {
        children: [
          element("row", { label: "Show Role Mentions" }),
          element("row", { label: "Show Indirect Mentions" }),
          element("row", { label: "Bookmarks" }),
          element("row", { label: "Reminders" }),
          element("row", { label: "Scheduled Messages" }),
          element("row", { label: "Notification Settings" }),
        ],
      });
    },
  };
  load(notifSheet);
  assert.deepEqual(
    notifSheet.default().props.children.map(c => c.props.label),
    ["Show Role Mentions", "Show Indirect Mentions", "Scheduled Messages", "Notification Settings"],
  );

  // 2. Add Friends: remove Find Your Friends card & per-app share shortcuts; keep Share Invite, Copy Link, QR Code, Add by Username
  const addFriends = {
    default: function AddFriendsScreen() {
      return element("screen", {
        children: [
          element("row", {
            children: ["Share Invite", "Copy Link", "QR Code", "Messages", "Email", "Messenger", "Telegram"].map(
              label => element("btn", { label })
            ),
          }),
          element("row", { label: "Add by Username" }),
          element("card", {
            children: [
              element("text", { children: "Find Your Friends" }),
              element("text", { children: "Sync your phone contacts to find people you know on Discord." }),
              element("btn", { label: "Find Friends" }),
            ],
          }),
        ],
      });
    },
  };
  load(addFriends);
  const afTree = addFriends.default();
  assert.equal(afTree.props.children.length, 2);
  assert.deepEqual(afTree.props.children[0].props.children.map(b => b.props.label), ["Share Invite", "Copy Link", "QR Code"]);
  assert.equal(afTree.props.children[1].props.label, "Add by Username");

  // 3. Account Onboarding: auto-skip Discoverability & Profile Picture via Skip only; suppress Skip confirmation dialog; keep Login/Verify untouched
  let discoverabilitySkipped = 0;
  let discoverabilityAllowed = 0;
  const discoverability = {
    default: function NUFDiscoverability({ navigation }) {
      navigation?.setOptions({
        headerRight: () => element("btn", { label: "Skip", onPress: () => { discoverabilitySkipped++; } }),
      });
      return element("screen", {
        children: [
          element("text", { children: "Help your friends find you" }),
          element("btn", { label: "Allow People to Find Me", onPress: () => { discoverabilityAllowed++; } }),
        ],
      });
    },
  };
  load(discoverability);
  effects.length = 0;
  const nav = { setOptions: () => {} };
  const skipEl = discoverability.default({ navigation: nav });
  assert.equal(skipEl.type(skipEl.props), null);
  effects.forEach(fn => fn());
  assert.equal(discoverabilitySkipped, 1);
  assert.equal(discoverabilityAllowed, 0);

  let avatarSkipped = 0;
  let avatarAdded = 0;
  let alertOpened = false;
  const alerts = {
    openAlert: () => { alertOpened = true; },
  };
  load(alerts);
  alerts.openAlert("skip-avatar", element("AlertModal", {
    title: "Skip uploading a picture?",
    actions: [
      { text: "Skip for now", onPress: () => { avatarSkipped++; } },
      { text: "Add profile picture", onPress: () => { avatarAdded++; } },
    ],
  }));
  assert.equal(avatarSkipped, 1);
  assert.equal(avatarAdded, 0);
  assert.equal(alertOpened, false);

  // Required verification / login screens are never skipped
  const verify = {
    default: function PhoneVerification() {
      return element("screen", { children: [element("text", { children: "Verify your phone" })] });
    },
  };
  load(verify);
  assert.equal(verify.default().type, "screen");

  // 4. Empty Messages screen: replace "DMs with superpowers" promo + strip duplicate Add Friends button
  const emptyPropEl = runtime.jsx(function EmptyState() {}, {
    title: "DMs with superpowers",
    description: "Invite your friends to play games, listen to music together and more.",
    image: { uri: "boombox.png" },
    button: element("btn", { text: "Add Friends" }),
  });
  assert.equal(emptyPropEl.props.title, "No messages yet");
  assert.equal(emptyPropEl.props.description, "Start a conversation above.");
  assert.equal(emptyPropEl.props.image, undefined);
  assert.equal(emptyPropEl.props.button, undefined);

  const emptyDm = {
    default: function DirectMessagesEmptyState() {
      return element("view", {
        children: [
          element(function Image() {}, { source: 1 }),
          element("text", { children: "DMs with superpowers" }),
          element("text", { children: "Invite your friends to play games, listen to music together and more." }),
          element(function Button() {}, { text: "Add Friends", onPress: () => {} }),
        ],
      });
    },
  };
  load(emptyDm);
  const cleanedEmpty = emptyDm.default();
  assert.deepEqual(cleanedEmpty.props.children.map(c => c.props.children), [
    "No messages yet",
    "Start a conversation above.",
  ]);

  // 5. Voice Channel Soundboard & Activities removed; core VC controls preserved
  const vcFlags = {
    useIsSoundboardEnabled: () => true,
    useIsEmbeddedActivitiesEnabled: () => true,
    useShowActivitiesButton: () => true,
  };
  load(vcFlags);
  assert.equal(vcFlags.useIsSoundboardEnabled(), false);
  assert.equal(vcFlags.useIsEmbeddedActivitiesEnabled(), false);
  assert.equal(vcFlags.useShowActivitiesButton(), false);

  const soundboardConfigMod = {
    default: function useSoundboardConfig() {
      return { visible: true, disabled: false, handlePress: () => {} };
    },
  };
  load(soundboardConfigMod);
  assert.equal(soundboardConfigMod.default().visible, false);
  assert.equal(soundboardConfigMod.default().disabled, true);

  const vcButtonsMod = {
    DeafenSwitch: () => "deafen",
    AudioRouteButton: () => "audio",
    ChatButton: () => "chat",
    ScreenshareButton: () => "screenshare",
    SoundboardButton: () => "soundboard",
    ActivitiesButton: () => "activities",
    LeaveActivitiesButton: () => "leave-activities",
  };
  load(vcButtonsMod);
  assert.equal(vcButtonsMod.DeafenSwitch(), "deafen");
  assert.equal(vcButtonsMod.AudioRouteButton(), "audio");
  assert.equal(vcButtonsMod.ChatButton(), "chat");
  assert.equal(vcButtonsMod.ScreenshareButton(), "screenshare");
  assert.equal(vcButtonsMod.SoundboardButton(), null);
  assert.equal(vcButtonsMod.ActivitiesButton(), null);
  assert.equal(vcButtonsMod.LeaveActivitiesButton(), null);
  assert.equal(runtime.jsx(function SoundboardButton() {}, {}).type(), null);
  assert.equal(runtime.jsx(function VoicePanelControlsAppLauncher() {}, {}).type(), null);
});

test("server providers, non-emoji guild categories, and channels named bookmarks/reminders stay intact", () => {
  const load = boot();
  const runtime = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
  };
  load(runtime);

  // Providers/Contexts wrapping server content must NEVER be swallowed by slop regexes
  for (const Provider of [
    function GuildPowerupsProvider() {},
    function GuildPowerupsContextProvider() {},
    function QuestDockVisibilityProvider() {},
    function OrbWalletProvider() {},
    function PremiumMarketingProvider() {},
    function ReferralProgramWrapper() {},
  ]) {
    const child = element("GuildChannelList", {});
    const el = runtime.jsx(Provider, { guildId: "123", children: child });
    assert.equal(el.type, Provider, `provider must not be hidden: ${Provider.name}`);
    assert.equal(el.props.children, child);
  }

  // Non-emoji guild channel categories must NOT be touched by emoji.ts
  const guildCats = [{ id: "cat1", type: "GUILD", data: [{ id: "ch1", name: "general" }] }];
  const chList = runtime.jsx(function GuildChannelList() {}, { categories: guildCats });
  assert.equal(chList.props.categories, guildCats);
  assert.equal(chList.props.categories[0].data.length, 1);

  // Server channel rows named #bookmarks or #reminders must NOT be hidden
  const bookmarkChannel = runtime.jsx(function ChannelRow() {}, { label: "bookmarks", guildId: "123" });
  assert.equal(bookmarkChannel.type.name, "ChannelRow");
  const reminderChannel = runtime.jsx(function ChannelRow() {}, { label: "reminders", channel: { id: "ch2" } });
  assert.equal(reminderChannel.type.name, "ChannelRow");
});

test("VC ES6 class constructors never crash and Sticker Picker hides Nitro-locked stickers for free users while preserving Nitro Basic & full Nitro", () => {
  const load = boot();

  // 1. ES6 class constructors in VoicePanel must be constructible with `new` (no "Class constructor invoked without new")
  class VoicePanelCardLayoutManager {
    constructor(channelId) { this.channelId = channelId; }
  }
  const vpClassMod = { default: VoicePanelCardLayoutManager };
  load(vpClassMod);
  const inst = new vpClassMod.default("vc-1");
  assert.equal(inst.channelId, "vc-1");

  // 2. Sticker Picker & Search filtering using Discord's native StickerSendability
  let currentUser = { id: "u1", premiumType: 0 };
  load({ getCurrentUser: () => currentUser, getUser: () => currentUser });

  const SENDABLE = 0, SENDABLE_WITH_PREMIUM = 1;
  const sendabilityMod = {
    StickerSendability: { SENDABLE, SENDABLE_WITH_PREMIUM, NONSENDABLE: 2, SENDABLE_WITH_BOOSTED_GUILD: 3 },
    getStickerSendability(sticker, user, channel) {
      const hasNitro = (user?.premiumType ?? 0) > 0;
      if (sticker.pack_id) return sticker.freePack || hasNitro ? SENDABLE : SENDABLE_WITH_PREMIUM;
      if (sticker.guild_id) return sticker.guild_id === channel?.guild_id || hasNitro ? SENDABLE : SENDABLE_WITH_PREMIUM;
      return 2;
    },
    isSendableSticker(sticker, user, channel) {
      return this.getStickerSendability(sticker, user, channel) === SENDABLE;
    },
  };
  load(sendabilityMod);

  const mee6Sticker = { id: "s1", name: "mee6_wave", guild_id: "mee6", available: true };
  const guildASticker = { id: "s2", name: "guildA_hi", guild_id: "guildA", available: true };
  const nitroPackSticker = { id: "s3", name: "mallow_hi", pack_id: "mallow", freePack: false };
  const freePackSticker = { id: "s4", name: "wumpus_wave", pack_id: "starter", freePack: true };

  const stickerHooks = {
    useStickerCategories: () => [
      { id: "mee6", type: "GUILD", name: "MEE6 Support", stickers: [mee6Sticker], isNitroLocked: true },
      { id: "guildA", type: "GUILD", name: "Guild A", stickers: [guildASticker], isNitroLocked: false },
      { id: "mallow", type: "PACK", name: "Mallow The Rascal", stickers: [nitroPackSticker], isNitroLocked: true },
      { id: "starter", type: "PACK", name: "Wumpus Starter", stickers: [freePackSticker], isNitroLocked: false },
      { id: "upsell", type: "EMPTY_GUILD_UPSELL", name: "Boost", stickers: [] },
    ],
  };
  load(stickerHooks);

  const dmChannel = { id: "dm1", guild_id: null };
  const guildAChannel = { id: "c1", guild_id: "guildA" };

  // Free user in DM: only free starter pack remains; MEE6 & Mallow The Rascal completely gone!
  assert.deepEqual([...stickerHooks.useStickerCategories(dmChannel)].map(c => c.id), ["starter"]);

  // Free user in Guild A: Guild A's own stickers + free starter pack remain; MEE6 & Mallow gone!
  assert.deepEqual([...stickerHooks.useStickerCategories(guildAChannel)].map(c => c.id), ["guildA", "starter"]);

  // Nitro Basic (premiumType=3) in DM: ALL sticker packs & cross-server stickers preserved!
  currentUser = { id: "u2", premiumType: 3 };
  assert.deepEqual([...stickerHooks.useStickerCategories(dmChannel)].map(c => c.id), ["mee6", "guildA", "mallow", "starter"]);

  // Full Nitro (premiumType=2) in DM: ALL sticker packs & cross-server stickers preserved!
  currentUser = { id: "u3", premiumType: 2 };
  assert.deepEqual([...stickerHooks.useStickerCategories(dmChannel)].map(c => c.id), ["mee6", "guildA", "mallow", "starter"]);

  // Sticker search filters locked stickers for free users and preserves all for Nitro
  let capturedListOpts = null;
  const listDataMod = {
    default: function useStickerPickerListData(opts) { capturedListOpts = opts; return {}; },
  };
  load(listDataMod);
  currentUser = { id: "u1", premiumType: 0 };
  listDataMod.default({
    channel: dmChannel,
    searchResults: { rest: [freePackSticker, nitroPackSticker], nitroLocked: [mee6Sticker] },
  });
  assert.deepEqual([...capturedListOpts.searchResults.rest].map(s => s.name), ["wumpus_wave"]);
  assert.deepEqual([...capturedListOpts.searchResults.nitroLocked], []);

  // Nitro upsell modal/sheet openers are suppressed before any backdrop mounts
  let modalOpened = 0;
  const premiumModalMod = { default: function openPremiumModal() { modalOpened++; } };
  load(premiumModalMod);
  premiumModalMod.default({ upsellType: "STICKER" });
  assert.equal(modalOpened, 0);

  let packSheetOpened = 0;
  const packSheetMod = { default: function openStickerPackDetailActionSheet() { packSheetOpened++; } };
  load(packSheetMod);
  currentUser = { id: "u1", premiumType: 0 };
  packSheetMod.default({ stickerPack: { id: "mallow" } });
  assert.equal(packSheetOpened, 0);
  currentUser = { id: "u3", premiumType: 2 };
  packSheetMod.default({ stickerPack: { id: "mallow" } });
  assert.equal(packSheetOpened, 1);
});




