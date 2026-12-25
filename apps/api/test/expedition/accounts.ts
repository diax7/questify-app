import type { Account } from "#test/expedition/guide";

const staff = (email: string, name: string, sees: string): Account => ({
  email,
  name,
  sees,
  place: "staff",
});

/** The organizer's team and the Questify admin, the same people in both worlds. */
const TEAM = [
  staff("owner@lantern.test", "Owner", "Najd Lantern Society, full access"),
  staff("editor@lantern.test", "Editor", "Najd Lantern Society, builds and reviews"),
  staff("admin@lantern.test", "Questify admin", "The Questify console"),
];

const operator: Account = {
  email: "operator@lantern.test",
  name: "Fahad",
  sees: "Operator: prize desk, scans, awards",
  place: "phone",
};

const newcomer = (name: string): Account => ({
  email: "player@lantern.test",
  name,
  sees: "A new guest who has not joined yet",
  place: "player",
});

export const SMALL_ACCOUNTS: readonly Account[] = [newcomer("Noura"), operator, ...TEAM];

export const WORLD_ACCOUNTS: readonly Account[] = [
  {
    email: "noura@lantern.test",
    name: "Noura",
    sees: "A player in the middle of the event",
    place: "player",
  },
  newcomer("Maha"),
  operator,
  ...TEAM,
  staff("coast@lantern.test", "Second organizer", "Coral Coast Nights, events in Jeddah and Abha"),
];
