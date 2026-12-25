/**
 * Whether a press landed inside an element's box. The box alone does not say it by the event: a dialog hears the presses
 * on the dimmed page around it too, and a field those on its label.
 */
export function landsIn(
  element: Element,
  { clientX, clientY }: Readonly<{ clientX: number; clientY: number }>,
): boolean {
  const box = element.getBoundingClientRect();
  return clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
}
