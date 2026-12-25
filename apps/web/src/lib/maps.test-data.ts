import type { TeamMap, TeamMapPin, TeamSponsor } from "@questify/shared";

/** A pin of the dashboard's maps with whatever a test is about. */
export const teamPin = (patch: Partial<TeamMapPin> = {}): TeamMapPin => ({
  id: "pin",
  kind: "booth",
  amenity: null,
  nameAr: null,
  nameEn: "Dates stand",
  detailsAr: null,
  detailsEn: null,
  x: 400,
  y: 300,
  questId: null,
  ...patch,
});

export const teamMap = (patch: Partial<TeamMap> = {}): TeamMap => ({
  id: "map",
  nameAr: "السوق",
  nameEn: "Market",
  position: 1,
  image: null,
  pins: [],
  ...patch,
});

export const teamSponsor = (patch: Partial<TeamSponsor> = {}): TeamSponsor => ({
  id: "sponsor",
  nameAr: null,
  nameEn: "Seven Lamps",
  tier: "gold",
  booth: "A3",
  tags: [],
  ...patch,
});
