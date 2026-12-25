import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

/** Functions the API's role calls, each with a call an outsider could try. */
const DOORS: Readonly<Record<string, string>> = {
  accept_invite: "SELECT * FROM public.accept_invite('\\x00'::bytea, NULL)",
  accept_invite_new: "SELECT * FROM public.accept_invite_new('x', NULL)",
  admin_contact_return_open: `SELECT * FROM public.admin_contact_return_open(gen_random_uuid(), 'phone', '+966500000000',
    '\\x00'::bytea, '\\x00'::bytea, 'other', 'A note long enough', NULL)`,
  admin_contact_return_unsent: "SELECT public.admin_contact_return_unsent(gen_random_uuid(), NULL)",
  contact_return_confirm: "SELECT * FROM public.contact_return_confirm('\\x00'::bytea, NULL)",
  contact_return_view: "SELECT * FROM public.contact_return_view('\\x00'::bytea)",
  desk_find: "SELECT * FROM public.desk_find(gen_random_uuid(), 'x', NULL, NULL)",
  manual_awards: "SELECT * FROM public.manual_awards(gen_random_uuid(), NULL, 1)",
  operator_find_player:
    "SELECT * FROM public.operator_find_player(gen_random_uuid(), 'x', NULL, NULL)",
  owner_invite:
    "SELECT * FROM public.owner_invite('\\x00'::bytea, gen_random_uuid(), 'x', '\\x00'::bytea, 1, NULL)",
  purge_guest_lists: "SELECT public.purge_guest_lists(1)",
  remove_member:
    "SELECT * FROM public.remove_member('\\x00'::bytea, gen_random_uuid(), gen_random_uuid(), NULL)",
  support_view_log: "SELECT public.support_view_log(gen_random_uuid(), 'GET /x', '{}', NULL)",
  team_claim_device:
    "SELECT public.team_claim_device('\\x00'::bytea, gen_random_uuid(), 'screen', NULL, 'x', NULL)",
};

/** Functions only another function or a trigger runs: no role holds them. */
const HELPERS: Readonly<Record<string, string>> = {
  contact_changed_lately: "SELECT public.contact_changed_lately(gen_random_uuid(), 'phone', now())",
  contact_return_refusal:
    "SELECT public.contact_return_refusal(NULL, 'phone', '+966500000000', '\\x00'::bytea, now())",
  end_player_sign_ins: "SELECT public.end_player_sign_ins(gen_random_uuid(), NULL)",
  guest_list_days: "SELECT public.guest_list_days()",
  operator_search_audit:
    "SELECT public.operator_search_audit(gen_random_uuid(), 'desk', 'phone', true, NULL)",
  organizer_member_scope_devices: "SELECT public.organizer_member_scope_devices()",
  revoke_devices_outside:
    "SELECT public.revoke_devices_outside(gen_random_uuid(), gen_random_uuid(), '{}')",
};

/**
 * Who may run the functions that keep the records of support visits and operator searches, the ones that end a member's
 * devices (0240) and a guest list (0241), the ones that change who owns an organizer (0242), and the ones that give a
 * player an earlier contact back (0243): a door only the API's role, a helper nobody, and an outsider none of them.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the doors of the access records", () => {
  let db: TestDatabase;
  const calls = { ...DOORS, ...HELPERS };

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });

  it("grants each door to the API's role alone, once, and a helper to nobody", async () => {
    const { rows } = await db.owner.query(
      `SELECT proname AS name, has_function_privilege('questify_app', p.oid, 'EXECUTE') AS app,
              has_function_privilege('public', p.oid, 'EXECUTE') AS anyone
       FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND proname = ANY ($1) ORDER BY 1`,
      [Object.keys(calls)],
    );
    expect(rows).toEqual(
      Object.keys(calls)
        .toSorted()
        .map((name) => ({ name, app: name in DOORS, anyone: false })),
    );
  });

  it("refuses an outsider every one of them", async () => {
    for (const [name, sql] of Object.entries(calls)) {
      await expect(db.outsider.query(sql), name).rejects.toThrow(/permission denied/);
    }
  });
});
