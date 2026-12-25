import { ART } from "#src/art/registry.ts";
import { nameRuns } from "#src/event/full-name.ts";
import { UNITS } from "#src/story/finish-view.ts";
import type { Drawn, DrawnArt, DrawnPlate, DrawnText, PictureFonts } from "#src/story/picture.ts";

/** The little of a browser's canvas this needs, typed here because the app compiles without the DOM library. */
type Picture = {
  src: string;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
  decode: () => Promise<void>;
};
type Brush = {
  font: string;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  globalAlpha: number;
  textAlign: "center";
  direction: "ltr" | "rtl";
  scale: (x: number, y: number) => void;
  save: () => void;
  restore: () => void;
  beginPath: () => void;
  arcTo: (x1: number, y1: number, x2: number, y2: number, radius: number) => void;
  moveTo: (x: number, y: number) => void;
  closePath: () => void;
  clip: () => void;
  fill: () => void;
  stroke: () => void;
  drawImage: (picture: Picture, x: number, y: number, width: number, height: number) => void;
  fillText: (text: string, x: number, y: number) => void;
  measureText: (
    text: string,
  ) => Readonly<{ width: number; fontBoundingBoxAscent: number; fontBoundingBoxDescent: number }>;
};
type Canvas = {
  width: number;
  height: number;
  getContext: (kind: "2d") => Brush | null;
  toBlob: (done: (file: unknown) => void, type: "image/png") => void;
};
type Page = Readonly<{
  Image?: new () => Picture;
  document?: Readonly<{
    createElement: (tag: "canvas") => Canvas;
    fonts?: Readonly<{ load: (font: string) => Promise<unknown> }>;
  }>;
}>;

const page = (): Page => globalThis as unknown as Page;

/** So many pixels to a unit make a picture of 1080 by 1920. */
const PIXELS = 3;
/** Words get smaller down to this before they lose their end, as on a phone. */
const SMALLEST = 0.6;

type Measure = (text: string) => number;

/** Words in lines no wider than `width`; a word wider than that has a line of its own. */
function linesOf(text: string, width: number, measure: Measure): readonly string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const longer = lines.length === 0 ? word : `${lines.at(-1)} ${word}`;
    if (lines.length > 0 && measure(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

function cut(text: string, width: number, measure: Measure): string {
  if (measure(text) <= width) return text;
  const letters = Array.from(text);
  while (letters.length > 1 && measure(`${letters.join("").trimEnd()}…`) > width) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}

/** How words fit a box: in the largest letters that need no more lines than it allows, and then without their end. */
export function fitWords(
  text: string,
  { width, lines: most }: Readonly<{ width: number; lines: number }>,
  measure: Measure,
): Readonly<{ size: number; lines: readonly string[] }> {
  for (let step = 0; step <= 8; step += 1) {
    const size = 1 - step * 0.05;
    const lines = linesOf(text, width / size, measure);
    if (lines.length <= most && lines.every((line) => measure(line) <= width / size))
      return { size, lines };
  }
  const room = width / SMALLEST;
  const lines = linesOf(text, room, measure);
  const last = lines.slice(most - 1).join(" ");
  return { size: SMALLEST, lines: [...lines.slice(0, most - 1), cut(last, room, measure)] };
}

/** A box with round corners, ready to be filled or to cut what comes after it. */
function trace(
  brush: Brush,
  { x, y, width, height }: Readonly<{ x: number; y: number; width: number; height: number }>,
  radius: number,
): void {
  const [right, foot] = [x + width, y + height];
  brush.beginPath();
  brush.moveTo(x + radius, y);
  brush.arcTo(right, y, right, foot, radius);
  brush.arcTo(right, foot, x, foot, radius);
  brush.arcTo(x, foot, x, y, radius);
  brush.arcTo(x, y, right, y, radius);
  brush.closePath();
}

function paintArt(brush: Brush, part: DrawnArt, picture: Picture): void {
  const { x, y, width, height, within } = part;
  const fits = Math.min(width / picture.naturalWidth, height / picture.naturalHeight);
  const stretch = part.stretch === true;
  const wide = stretch ? width : picture.naturalWidth * fits;
  const high = stretch ? height : picture.naturalHeight * fits;
  brush.save();
  brush.globalAlpha = part.opacity ?? 1;
  if (within !== undefined) {
    const { size } = within;
    const round = { x: within.x - size / 2, y: within.y - size / 2, width: size, height: size };
    trace(brush, round, size / 2);
    brush.clip();
  }
  brush.drawImage(picture, x + (width - wide) / 2, y + (height - high) / 2, wide, high);
  brush.restore();
}

function paintPlate(brush: Brush, part: DrawnPlate): void {
  trace(brush, part, part.radius);
  brush.fillStyle = part.color;
  brush.fill();
  // The edge lies inside the box, as a view's border does.
  const inside = {
    x: part.x + 0.5,
    y: part.y + 0.5,
    width: part.width - 1,
    height: part.height - 1,
  };
  trace(brush, inside, part.radius - 0.5);
  brush.strokeStyle = part.edge;
  brush.lineWidth = 1;
  brush.stroke();
}

const STANDS = { top: 0, middle: 0.5, foot: 1 } as const;

function paintWords(brush: Brush, part: DrawnText, fonts: PictureFonts): void {
  const letters = (size: number) => `${size}px "${fonts[part.font]}", sans-serif`;
  brush.font = letters(part.size);
  brush.direction = nameRuns(part.text);
  brush.textAlign = "center";
  brush.fillStyle = part.color;
  const { size, lines } = fitWords(part.text, part, (text) => brush.measureText(text).width);
  brush.font = letters(part.size * size);
  const { fontBoundingBoxAscent: over, fontBoundingBoxDescent: under } = brush.measureText("A");
  const line = part.line * size;
  const top = part.y + (part.height - lines.length * line) * STANDS[part.stands];
  for (const [index, text] of lines.entries())
    brush.fillText(
      text,
      part.x + part.width / 2,
      top + index * line + (line - over - under) / 2 + over,
    );
}

async function load(part: DrawnArt): Promise<Picture> {
  const Loader = page().Image;
  if (Loader === undefined) throw new Error("This browser cannot load a picture.");
  const picture = new Loader();
  // On the web a picture of the registry is its address.
  picture.src = String(ART[part.art]);
  await picture.decode();
  return picture;
}

/** Whether this browser can make a picture at all. */
export const canPaint = (): boolean => page().Image !== undefined && page().document !== undefined;

/** Paints a picture in the browser (T-803): a PNG of 1080 by 1920 pixels, made on this device and sent nowhere. */
export async function paintPicture(parts: readonly Drawn[], fonts: PictureFonts): Promise<unknown> {
  const { document } = page();
  const canvas = document?.createElement("canvas");
  if (canvas === undefined) throw new Error("This browser cannot make a picture.");
  canvas.width = UNITS.width * PIXELS;
  canvas.height = UNITS.height * PIXELS;
  const brush = canvas.getContext("2d");
  if (brush === null) throw new Error("This browser cannot make a picture.");
  const drawn = parts.filter((part) => part.kind === "art");
  const [pictures] = await Promise.all([
    Promise.all(drawn.map(load)),
    ...Object.values(fonts).map((name) => document?.fonts?.load(`20px "${name}"`)),
  ]);
  const pictureOf = new Map(drawn.map((part, index) => [part, pictures[index]]));
  // Everything is given in units: the canvas is told once how large one is.
  brush.scale(PIXELS, PIXELS);
  for (const part of parts) {
    if (part.kind === "plate") paintPlate(brush, part);
    else if (part.kind === "text") paintWords(brush, part, fonts);
    else {
      const picture = pictureOf.get(part);
      if (picture !== undefined) paintArt(brush, part, picture);
    }
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((file) => {
      if (file === null) reject(new Error("The picture could not be made."));
      else resolve(file);
    }, "image/png");
  });
}
