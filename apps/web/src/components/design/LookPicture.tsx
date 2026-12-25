import type { Celebration } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/design/design.module.css";

/** The drawings beside the names of the looks: what a screen is made of, and how much light a celebration gives. */
export type LookName = "list" | "grid" | "podium" | Celebration;

/** Lines of light around the middle, from one radius to another. */
const rays = (count: number, from: number, to: number, turn = 0): string =>
  Array.from({ length: count }, (_ray, index) => {
    const angle = ((index + turn) / count) * 2 * Math.PI;
    const at = (radius: number) =>
      `${(12 + radius * Math.sin(angle)).toFixed(1)} ${(12 - radius * Math.cos(angle)).toFixed(1)}`;
    return `M${at(from)}L${at(to)}`;
  }).join("");

const seal = <circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none" />;

const SHAPES: Readonly<Record<LookName, ReactNode>> = {
  list: <path d="M4 6h16M4 12h16M4 18h16" />,
  grid: (
    <path d="M5 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 4h4a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 14h5a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM15 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" />
  ),
  podium: <path d="M9 20V6h6v14M3 20v-9h6M15 20v-6h6v6M2 20h20" />,
  calm: (
    <>
      {seal}
      <circle cx="12" cy="12" r="6.6" />
    </>
  ),
  classic: (
    <>
      {seal}
      <path d={rays(8, 6.2, 9.2)} />
    </>
  ),
  festive: (
    <>
      {seal}
      <path d={`${rays(8, 5.6, 7.6)}${rays(8, 9.6, 11.2, 0.5)}`} />
      <path d="M4 5l1.4 1.4M19.6 17.6L21 19M20 4.6l-1.2 1.6M5.4 17.8L4.2 19.4" />
    </>
  ),
};

export function LookPicture({ look }: Readonly<{ look: LookName }>) {
  return (
    <svg className={styles.lookPicture} viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[look]}
    </svg>
  );
}
