/** The air between two cards that lie beside each other. */
export const BESIDE = 16;

/** From this much room on, two cards lie beside each other on the lane. */
const TWO_FROM = 640;

/** How wide a ticket or a card is on the lane: all its room on a phone, and half of it on a wide page. */
export const cellOf = (room: number): number => (room < TWO_FROM ? room : (room - BESIDE) / 2);
