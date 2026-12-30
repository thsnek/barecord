import { onModule, patchInstead } from "../metro.ts";

// Reuse the Support slot so the list owns scrolling, measurements, and dividers.
// Render the same TableRow and TableRowGroup that Discord uses for Settings.
export function installAbout() {
  let React: any, native: any, Row: any, Group: any, Info: any;
  const seen = new WeakSet();

  function AboutRow({start, end, settingData}: any) {
    const [open, setOpen] = React.useState(false);
    const h = React.createElement;
    const {View, Modal, Pressable, ScrollView} = native;
    const close = () => setOpen(false);
    const icon = Info ?? settingData?.IconComponent;
    const row = h(Row, {
      start, end, label: "About Barecord", arrow: true,
      icon: icon && Row.Icon ? h(Row.Icon, {IconComponent: icon}) : undefined,
      onPress: () => setOpen(true),
    });
    if (!open) return row;

    const details = [
      ["Barecord 0.1.3", "A quieter Discord for Android by thsnek."],
      ["Discord", "359.24 Stable"],
      ["Privacy", "Messages still go to Discord. Some requests are filtered locally."],
      ["Credits", "Revenge and Bunny • Revenge Manager (OSL-3.0)"],
    ];
    const rows = details.map(([label, subLabel], i) =>
      h(Row, {key: label, label, subLabel, subLabelLineClamp: 4, start: i === 0, end: i === details.length - 1}));
    const group = (...children: any[]) => Group ? h(Group, {hasIcons: false}, ...children) : children;
    return h(React.Fragment, null, row,
      h(Modal, {visible: true, transparent: true, animationType: "fade", onRequestClose: close},
        h(View, {style: {flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)"}},
          h(Pressable, {style: {flex: 1}, onPress: close, accessibilityLabel: "Dismiss"}),
          h(ScrollView, {style: {maxHeight: "80%", flexGrow: 0}, contentContainerStyle: {padding: 16, paddingBottom: 32}},
            group(...rows),
            h(View, {style: {height: 10}}),
            group(h(Row, {label: "Close", onPress: close, start: true, end: true}))))));
  }

  onModule(exports => {
    if (!React && "createElement" in exports && "useState" in exports && "useMemo" in exports)
      React = exports;
    if (!native && ["View","Text","Pressable","Modal","ScrollView"].every(key => key in exports))
      native = exports;
    if (!Row && exports.TableRow?.Arrow) Row = exports.TableRow;
    if (!Group && exports.TableRowGroup) Group = exports.TableRowGroup;
    if (!Info && exports.CircleInformationIcon) Info = exports.CircleInformationIcon;
    if (seen.has(exports) || typeof exports.renderSettingItem !== "function") return;
    patchInstead(exports, "renderSettingItem", (args, render) => {
      if (args[0]?.setting !== "SUPPORT" || !Row || !React || !native) return render(...args);
      return React.createElement(AboutRow, args[0]);
    });
    seen.add(exports);
  });
}
