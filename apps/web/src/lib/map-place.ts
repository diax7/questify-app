import { toWesternDigits } from "@questify/shared";
import { isCoordinate } from "#src/lib/coordinates.ts";

/** A place on the map, as the two number fields of a pin take it. */
export type MapPlace = Readonly<{ lat: string; lng: string }>;

const LAT = String.raw`(-?\d{1,2}(?:\.\d+)?)`;
const LNG = String.raw`(-?\d{1,3}(?:\.\d+)?)(?![\d.])`;

/** Two numbers alone, as a map copies them: "24.71, 46.67" or "24.71° N, 46.67° E". */
const ALONE = new RegExp(
  String.raw`^\(?${LAT}\s?°?\s?([NS]?)[\s,،;]+${LNG}\s?°?\s?([EW]?)\)?$`,
  "iu",
);

/**
 * Where a link to Google Maps or Apple Maps holds its place, the surest first: the pin itself, the place the map was
 * asked for, a pair in the address, and the middle of the map on the screen.
 */
const IN_A_LINK = [
  `!3d${LAT}!4d${LNG}`,
  `[?&#](?:q|query|ll|coordinate|destination|daddr)=(?:loc:)?${LAT},${LNG}`,
  `/${LAT},${LNG}`,
  `@${LAT},${LNG}`,
].map((where) => new RegExp(where, "u"));

/** Six digits after the point are a hand's width on the ground; a map writes up to fifteen. */
const written = (degrees: string, side = ""): string =>
  String(Number(Number(`${/[SW]/iu.test(side) ? "-" : ""}${degrees}`).toFixed(6)));

const onEarth = (lat: string, lng: string): MapPlace | null =>
  isCoordinate(lat, 90) && isCoordinate(lng, 180) ? { lat, lng } : null;

/**
 * The place in what somebody pasted: a link to a map, or two numbers. Null when it holds none, as a short link
 * (`maps.app.goo.gl/…`) does, which only a browser can follow.
 */
export function readMapPlace(pasted: string): MapPlace | null {
  const text = toWesternDigits(pasted).replaceAll("٫", ".").trim();
  const alone = ALONE.exec(text);
  if (alone !== null) {
    const [, lat = "", south, lng = "", west] = alone;
    return onEarth(written(lat, south), written(lng, west));
  }
  const link = text.replaceAll(/%2c/giu, ",").replaceAll(/%20|[+\s]/gu, "");
  for (const where of IN_A_LINK) {
    const [, lat, lng] = where.exec(link) ?? [];
    if (lat !== undefined && lng !== undefined) {
      return onEarth(written(lat), written(lng));
    }
  }
  return null;
}
