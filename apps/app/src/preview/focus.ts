import type { Page } from "#src/preview/page.ts";

/**
 * Lets nothing on the phone take the focus by itself. A sheet opens there because somebody writes in the form beside it, and
 * their next letters must not land in the phone. Once a person has stepped into it, it is the app as always.
 */
export function keepFocusOutside({
  document,
  HTMLElement,
}: Pick<Page, "document" | "HTMLElement">): void {
  const { prototype } = HTMLElement;
  const { focus } = prototype;
  prototype.focus = function (this: object, options?: object) {
    if (document.hasFocus()) focus.call(this, options);
  };
}
