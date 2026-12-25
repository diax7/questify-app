/**
 * Puts the focus into the first field of a part that is drawn next: whoever has just added something writes in it now.
 * `part` is asked once the page is drawn again.
 */
export function focusFieldIn(part: () => Element | null): void {
  requestAnimationFrame(() => {
    const field = part()?.querySelector<HTMLElement>("input, select, textarea");
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  });
}
