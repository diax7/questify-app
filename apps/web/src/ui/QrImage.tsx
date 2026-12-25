import { qrDrawing } from "#src/lib/qr.ts";
import styles from "#src/ui/media.module.css";

/**
 * A QR code: an SVG path drawn from the data, black on white in every theme, never mirrored right to left. `large` is
 * for a code scanned from across a room or printed one to a page.
 */
export function QrImage({
  text,
  label,
  size: look = "md",
}: Readonly<{ text: string; label: string; size?: "md" | "large" }>) {
  const { size, path } = qrDrawing(text);
  return (
    <svg
      className={look === "large" ? `${styles.qr} ${styles.qrLarge}` : styles.qr}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}
