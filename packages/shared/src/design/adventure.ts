import { EXPEDITION } from "#src/design/expedition";
import type { Theme } from "#src/design/theme";

/**
 * The brand deck's colours (ADR-013). `inkBrown` and `creamShade` are derived neutrals the deck has no name for;
 * `parchmentLight` and `emberMist` are lighter tints for raised surfaces and error panels, and the three tier colours
 * are the achievement rings.
 */
export const adventurePalette = {
  night: EXPEDITION.night,
  rule: EXPEDITION.rule,
  tea: EXPEDITION.shade,
  brass: EXPEDITION.gold,
  paper: EXPEDITION.paper,
  cream: EXPEDITION.cream,
  ink: EXPEDITION.ink,
  pine: EXPEDITION.pine,
  seaGlass: "#45BFA4",
  sandstone: "#DCCBA9",
  slate: "#715337",
  moon: "#DBEAE7",
  dusk: "#207784",
  treasureGold: "#FFC94D",
  honeyGlow: "#FFA93C",
  adventureOrange: "#FF7A3D",
  woodBrown: "#8B5A2B",
  leafGreen: "#68C05B",
  treasureBlue: "#4AA5E6",
  mapCream: "#FFF5E1",
  inkBrown: "#3B2610",
  creamShade: "#E9D5B0",
  parchmentLight: "#FFFCF5",
  emberMist: "#FDE8E0",
  // Achievement rings (FR-707): darker than the deck's gold so each ring shows on the parchment.
  tierBronze: "#A8642A",
  tierSilver: "#717D87",
  tierGold: "#A86B18",
} as const;

const p = adventurePalette;

/** The adventure theme: ivory, palm green and brass (ADR-843), Fraunces and DM Sans (ADR-017). */
export const adventureTheme: Theme = {
  id: "adventure",
  colors: {
    background: p.paper,
    surface: p.cream,
    text: p.ink,
    textMuted: p.slate,
    border: p.rule,
    navigationBar: p.cream,
    navigationActive: p.pine,
    navigationInactive: p.tea,
    primaryAction: p.pine,
    onPrimaryAction: p.cream,
    secondaryAction: p.creamShade,
    highlight: p.brass,
    hot: p.woodBrown,
    dangerSurface: p.emberMist,
    focus: p.pine,
    tierBronze: p.tierBronze,
    tierSilver: p.tierSilver,
    tierGold: p.tierGold,
  },
  fonts: { display: "Fraunces", body: "DM Sans" },
  text: {
    display: { font: "display", weight: 800, size: 30, lineHeight: 41 },
    title: { font: "display", weight: 700, size: 22, lineHeight: 32 },
    body: { font: "body", weight: 400, size: 16, lineHeight: 24 },
    label: { font: "body", weight: 600, size: 14, lineHeight: 20 },
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 18, xxl: 32 },
  radius: { sm: 8, md: 14, lg: 20, pill: 999 },
};
