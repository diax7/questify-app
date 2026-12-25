import type { SponsorTier } from "#src/sponsors/sponsors";

/** A disc of metal: its face in the light and in the shade, and the rim around it. */
export type Medal = Readonly<{ light: string; shade: string; rim: string }>;

/**
 * The medal of a sponsor's tier, the same on the dashboard and in the app. Platinum is the brightest, a cool white with a
 * clear rim, so it reads as more than gold; silver is darker and greyer. A partner has no metal: theirs is a plain ring.
 */
export const SPONSOR_MEDALS: Readonly<Record<SponsorTier, Medal | null>> = {
  platinum: { light: "#FFFFFF", shade: "#D3E2EB", rim: "#6F8FA3" },
  gold: { light: "#FFEDB8", shade: "#D79F37", rim: "#A86B18" },
  silver: { light: "#D0D1D2", shade: "#85888B", rim: "#595C5F" },
  bronze: { light: "#EBC19A", shade: "#B06C33", rim: "#844A19" },
  partner: null,
};
