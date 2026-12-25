import { createOrganizer, type Stage } from "#test/expedition/stage";
import type { Organizers } from "#test/expedition/side-build";

/** The three organizers and who works for them. Each starts their own, as the sign-up does. */
export async function seedOrganizers(stage: Stage): Promise<Organizers> {
  const { owner, staff, clock } = stage;
  const start = async (by: keyof Organizers, name: string, slug: string, since: Date) =>
    createOrganizer(stage, await stage.staffAs(by), { name, slug, since });
  const [najd, coast, dunes] = await Promise.all([
    start("owner", "Najd Lantern Society", "najd-lantern", clock.at(-150, "10:20")),
    start("coast", "Coral Coast Nights", "coral-coast", clock.at(-120, "13:45")),
    start("dunes", "Golden Dunes Club", "golden-dunes", clock.at(-6, "11:10")),
  ]);
  await owner.query(
    `INSERT INTO organizer_member (organizer_id, staff_user_id, role, created_at)
     VALUES ($1, $2, 'editor', $4), ($1, $3, 'editor', $5)`,
    [najd, staff.editor, staff.reviewer, clock.at(-140, "09:30"), clock.at(-60, "15:05")],
  );
  // Everyone's account is as old as their place in a team; Questify's own people were here first.
  await owner.query(
    `UPDATE staff_user u SET created_at = coalesce(
       (SELECT min(m.created_at) - interval '9 minutes' FROM organizer_member m WHERE m.staff_user_id = u.id), $1)`,
    [clock.at(-200, "09:00")],
  );
  const invites = [
    ["owner", najd, "designer@lantern.test"],
    ["coast", coast, "producer@lantern.test"],
  ] as const;
  for (const [by, orgId, email] of invites) {
    const team = await stage.staffAs(by);
    await team("POST", `/v1/organizers/${orgId}/invites`, { email, lang: "ar" });
  }
  return { owner: najd, coast, dunes };
}
