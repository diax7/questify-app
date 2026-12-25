import type { ButtonHTMLAttributes, MouseEvent, Ref } from "react";
import { AppLink, type AppLinkProps } from "#src/ui/AppLink.tsx";
import styles from "#src/ui/form.module.css";
import { Changes } from "#src/ui/ReadOnly.tsx";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

type Look = Readonly<{
  variant?: ButtonVariant | undefined;
  size?: "md" | "sm" | undefined;
  /** Fills the row, its content spread to both ends: a disclosure that names what it opens. */
  wide?: boolean | undefined;
}>;

/** It changes something, or opens the form that does: where nothing can be changed (`useReadOnly`) it is not there. */
type Changing = Readonly<{ changes?: boolean | undefined }>;

/** The class names of a button look. */
function buttonClass({ variant = "secondary", size = "md", wide = false }: Look = {}): string {
  return [
    styles.button,
    styles[variant],
    size === "sm" ? styles.small : "",
    wide ? styles.wide : "",
  ]
    .filter((name) => name !== "")
    .join(" ");
}

type Attributes = ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * The button that was pressed and works (`aria-busy`) takes no other press, and also stops the Enter key of its form. It
 * is never `disabled` meanwhile: the browser would take the focus from it.
 */
const whileBusy: Attributes = {
  disabled: false,
  "aria-disabled": true,
  onClick: (press: MouseEvent) => press.preventDefault(),
};

/**
 * A button. `primary` is the one main action of a form or dialog, `secondary` the others, `quiet` a light action in a
 * list, `danger` what deletes or ends something. A plain `type="button"` unless told otherwise. The one that sends says
 * `aria-busy` while it does.
 */
export function Button({
  variant,
  size,
  wide,
  changes = false,
  type = "button",
  className,
  ...props
}: Attributes & Look & Changing & Readonly<{ ref?: Ref<HTMLButtonElement> | undefined }>) {
  const button = (
    <button
      type={type}
      {...props}
      {...(props["aria-busy"] === true ? whileBusy : {})}
      className={[buttonClass({ variant, size, wide }), className].filter(Boolean).join(" ")}
    />
  );
  return changes ? <Changes>{button}</Changes> : button;
}

/** A link that looks like a button: for an action that opens another page. */
export function ButtonLink({
  variant,
  size,
  wide,
  changes = false,
  className,
  ...props
}: AppLinkProps & Look & Changing) {
  const link = (
    <AppLink
      {...props}
      className={[buttonClass({ variant, size, wide }), className].filter(Boolean).join(" ")}
    />
  );
  return changes ? <Changes>{link}</Changes> : link;
}
