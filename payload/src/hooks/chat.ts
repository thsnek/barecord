import { prune } from "./elements.ts";

const actions = /^(bookmark message|remove bookmark|create reminder|set reminder|remind me|edit reminder|add super reaction|super reaction)$/i;

export function cleanMenu(menu: any) {
  const clean = (items: any[]) => items.filter(item =>
    !actions.test(item?.label ?? item?.title ?? item?.props?.label ?? ""));
  if (!menu?.props) return menu;
  const props = {...menu.props};
  for (const key of ["items", "actions", "options", "rows"]) {
    if (Array.isArray(props[key])) props[key] = clean(props[key]);
  }
  return prune({...menu, props}, p => actions.test(p.label ?? p.title ?? p.text ?? ""));
}
