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
    "https://discord.com/api/v10/guilds/12345/powerups",
    "https://discord.com/api/v10/guilds/12345/role-subscriptions",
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
    function CustomNitroUpsellModal() {},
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

  const user = { theme_colors: [1, 2], primary_guild: { tag: "CLAN" }, theme: { dark: true } };
  const store = { getUser: () => user, getCurrentUser: () => user };
  load(store);
  assert.deepEqual(store.getUser(), { theme_colors: null, primary_guild: null, theme: { dark: true } });
});

