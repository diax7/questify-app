import type { Client } from "pg";
import { hashPassword } from "#src/auth/password";
import type { Clock } from "#test/expedition/clock";
import { PASSWORD, createStaff } from "#test/support/auth-app";

type Avatar = "falcon" | "fox" | "camel" | "owl" | "lantern" | "explorer-hat";
type Person = Readonly<{ name: string; avatar: Avatar; born: number; email?: string }>;

/** The 26 other players of the trail, in no order that means anything. */
const GUESTS = [
  { name: "Rakan", avatar: "owl", born: 1990 },
  { name: "Dana_K", avatar: "lantern", born: 1997 },
  { name: "Yazeed", avatar: "falcon", born: 1993 },
  { name: "LamaS", avatar: "camel", born: 1998 },
  { name: "Faisal10", avatar: "explorer-hat", born: 1988 },
  { name: "Hessa", avatar: "fox", born: 1999 },
  { name: "Saud_99", avatar: "falcon", born: 1999 },
  { name: "Jood", avatar: "owl", born: 2003 },
  { name: "Nasser77", avatar: "camel", born: 1977 },
  { name: "Reem_RUH", avatar: "lantern", born: 1995 },
  { name: "Abdulaziz", avatar: "explorer-hat", born: 1986 },
  { name: "Shahad", avatar: "fox", born: 2001 },
  { name: "Turki_A", avatar: "falcon", born: 1994 },
  { name: "Layan", avatar: "owl", born: 2004 },
  { name: "Khalid_M", avatar: "camel", born: 1982 },
  { name: "Munira", avatar: "lantern", born: 1979 },
  { name: "Omar_Q", avatar: "explorer-hat", born: 1991 },
  { name: "Wejdan", avatar: "fox", born: 1996 },
  { name: "Bader21", avatar: "falcon", born: 2000 },
  { name: "Aseel", avatar: "owl", born: 2002 },
  { name: "Majed", avatar: "camel", born: 1985 },
  { name: "Ghada_H", avatar: "lantern", born: 1992 },
  { name: "Ziyad", avatar: "explorer-hat", born: 1998 },
  { name: "Sultana", avatar: "fox", born: 1989 },
  { name: "Meshal08", avatar: "falcon", born: 1987 },
  { name: "Taraf", avatar: "owl", born: 2003 },
] as const satisfies readonly Person[];

/** The people with an account on the guide page. */
const NAMED = [
  { name: "Noura", avatar: "fox", born: 1996 },
  { name: "Maha", avatar: "lantern", born: 1994, email: "player@lantern.test" },
  { name: "Fahad", avatar: "falcon", born: 1995, email: "operator@lantern.test" },
] as const satisfies readonly Person[];

export type GuestName = (typeof GUESTS)[number]["name"];
export type PlayerName = GuestName | (typeof NAMED)[number]["name"];
export const GUEST_NAMES: readonly GuestName[] = GUESTS.map((guest) => guest.name);

/** Every player's id by username. */
export type Players = Readonly<Record<PlayerName, string>>;

/** They signed up for the trail, the day it opened, and Maha an hour ago; the others have played for months. */
const NEW_FACES: readonly PlayerName[] = [
  "Faisal10",
  "Nasser77",
  "Reem_RUH",
  "Layan",
  "Majed",
  "Ghada_H",
  "Sultana",
  "Meshal08",
  "Taraf",
];
const signedUp = (name: string, index: number, clock: Clock): Date => {
  if (name === "Maha") return clock.ago(60);
  return NEW_FACES.some((face) => face === name)
    ? new Date(clock.at(-1, "13:00").getTime() + index * 60_000)
    : clock.at(index - 120, "19:40");
};

/**
 * The players and what the arrival flow leaves behind for each: the contact and the accepted terms. Written as the
 * owner: 29 emailed codes would only slow the preview down.
 */
export async function seedPlayers(owner: Client, clock: Clock): Promise<Players> {
  const people: readonly Person[] = [...NAMED, ...GUESTS];
  const { rows } = await owner.query<{ id: string; username: string }>(
    `INSERT INTO player (username, avatar, birth_year, created_at)
     SELECT p.name, p.avatar, p.born, p.since
     FROM jsonb_to_recordset($1::jsonb) AS p(n int, name text, avatar text, born smallint, since timestamptz)
     ORDER BY p.n RETURNING id, username`,
    [
      JSON.stringify(
        people.map((person, n) => ({ n, since: signedUp(person.name, n, clock), ...person })),
      ),
    ],
  );
  const contacts = people.map((person) => ({
    name: person.name,
    email: person.email ?? `${person.name.toLowerCase()}@lantern.test`,
  }));
  await owner.query(
    `INSERT INTO player_contact (player_id, email)
     SELECT p.id, c.email FROM jsonb_to_recordset($1::jsonb) AS c(name text, email text)
     JOIN player p ON p.username = c.name`,
    [JSON.stringify(contacts)],
  );
  // Maha is new: the community guidelines still wait for the first thing she sends.
  await owner.query(
    `INSERT INTO player_acceptance (player_id, document, version, method, accepted_at)
     SELECT p.id, f.document, f.version, CASE f.document WHEN 'community_guidelines' THEN 'submission' ELSE 'signup' END, p.created_at
     FROM player p CROSS JOIN legal_in_force_rows() f
     WHERE f.document IN ('terms_of_use', 'privacy_policy')
        OR (f.document = 'community_guidelines' AND p.username <> 'Maha')`,
  );
  return Object.fromEntries(rows.map((row) => [row.username, row.id])) as Players;
}

export type Staff = Readonly<Record<StaffName, string>>;
const STAFF = {
  owner: "owner",
  editor: "editor",
  admin: "admin",
  reviewer: "abeer",
  coast: "coast",
  dunes: "dunes",
  support: "support",
} as const;
export type StaffName = keyof typeof STAFF;
export const staffEmail = (name: StaffName): string => `${STAFF[name]}@lantern.test`;

/** Staff accounts. One hash serves them all: hashing the same test password seven times takes seconds. */
export async function seedStaff(owner: Client): Promise<Staff> {
  const passwordHash = await hashPassword(PASSWORD);
  const made: [StaffName, string][] = [];
  for (const name of Object.keys(STAFF) as StaffName[]) {
    const admin = name === "admin" || name === "support";
    made.push([name, await createStaff(owner, { email: staffEmail(name), admin, passwordHash })]);
  }
  return Object.fromEntries(made) as Staff;
}
