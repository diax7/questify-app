/** The three pictures of the crossroads. Dawn and sunset share one: the light that lies low. */
export type Sky = "night" | "dusk" | "day";

const DAY = 86_400_000;
const RADIANS = Math.PI / 180;
/** Riyadh's latitude; over the Kingdom the length of a day differs by minutes. */
const LATITUDE = 24.7 * RADIANS;
/** The sun stands highest a little before the clock says noon, as minutes of the day. */
const NOON = 11 * 60 + 55;
/** How long the low light lasts on either side of sunrise and sunset, in minutes. */
const LOW = 40;

const dayOfYear = (at: Date): number =>
  (Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) - Date.UTC(at.getFullYear(), 0, 0)) /
  DAY;

/** Half the time between sunrise and sunset, in minutes. */
function halfDay(at: Date): number {
  const tilt = 23.44 * RADIANS * Math.sin((2 * Math.PI * (dayOfYear(at) - 81)) / 365);
  return (Math.acos(-Math.tan(LATITUDE) * Math.tan(tilt)) / Math.PI) * 12 * 60;
}

/** The sky over the crossroads at this moment, by the phone's own clock and the season. */
export function skyAt(at: Date): Sky {
  const fromNoon = Math.abs(at.getHours() * 60 + at.getMinutes() - NOON);
  const half = halfDay(at);
  if (fromNoon <= half - LOW) return "day";
  return fromNoon < half + LOW ? "dusk" : "night";
}
