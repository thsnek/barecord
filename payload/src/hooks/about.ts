import { onModule, patchInstead } from "../metro.ts";

const content = [
  "Barecord is a Discord mod that removes ads, quests, orbs, decorations and other stuff that gets in the way of chatting.",
  "Privacy",
  "Barecord blocks some tracking, but it's still Discord. Your messages and account data still go to Discord's servers, and some telemetry may still get through. Don't treat Barecord as an anonymous client.",
  "Credits",
  "Made by thsnek. Based on Revenge and Bunny, with the manager forked from Revenge Manager. Thanks to everyone who worked on these projects.",
  "Barecord 0.1.10 • Discord 359.24",
].join("\n\n");

export function installAbout() {
  let React: any, native: any, Row: any, Info: any, alerts: any;
  const seen = new WeakSet();

  function showAbout() {
    try {
      if (alerts) {
        const h = React.createElement;
        const actions = h(alerts.AlertActionButton, {text: "Close", onPress: () => {}});
        alerts.openAlert("barecord-about", h(alerts.AlertModal, {
          title: "About Barecord", content, actions,
        }));
        return;
      }
    } catch { /* Older component registries can lack the Discord dialog. */ }
    native?.Alert?.alert("About Barecord", content, [{text: "Close"}]);
  }

  function AboutRow({start, end, settingData}: any) {
    const h = React.createElement;
    const icon = Info ?? settingData?.IconComponent;
    return h(Row, {
      start, end, label: "About Barecord", arrow: true,
      icon: icon && Row.Icon ? h(Row.Icon, {IconComponent: icon}) : undefined,
      onPress: showAbout,
    });
  }

  onModule(exports => {
    if (!React && "createElement" in exports && "useState" in exports && "useMemo" in exports)
      React = exports;
    if (!native && "Alert" in exports && "View" in exports) native = exports;
    if (!alerts && typeof exports.openAlert === "function" && exports.AlertModal && exports.AlertActionButton) alerts = exports;
    if (!Row && exports.TableRow?.Arrow) Row = exports.TableRow;
    if (!Info && exports.CircleInformationIcon) Info = exports.CircleInformationIcon;
    if (seen.has(exports) || typeof exports.renderSettingItem !== "function") return;
    patchInstead(exports, "renderSettingItem", (args, render) => {
      if (args[0]?.setting !== "SUPPORT" || !Row || !React || !(alerts || native)) return render(...args);
      return React.createElement(AboutRow, args[0]);
    });
    seen.add(exports);
  });
}
