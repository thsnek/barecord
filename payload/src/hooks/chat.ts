import { prune } from "./elements.ts";
import { isNitroSubscriber } from "./emoji.ts";

const alwaysRemoved = /^(bookmark message|remove bookmark|create reminder|set reminder|remind me|edit reminder)$/i;
const nonNitroOnly = /^(add super reaction|super reaction)$/i;

function shouldRemoveAction(label: any): boolean {
  if (typeof label !== "string") return false;
  if (alwaysRemoved.test(label)) return true;
  return !isNitroSubscriber() && nonNitroOnly.test(label);
}

export function cleanMenu(menu: any) {
  const clean = (items: any[]) => items.filter(item =>
    !shouldRemoveAction(item?.label ?? item?.title ?? item?.props?.label ?? ""));
  if (!menu?.props) return menu;
  const props = {...menu.props};
  for (const key of ["items", "actions", "options", "rows"]) {
    if (Array.isArray(props[key])) props[key] = clean(props[key]);
  }
  return prune({...menu, props}, p => shouldRemoveAction(p.label ?? p.title ?? p.text ?? ""));
}
