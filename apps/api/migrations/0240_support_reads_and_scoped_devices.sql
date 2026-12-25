-- Records and limits that follow the person: a support visit's reads are recorded for both kinds of visit, the points
-- report names Questify support instead of an admin, a device ends with its member's access to the event, and an
-- operator's search by phone number leaves one row.

SET LOCAL lock_timeout = '10s';

-- ================================================================ support reads, both kinds (restates 0135)
-- One `support.viewed` row per grant, route pattern and path ids, unless the same three were logged in the last 60
-- seconds. Only the grant's own admin, an active platform admin, on a live grant, a `view` or an `edit` one. `route` is
-- the pattern below the organizer prefix (never the concrete URL or a query string): a GET or HEAD, or the one read that
-- needs a body, the bulk award's preview. `ids` holds at most 4 UUID values. QA422 for anything else; SG404 when the
-- grant is not this admin's live one.
CREATE OR REPLACE FUNCTION support_view_log(target uuid, route text, ids jsonb, request uuid) RETURNS boolean
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  staff uuid := app_staff_user_id();
  g     support_grant%ROWTYPE;
BEGIN
  IF route IS NULL
     OR (route !~ '^(GET|HEAD) /[a-zA-Z0-9/:_-]{1,200}$' AND route <> 'POST /events/:eventId/bulk-awards/preview') THEN
    RAISE EXCEPTION 'bad route' USING ERRCODE = 'QA422';
  END IF;
  IF ids IS NULL OR jsonb_typeof(ids) <> 'object'
     OR (SELECT count(*) FROM jsonb_each(ids)) > 4
     OR EXISTS (SELECT 1 FROM jsonb_each(ids) e
                WHERE e.key !~ '^[a-zA-Z]{1,40}$' OR jsonb_typeof(e.value) <> 'string'
                   OR (e.value #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') THEN
    RAISE EXCEPTION 'bad ids' USING ERRCODE = 'QA422';
  END IF;
  SELECT gr.* INTO g
  FROM support_grant gr JOIN staff_user s ON s.id = gr.admin_id
  WHERE gr.id = target AND gr.admin_id = staff AND gr.closed_at IS NULL
    AND gr.expires_at > now() AND s.platform_role = 'admin' AND s.status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no live grant of yours' USING ERRCODE = 'SG404';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(target::text || route || ids::text, 0));
  IF EXISTS (SELECT 1 FROM audit_log a
             WHERE a.action = 'support.viewed' AND a.target_id = target::text AND a.at > now() - interval '60 seconds'
               AND a.after = jsonb_build_object('route', route, 'ids', ids)) THEN
    RETURN false;
  END IF;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, after, request_id)
  VALUES ('admin', staff, g.organizer_id, g.event_id, 'support.viewed', 'support_grant', target::text,
          jsonb_build_object('route', route, 'ids', ids), request);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION support_view_log(uuid, text, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support_view_log(uuid, text, jsonb, uuid) TO questify_app;

-- ================================================================ who gave the points (restates 0160)
-- As 0160, with the staff member read through `staff_shown` like every other actor the dashboard shows (0114, Q-374): work
-- done under a support grant shows the marker `questify-support`, never an admin's address.
CREATE OR REPLACE FUNCTION manual_awards(target_event uuid, before_id bigint, page integer)
  RETURNS TABLE (id bigint, at timestamptz, kind text, points bigint, score_delta bigint, balance_delta bigint,
                 reverses bigint, enrollment_id uuid, username text, quest_id uuid, title_ar text, title_en text,
                 reason text, bulk_id uuid, by_operator text, by_staff text, removed boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev   event := award_event_of(target_event);
  size integer := least(greatest(coalesce(page, 50), 1), 100);
BEGIN
  RETURN QUERY
  WITH lines AS (
    (SELECT n.entry_id, coalesce(n.reason, b.reason) AS reason, n.bulk_id
     FROM ledger_note n LEFT JOIN bulk_award b ON b.id = n.bulk_id
     WHERE n.event_id = ev.id AND (before_id IS NULL OR n.entry_id < before_id)
     ORDER BY n.entry_id DESC LIMIT size)
    UNION ALL
    (SELECT a.id, NULL::text, NULL::uuid
     FROM quest_points_change c JOIN ledger_entry a ON a.points_change_id = c.id AND a.kind = 'adjust'
     WHERE c.event_id = ev.id AND (before_id IS NULL OR a.id < before_id)
     ORDER BY a.id DESC LIMIT size))
  SELECT l.id, l.created_at, l.kind, coalesce(r.score_delta, l.score_delta), l.score_delta, l.balance_delta,
         l.reverses, l.enrollment_id, p.username, l.quest_id, q.title_ar, q.title_en, x.reason,
         x.bulk_id, op.username, staff_shown(su.id, ev.organizer_id),
         EXISTS (SELECT 1 FROM ledger_entry y WHERE y.reverses = l.id)
  FROM lines x
  JOIN ledger_entry l ON l.id = x.entry_id
  JOIN enrollment e ON e.id = l.enrollment_id
  JOIN player p ON p.id = e.player_id
  LEFT JOIN ledger_entry r ON r.id = l.reverses
  LEFT JOIN quest q ON q.id = l.quest_id
  LEFT JOIN player op ON op.id = l.operator_id
  LEFT JOIN staff_user su ON su.id = l.staff_user_id
  ORDER BY l.id DESC
  LIMIT size;
END $$;
REVOKE ALL ON FUNCTION manual_awards(uuid, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION manual_awards(uuid, bigint, integer) TO questify_app;

-- ================================================================ a member's devices follow their events
-- Revokes the active devices a member paired on events outside `scope`, audited `device.revoke` like a removal's (0057).
-- An event that is already gone took its devices with it. Internal.
CREATE FUNCTION revoke_devices_outside(org uuid, staff uuid, scope uuid[]) RETURNS void
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  WITH revoked AS (
    UPDATE paired_device d SET status = 'revoked', revoked_at = now()
    WHERE d.status = 'active' AND d.organizer_id = org AND d.paired_by_staff = staff
      AND NOT (d.event_id = ANY (scope))
      AND EXISTS (SELECT 1 FROM event e WHERE e.id = d.event_id)
    RETURNING d.*)
  INSERT INTO audit_log (actor_type, organizer_id, event_id, action, target_type, target_id, before)
  SELECT 'system', r.organizer_id, r.event_id, 'device.revoke', 'paired_device', r.id::text,
         jsonb_build_object('reason', 'member_scope', 'kind', r.kind, 'label', r.label, 'questId', r.quest_id)
  FROM revoked r;
END $$;
REVOKE ALL ON FUNCTION revoke_devices_outside(uuid, uuid, uuid[]) FROM PUBLIC;

CREATE FUNCTION organizer_member_scope_devices() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM revoke_devices_outside(NEW.organizer_id, NEW.staff_user_id, NEW.event_scope);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION organizer_member_scope_devices() FROM PUBLIC;
CREATE TRIGGER organizer_member_scope_devices AFTER UPDATE OF event_scope ON organizer_member
  FOR EACH ROW WHEN (NEW.event_scope IS NOT NULL AND NEW.event_scope IS DISTINCT FROM OLD.event_scope)
  EXECUTE FUNCTION organizer_member_scope_devices();

-- Members limited before this migration.
DO $$ BEGIN
  PERFORM revoke_devices_outside(m.organizer_id, m.staff_user_id, m.event_scope)
  FROM organizer_member m WHERE m.event_scope IS NOT NULL;
END $$;

-- An owner or editor claims a code from the Devices page (any kind). AN404 outside the caller's event. Restates 0057: the
-- caller's membership is held FOR SHARE first, as an operator's assignment is, so a removal or a new limit waits for the
-- claim and finds its device, or the claim waits and is judged by the limit that now holds.
CREATE OR REPLACE FUNCTION team_claim_device(code bytea, target_event uuid, device_kind text, target_quest uuid,
                                             device_label text, request uuid) RETURNS uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev         event%ROWTYPE;
  label_text text;
BEGIN
  PERFORM 1 FROM organizer_member m
  WHERE m.organizer_id = app_organizer_id() AND m.staff_user_id = app_staff_user_id()
  FOR SHARE;
  ev := award_event_of(target_event);
  label_text := device_claim_check(ev, device_kind, target_quest, device_label);
  RETURN make_device(code, ev, device_kind, target_quest, label_text, NULL, app_staff_user_id(), request);
END $$;
REVOKE ALL ON FUNCTION team_claim_device(bytea, uuid, text, uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION team_claim_device(bytea, uuid, text, uuid, text, uuid) TO questify_app;

-- ================================================================ an operator's search by phone number
-- One `operator.player_search` row: who searched (the assignment, and its player, who outlives it), the event, where in
-- operator mode (`award` or `desk`), the kind of contact, and whether it named a member. Never the contact, nor whom it
-- named. Internal.
CREATE FUNCTION operator_search_audit(assignment uuid, door text, contact text, named boolean, request uuid) RETURNS void
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO audit_log (actor_type, organizer_id, event_id, action, target_type, target_id, after, request_id)
  SELECT 'system', sa.organizer_id, sa.event_id, 'operator.player_search', 'staff_assignment', sa.id::text,
         jsonb_build_object('player', sa.player_id, 'door', door, 'by', contact, 'found', named), request
  FROM staff_assignment sa WHERE sa.id = assignment;
END $$;
REVOKE ALL ON FUNCTION operator_search_audit(uuid, text, text, boolean, uuid) FROM PUBLIC;

-- FR-308: find one member of the event by exact username (folded like the unique index) or exact Saudi mobile. Only
-- for an operator with the award ability (OP403 / OA403). `active` only: an operator is never told who is banned.
-- Restates 0030: a search by phone number writes its row.
DROP FUNCTION operator_find_player(uuid, text, text);
CREATE FUNCTION operator_find_player(target_event uuid, by_username text, by_phone text, request uuid DEFAULT NULL)
  RETURNS TABLE (enrollment_id uuid, username text, avatar text, active boolean)
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me         uuid := app_player_id();
  assignment staff_assignment%ROWTYPE;
  hit        boolean;
BEGIN
  SELECT * INTO assignment FROM staff_assignment sa WHERE sa.event_id = target_event AND sa.player_id = me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not an operator of this event' USING ERRCODE = 'OP403';
  END IF;
  IF NOT ('award' = ANY (assignment.abilities)) THEN
    RAISE EXCEPTION 'awarding is off for this operator' USING ERRCODE = 'OA403';
  END IF;
  IF (by_username IS NULL) = (by_phone IS NULL) THEN
    RAISE EXCEPTION 'search by username or by phone' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  RETURN QUERY
  SELECT n.id, p.username, p.avatar, n.status = 'active'
  FROM enrollment n
  JOIN player p ON p.id = n.player_id
  LEFT JOIN player_contact pc ON pc.player_id = p.id
  WHERE n.event_id = target_event AND n.status <> 'removed'
    AND ((by_username IS NOT NULL AND username_fold(p.username) = username_fold(by_username))
         OR (by_phone IS NOT NULL AND pc.phone_e164 = by_phone))
  LIMIT 1;
  hit := FOUND;
  IF by_phone IS NOT NULL THEN
    PERFORM operator_search_audit(assignment.id, 'award', 'phone', hit, request);
  END IF;
END $$;
REVOKE ALL ON FUNCTION operator_find_player(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION operator_find_player(uuid, text, text, uuid) TO questify_app;

-- FR-1848: the desk's search when My QR will not scan. Restates 0047: a search by phone number writes its row. One that
-- names the operator is refused (OY409) and writes none: it tells them nothing they do not hold.
DROP FUNCTION desk_find(uuid, text, text);
CREATE FUNCTION desk_find(target_event uuid, by_username text, by_phone text, request uuid DEFAULT NULL)
  RETURNS TABLE (username text, avatar text, active boolean, hold text, redemption_id uuid, kind text, name_ar text,
                 name_en text, reserved_at timestamptz, reserved_until timestamptz, ready boolean, offered boolean,
                 offer_until timestamptz, rank integer, source text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me         uuid := app_player_id();
  assignment staff_assignment := desk_operator(target_event, me);
  found_n    enrollment%ROWTYPE;
  hit        boolean;
BEGIN
  IF (by_username IS NULL) = (by_phone IS NULL) THEN
    RAISE EXCEPTION 'search by username or by phone' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  SELECT n.* INTO found_n
  FROM enrollment n
  JOIN player p ON p.id = n.player_id
  LEFT JOIN player_contact pc ON pc.player_id = p.id
  WHERE n.event_id = target_event AND n.status <> 'removed'
    AND ((by_username IS NOT NULL AND username_fold(p.username) = username_fold(by_username))
         OR (by_phone IS NOT NULL AND pc.phone_e164 = by_phone))
  LIMIT 1;
  hit := FOUND;
  IF hit AND found_n.player_id = me THEN
    RAISE EXCEPTION 'an operator cannot find themselves at the desk' USING ERRCODE = 'OY409';
  END IF;
  IF by_phone IS NOT NULL THEN
    PERFORM operator_search_audit(assignment.id, 'desk', 'phone', hit, request);
  END IF;
  IF hit THEN
    RETURN QUERY SELECT * FROM desk_items(found_n, me);
  END IF;
END $$;
REVOKE ALL ON FUNCTION desk_find(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION desk_find(uuid, text, text, uuid) TO questify_app;
