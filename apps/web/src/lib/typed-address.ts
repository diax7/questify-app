/**
 * A search box whose text also stands in the address. The page hears of a change of the address late, so the box
 * remembers what it has written there itself: its own words coming back must not overwrite what was typed meanwhile.
 */
export type TypedAddress = Readonly<{
  /** What the box says. */
  text: string;
  /** What the address said when the page last heard of it. */
  address: string;
  /** What the box has written into the address and has not heard of yet, oldest first. */
  sent: readonly string[];
}>;

export const startWith = (address: string): TypedAddress => ({ text: address, address, sent: [] });

/** The box writes its text into the address. */
export const afterSending = (box: TypedAddress, text: string): TypedAddress => ({
  ...box,
  sent: [...box.sent, text],
});

/** The address has changed: what the box wrote there is no news to it, anything else (Back, a link) is its new text. */
export function afterAddress(box: TypedAddress, address: string): TypedAddress {
  const own = box.sent.indexOf(address);
  return own === -1 ? startWith(address) : { ...box, address, sent: box.sent.slice(own + 1) };
}
