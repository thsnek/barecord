export function nameOf(type: any) {
  return typeof type === "function" ? type.name : type?.type?.name ?? type?.render?.name;
}

// Visit only the element tree returned by a specific screen. Preserve keys,
// refs, event handlers and identity on unchanged branches.
export function prune(node: any, drop: (props: any, name: string) => boolean, depth = 0): any {
  if (!node || depth > 12) return node;
  const visit = (value: any) => prune(value, drop, depth + 1);
  if (Array.isArray(node)) {
    const next = node.map(visit);
    return next.some((v, i) => v !== node[i]) ? next.filter(v => v != null) : node;
  }
  if (!node.props || !node.type) return node;
  const props = node.props;
  if (drop(props, nameOf(node.type))) return null;
  const children = visit(props.children);
  return children === props.children ? node : {...node, props: {...props, children}};
}
