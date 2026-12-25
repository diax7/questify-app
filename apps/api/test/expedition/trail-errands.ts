import type { PastPrize } from "#test/expedition/desk";
import type { Member } from "#test/expedition/history";
import type { GuestName, PlayerName } from "#test/expedition/people";
import type { Stage } from "#test/expedition/stage";
import type { Trail } from "#test/expedition/trail";
import type { RewardKey } from "#test/expedition/trail-content";
import type { SessionKey } from "#test/expedition/trail-places";

/** The rest of the two days so far: prizes reserved and collected, seats taken, and who came to the workshop. */

type Day = "yesterday" | "today";
type Errand = readonly [
  day: Day,
  share: number,
  name: PlayerName,
  reward: RewardKey,
  outcome: PastPrize["outcome"],
];

/** The scarf sells out (3 of 3) and two boxes of dates are left (3 of 5). */
export const ERRANDS: readonly Errand[] = [
  ["yesterday", 0.8, "Rakan", "pin", "collected"],
  ["yesterday", 0.84, "Abdulaziz", "coffee", "collected"],
  ["yesterday", 0.87, "Dana_K", "pin", "collected"],
  ["yesterday", 0.89, "Turki_A", "coffee", "collected"],
  ["yesterday", 0.92, "Khalid_M", "pin", "collected"],
  ["yesterday", 0.94, "LamaS", "coffee", "collected"],
  ["yesterday", 0.97, "Ghada_H", "coffee", "cancelled"],
  ["today", 0.38, "Noura", "coffee", "collected"],
  ["today", 0.5, "Rakan", "scarf", "collected"],
  ["today", 0.55, "Dana_K", "scarf", "collected"],
  ["today", 0.63, "Saud_99", "coffee", "collected"],
  ["today", 0.68, "Nasser77", "seats", "reserved"],
  ["today", 0.72, "Reem_RUH", "coffee", "collected"],
  ["today", 0.76, "Jood", "tote", "reserved"],
  ["today", 0.86, "Yazeed", "scarf", "reserved"],
  ["today", 0.89, "LamaS", "dates", "collected"],
  ["today", 0.91, "Faisal10", "dates", "collected"],
  ["today", 0.93, "Hessa", "dates", "reserved"],
  ["today", 0.95, "Layan", "pin", "reserved"],
];

/** Who has a seat where. The photo talk is full and the calligraphy has two seats left; Noura books hers in the app. */
const SEATS: Partial<Record<SessionKey, readonly GuestName[]>> = {
  sadu: [
    "Rakan",
    "Dana_K",
    "Yazeed",
    "LamaS",
    "Hessa",
    "Jood",
    "Abdulaziz",
    "Turki_A",
    "Khalid_M",
    "Munira",
    "Wejdan",
    "Aseel",
  ],
  lantern: ["Rakan", "LamaS", "Hessa", "Jood", "Shahad", "Layan", "Omar_Q", "Bader21", "Ziyad"],
  photo: ["Dana_K", "Faisal10", "Saud_99", "Reem_RUH", "Layan", "Majed", "Meshal08", "Nasser77"],
  palm: ["Hessa", "Munira", "Shahad", "Sultana", "Ghada_H"],
  calligraphy: [
    "Rakan",
    "Dana_K",
    "LamaS",
    "Jood",
    "Reem_RUH",
    "Shahad",
    "Layan",
    "Wejdan",
    "Aseel",
    "Taraf",
  ],
  treasure: ["Yazeed", "Khalid_M", "Majed", "Nasser77", "Abdulaziz", "Ziyad"],
};
/** The two who booked the weaving workshop and did not come. */
const ABSENT: readonly string[] = ["Khalid_M", "Wejdan"];

export async function writeSeats({ owner, clock, players }: Stage, trail: Trail): Promise<void> {
  for (const [session, names] of Object.entries(SEATS)) {
    const id = trail.sessions[session as SessionKey];
    const from = session === "sadu" ? clock.at(-1, "18:40") : clock.today(0.4);
    await owner.query(
      `INSERT INTO session_registration (organizer_id, event_id, session_id, enrollment_id, player_id, created_at)
       SELECT n.organizer_id, n.event_id, $2, n.id, n.player_id, greatest($4::timestamptz + w.place * interval '2 minutes', n.joined_at)
       FROM unnest($3::text[]) WITH ORDINALITY AS w(name, place)
       JOIN player p ON p.username = w.name JOIN enrollment n ON n.player_id = p.id AND n.event_id = $1`,
      [trail.eventId, id, names, from],
    );
  }
  await owner.query(
    `INSERT INTO session_attendance (organizer_id, event_id, session_id, enrollment_id, player_id, operator_id, walk_in, checked_in_at)
     SELECT r.organizer_id, r.event_id, r.session_id, r.enrollment_id, r.player_id, $3, false,
            $4::timestamptz + row_number() OVER (ORDER BY r.created_at) * interval '1 minute'
     FROM session_registration r JOIN player p ON p.id = r.player_id
     WHERE r.session_id = $1 AND NOT (p.username = ANY ($2))`,
    [trail.sessions.sadu, ABSENT, players.Fahad, clock.at(-1, "19:50")],
  );
}

/** The seventh lantern showed Faisal10 the hidden stage. */
export async function revealSecret({ owner }: Stage, trail: Trail, member: Member, at: Date) {
  await owner.query(
    `INSERT INTO category_reveal (organizer_id, event_id, enrollment_id, category_id, created_at)
     SELECT n.organizer_id, n.event_id, n.id, $2, $3 FROM enrollment n WHERE n.id = $1`,
    [member.enrollment, trail.stages.secret, at],
  );
}
