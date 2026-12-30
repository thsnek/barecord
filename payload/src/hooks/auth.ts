import { nameOf } from "./elements.ts";

// Only applied to Login. Password fields and account security settings stay intact.
export function isPasskeyButton(props: any): boolean {
  const icon = props.icon;
  const label = props.text ?? props.label ?? props.accessibilityLabel ?? props.children;
  return icon === "KeyIcon" || nameOf(icon?.type) === "KeyIcon" || icon?.name === "KeyIcon"
    || (typeof label === "string" && /passkey/i.test(label) && !props.secureTextEntry);
}
