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
  assert.equal(ids.join(","), "ACCOUNT,SPONSORED_CONTENT,DATA_AND_PRIVACY,ADVANCED,SUPPORT");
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
  let open = false;
  const h = (type, props, ...children) => ({type, props, children});
  load({createElement:h, useMemo(){}, useState:() => [open, v => { open = v; }]});
  load({View:"view", ScrollView:"scroll", Modal:"modal", Pressable:"button", Text:"text"});
  const screen = {default: function SettingsOverviewScreen() { return "original"; }};
  load(screen);
  const wrapped = screen.default();
  assert.equal(wrapped.children[1].children[0], "original");
  const row = wrapped.children[0].type;
  row().children[0].props.onPress();
  const modal = row().children[1];
  assert.equal(modal.type, "modal");
  assert.match(JSON.stringify(modal), /Messages still go to Discord/);
  modal.props.onRequestClose();
  assert.equal(open, false);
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
    assert.equal(runtime.jsx(component, {}), null);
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
  load({useEffect:fn => fn(),createElement:element,useState(){}});
  let closed = 0;
  function GuildInvite() {}
  const props = {closeOnEditInvite:true, onClose(){closed++;}};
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
