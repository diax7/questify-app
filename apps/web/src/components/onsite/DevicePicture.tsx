import type { ReactNode } from "react";
import styles from "#src/components/onsite/onsite.module.css";
import type { DeviceKind } from "#src/lib/device.ts";

/** The dark squares of a small code, row by row: enough of one to be recognised, too little to be scanned. */
const CODE = ["111010111", "101001101", "111011111", "000110100", "110101011", "001011001"];

function Code({ x, y, side }: Readonly<{ x: number; y: number; side: number }>) {
  return CODE.flatMap((row, down) =>
    [...row].map((dot, along) =>
      dot === "1" ? (
        <rect
          key={`${down}-${along}`}
          x={x + along * side}
          y={y + down * side}
          width={side}
          height={side}
          className={styles.inked}
        />
      ) : null,
    ),
  );
}

/** A tall screen with the code players scan. */
const STATION = (
  <>
    <path d="M60 62v12M44 75h32" className={styles.stand} />
    <rect x="39" y="4" width="42" height="60" rx="5" className={styles.inked} />
    <rect x="43" y="8" width="34" height="52" rx="2" className={styles.lit} />
    <rect x="48" y="13" width="24" height="4" rx="2" className={styles.green} />
    <Code x={46.5} y={23} side={3} />
    <rect x="53" y="50" width="14" height="4" rx="2" className={styles.gold} />
  </>
);

/** A tablet whose camera looks for the code on a player's phone. */
const KIOSK = (
  <>
    <path d="M50 58l-6 17h32l-6-17z" className={styles.inked} />
    <rect x="22" y="6" width="76" height="54" rx="6" className={styles.inked} />
    <rect x="26" y="10" width="68" height="46" rx="3" className={styles.shaded} />
    <path
      d="M38 25v-7h7M75 18h7v7M82 41v7h-7M45 48h-7v-7"
      className={`${styles.stand} ${styles.sighted}`}
    />
    <rect x="49" y="14" width="22" height="38" rx="4" className={styles.lit} />
    <Code x={52} y={22} side={1.8} />
    <rect x="55" y="44" width="10" height="3" rx="1.5" className={styles.green} />
  </>
);

/** A wide screen with the podium. */
const SCREEN = (
  <>
    <path d="M42 66l-6 9M78 66l6 9" className={styles.stand} />
    <rect x="6" y="4" width="108" height="63" rx="5" className={styles.inked} />
    <rect x="10" y="8" width="100" height="55" rx="2" className={styles.lit} />
    <rect x="44" y="13" width="32" height="4" rx="2" className={styles.green} />
    <circle cx="38" cy="36" r="4.5" className={styles.inked} />
    <circle cx="60" cy="27" r="5.5" className={styles.inked} />
    <circle cx="82" cy="40" r="4.5" className={styles.inked} />
    <rect x="29" y="43" width="18" height="20" className={styles.sanded} />
    <rect x="50" y="35" width="20" height="28" className={styles.gold} />
    <rect x="73" y="47" width="18" height="16" className={styles.sanded} />
  </>
);

const DRAWN: Readonly<Record<DeviceKind, ReactNode>> = {
  station: STATION,
  kiosk: KIOSK,
  screen: SCREEN,
};

/** A device in small, with what stands on its screen: large over its page's link, small in its row of the list. */
export function DevicePicture({ kind }: Readonly<{ kind: DeviceKind }>) {
  return (
    <svg className={styles.device} viewBox="0 0 120 80" aria-hidden="true">
      {DRAWN[kind]}
    </svg>
  );
}
