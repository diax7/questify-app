import type { ReactNode } from "react";
import styles from "#src/ui/icon.module.css";

/**
 * The dashboard's icons (T-599c): one line-drawn set on a 24 by 24 grid, drawn in the text colour of the place they
 * sit in, so a theme or a hover state recolours them with no file to swap. They are decoration beside a word or inside
 * a control that carries its own name; the 3D artwork of the brand deck is for the player app (ADR-013).
 */
const SHAPES = {
  scan: (
    <>
      <path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
      <path d="M7 7h3v3H7zm7 0h3v3h-3zM7 14h3v3H7zm7 0h3v3h-3z" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.8" />
      <path d="m15.6 15.6 5 5" />
    </>
  ),
  next: <path d="M4 12h16m-7-7 7 7-7 7" />,
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <circle cx="17.5" cy="9" r="2.5" />
      <path d="M17 14.2c2.6.3 4.5 2.2 4.5 5.8" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.4-4 3.4-6.5 7.5-6.5s7.1 2.5 7.5 6.5" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
    </>
  ),
  gift: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13" />
      <path d="M12 8H8a2.5 2.5 0 1 1 0-5c2.5 0 4 5 4 5Zm0 0h4a2.5 2.5 0 1 0 0-5c-2.5 0-4 5-4 5Z" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v6a4 4 0 0 1-8 0V4Z" />
      <path d="M8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 14v4M8.5 21h7M9 18h6" />
    </>
  ),
  heart: (
    <path d="M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 9 2.4C21 15 12 20.5 12 20.5Z" />
  ),
  bolt: <path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12l1-8Z" />,
  star: <path d="m12 3 2.7 6 6.3.7-4.7 4.3 1.3 6.5-5.6-3.3-5.6 3.3 1.3-6.5L3 9.7 9.3 9 12 3Z" />,
  userPlus: (
    <>
      <circle cx="10" cy="8" r="3.5" />
      <path d="M3 20c0-3.6 3-6 7-6s7 2.4 7 6M19 8v6M16 11h6" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m3.5 7 8.5 6 8.5-6" />
    </>
  ),
  chat: (
    <path d="M12 4c5 0 9 3.3 9 7.5S17 19 12 19c-1 0-2-.1-2.9-.4L4.5 21l1-3.9C3.9 15.7 3 13.7 3 11.5 3 7.3 7 4 12 4ZM8 11.5h.01M12 11.5h.01M16 11.5h.01" />
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6L12 3Z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </>
  ),
  screen: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2.5" />
      <path d="M12 16v4M8 20h8" />
    </>
  ),
  megaphone: (
    <path d="M3 10.5v3a1 1 0 0 0 1 1h3l8 4.5V5l-8 4.5H4a1 1 0 0 0-1 1ZM19 9.5a4 4 0 0 1 0 5" />
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8M12 17.2h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.8h.01" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M9.9 5.7A10 10 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-2.6 3.4M6.5 7.1A17 17 0 0 0 2 12s3.6 6.5 10 6.5a10 10 0 0 0 4-.8" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
    </>
  ),
  inbox: (
    <>
      <path d="M3 13h5l1.5 3h5l1.5-3h5" />
      <path d="M5.5 5h13L21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6L5.5 5Z" />
    </>
  ),
  alert: <path d="M12 3 2.5 20h19L12 3ZM12 10v4M12 17h.01" />,
  award: (
    <>
      <circle cx="12" cy="9" r="6" />
      <path d="M8.5 14.5 7 22l5-3 5 3-1.5-7.5" />
    </>
  ),
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  ticket: (
    <path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v3ZM14 7v2M14 11v2M14 15v2" />
  ),
  file: (
    <path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM14 3v4h4M9 12h6M9 16h6" />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.5 4 5.6 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.6-4-9s1.4-6.5 4-9Z" />
    </>
  ),
  map: (
    <>
      <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  sponsor: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="m8.8 13.6-1.6 7.4 4.8-2.8 4.8 2.8-1.6-7.4" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v1" />
    </>
  ),
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  grip: (
    <>
      <circle cx="9" cy="6" r="1.2" />
      <circle cx="15" cy="6" r="1.2" />
      <circle cx="9" cy="12" r="1.2" />
      <circle cx="15" cy="12" r="1.2" />
      <circle cx="9" cy="18" r="1.2" />
      <circle cx="15" cy="18" r="1.2" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="16" r="4" />
      <path d="m11 13 9-9M16.5 7.5l3 3M13.5 10.5l2 2" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  toggles: (
    <>
      <rect x="3" y="4" width="18" height="7" rx="3.5" />
      <rect x="3" y="13.5" width="18" height="7" rx="3.5" />
      <path d="M17.5 7.5h.01M6.5 17h.01" strokeWidth="3.25" />
    </>
  ),
  layout: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M3 9h18M9 9v12" />
    </>
  ),
  signOut: <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 8l4 4-4 4M20 12H9" />,
  chart: <path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  /** Holding something for now, letting it go on, passing over it, keeping it first: what a team does with a quest live. */
  pause: <path d="M8.5 5v14M15.5 5v14" />,
  play: <path d="M7.5 4.5v15l11.5-7.5Z" />,
  skip: <path d="M5.5 5v14l9.5-7Zm13 0v14" />,
  pin: <path d="M9 3.5h6l-.8 5.7 3.3 3.3V14H6.5v-1.5l3.3-3.3ZM12 14v6.5" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  download: <path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M4.5 20h15" />,
  printer: (
    <path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 13.5h10V21H7z" />
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.8 2.8L16.5 9.5" />
    </>
  ),
  blocked: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.6 5.6 12.8 12.8" />
    </>
  ),
  more: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3.2" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chevron: <path d="m9 5.5 6.5 6.5L9 18.5" />,
  switch: <path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.3l3.4 2" />
    </>
  ),
  hourglass: <path d="M6 3h12L6 21h12z" />,
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.4-1.1-1.6-1.1-2.7 0-.9.7-1.5 1.7-1.5h2A4.4 4.4 0 0 0 21 10.5C21 6.2 17 3 12 3Z" />
      <path d="M7.6 12.5h.01M9.3 8.4h.01M13.4 7.2h.01M16.9 9.6h.01" strokeWidth="2.4" />
    </>
  ),
  share: (
    <>
      <circle cx="17.5" cy="5.5" r="2.6" />
      <circle cx="6.5" cy="12" r="2.6" />
      <circle cx="17.5" cy="18.5" r="2.6" />
      <path d="m8.8 10.7 6.4-3.8M8.8 13.3l6.4 3.8" />
    </>
  ),
  office: (
    <>
      <path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M15 10h3a2 2 0 0 1 2 2v9M2.5 21h19" />
      <path d="M8 7.5h3M8 11.5h3M8 15.5h3" />
    </>
  ),
  flag: <path d="M5 21V4M5 4.5c3.5-2.4 6.5 2.2 13 0v9.5c-6.5 2.2-9.5-2.4-13 0" />,
  store: (
    <>
      <path d="M4.5 4h15L21 9a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0A2.25 2.25 0 0 1 3 9Z" />
      <path d="M5 11.2V20h14v-8.8M10 20v-5h4v5" />
    </>
  ),
  tools: (
    <path d="M14.7 6.6a4.2 4.2 0 0 1 5-1.1l-2.6 2.6 1.8 1.8 2.6-2.6a4.2 4.2 0 0 1-5.7 5.2L8.4 20a2.1 2.1 0 0 1-3-3l7.5-7.4a4.2 4.2 0 0 1 1.8-3Z" />
  ),
} as const satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

/** Pictures that always turn around in a right-to-left page: one points back to the start, the other onwards. */
const MIRRORED: ReadonlySet<IconName> = new Set(["undo", "chevron"]);

/**
 * One icon, 20px by default, in the surrounding text colour. `mirror` flips it in a right-to-left page, for a
 * picture with a direction (the arrow that leaves). The undo arrow and the chevron always flip.
 */
export function Icon({
  name,
  mirror = MIRRORED.has(name),
}: Readonly<{ name: IconName; mirror?: boolean }>) {
  return (
    <svg
      className={mirror ? `${styles.icon} ${styles.mirror}` : styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[name]}
    </svg>
  );
}

/**
 * The sign for "look again": the triangle in the one amber that is dark enough for paper. On night ground, and in a
 * message with a colour of its own, it is the plain `alert` icon.
 */
export function LookAgain() {
  return (
    <span className={styles.look}>
      <Icon name="alert" />
    </span>
  );
}
