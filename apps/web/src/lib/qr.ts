import { encode } from "uqr";

/** Four light modules around the code: what scanners need to find its edge (ISO/IEC 18004). */
export const QUIET_ZONE = 4;

/** A QR code as one SVG path of dark 1×1 squares, on a square of `size` modules (quiet zone included). */
export type QrDrawing = Readonly<{ size: number; path: string }>;

/**
 * Draws a code for `text` with error correction M (a 15% damaged print still scans). The path is plain data, never
 * markup, so the page never injects HTML.
 */
export function qrDrawing(text: string): QrDrawing {
  const { data, size } = encode(text, { ecc: "M", border: QUIET_ZONE });
  const squares: string[] = [];
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        squares.push(`M${x} ${y}h1v1h-1z`);
      }
    });
  });
  return { size, path: squares.join("") };
}

/** A standalone SVG file of the code, black on white, for "Download". */
export function qrSvgFile(text: string): string {
  const { size, path } = qrDrawing(text);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#ffffff"/><path d="${path}" fill="#000000"/></svg>`
  );
}

/** Wide enough for a poster, and still a small file. */
const PICTURE_SIDE = 1200;

/** The same code as a picture any program takes; null when the browser cannot draw one. */
export function qrPngFile(text: string): Promise<Blob | null> {
  const { size, path } = qrDrawing(text);
  // Whole dots for every square: a blurred edge is what a scanner stumbles over.
  const dots = Math.ceil(PICTURE_SIDE / size);
  const canvas = document.createElement("canvas");
  canvas.width = size * dots;
  canvas.height = size * dots;
  const pen = canvas.getContext("2d");
  if (pen === null) {
    return Promise.resolve(null);
  }
  pen.scale(dots, dots);
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, size, size);
  pen.fillStyle = "#000000";
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- a canvas, which has no elements to share it
  pen.fill(new Path2D(path));
  return new Promise((resolve) => canvas.toBlob(resolve));
}
