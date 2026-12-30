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
  const settings = { getSettingScreens: () => [{key:"PAYMENT_SETTINGS"}, {rows}] };
  boot()(settings);
  const filtered = settings.getSettingScreens();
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
