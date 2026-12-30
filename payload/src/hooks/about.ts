import { onModule, patchAfter } from "../metro.ts";
import { BROWN, TAN } from "./accent.ts";

const sections = [
  ["About Barecord", "A quieter Discord for Android. Barecord trims promotions, cosmetic extras and crowded menus so conversations stay in focus."],
  ["Privacy", "Messages still go to Discord. Barecord filters selected requests on this device. Native services and other requests may still send data."],
  ["Build", "Barecord 0.1.2  •  Experimental\nDiscord 359.24 Stable  •  Android"],
  ["Credits", "Created by thsnek. Based on ideas from Revenge and Bunny. Manager based on Revenge Manager (OSL-3.0). Independent of Discord."],
];

export function installAbout() {
  let React: any, native: any;
  const seen = new WeakSet();

  function AboutRow() {
    const [open, setOpen] = React.useState(false);
    const h = React.createElement;
    const { View, Text, Pressable, Modal, ScrollView } = native;
    const close = () => setOpen(false);
    const text = (value: string, style: object = {}) =>
      h(Text, {style: {color: "#f4f4f6", fontSize: 16, ...style}}, value);
    const row = { flexDirection: "row", alignItems: "center", padding: 14 };
    const card = { backgroundColor: "#2c2d32", borderRadius: 12, marginHorizontal: 14, marginTop: 12 };
    const mark = h(View, {style: {backgroundColor: BROWN, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5}},
      text("B", {fontWeight: "800", fontSize: 19}));
    return h(View, null,
      h(Pressable, {accessibilityRole: "button", onPress: () => setOpen(true),
        style: {...card, ...row, marginBottom: 8}},
        mark, text("About Barecord", {flex: 1, marginLeft: 12, fontWeight: "600"}),
        text("›", {color: TAN, fontSize: 26})),
      open && h(Modal, {visible: true, animationType: "slide", onRequestClose: close},
        h(View, {style: {flex: 1, backgroundColor: "#232428"}},
          h(View, {style: {...row, borderBottomWidth: 1, borderBottomColor: "#383940"}},
            h(Pressable, {accessibilityRole: "button", accessibilityLabel: "Back to Settings",
              onPress: close, style: {padding: 10}}, text("‹", {fontSize: 30})),
            text("Barecord", {fontSize: 20, fontWeight: "700", marginLeft: 10})),
          h(ScrollView, {contentContainerStyle: {paddingBottom: 32}},
            ...sections.map(([title, body]) => h(View, {key: title, style: {...card, padding: 18}},
              text(title, {fontWeight: "700", color: TAN, marginBottom: 8}),
              text(body, {lineHeight: 23, color: "#dbdce1"})))))));
  }

  onModule(exports => {
    if (!React && "createElement" in exports && "useState" in exports && "useMemo" in exports)
      React = exports;
    if (!native && ["View","Text","Pressable","Modal","ScrollView"].every(key => key in exports))
      native = exports;
    if (seen.has(exports) || exports.default?.name !== "SettingsOverviewScreen") return;
    patchAfter(exports, "default", (_, screen) => {
      if (!screen || !React || !native || !native.Modal || !native.Pressable || !native.ScrollView) return screen;
      return React.createElement(native.View, {style: {flex: 1}},
        React.createElement(AboutRow), React.createElement(native.View, {style: {flex: 1}}, screen));
    });
    seen.add(exports);
  });
}
