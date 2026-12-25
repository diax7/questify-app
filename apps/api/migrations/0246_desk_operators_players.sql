-- What the prize desk, the operators' page and the players' page still asked for (order server-extras, points 5, 6 and 9,
-- and A, B, G and H). One read of everything that waits at a desk, each prize as a scan of its player shows it; the
-- prize's photo in the desk's answers; the full name for whoever awards points, by the rule of the scan (FR-1842); an
-- emailed operator invite goes by its masked address; the players' list by standing, one player of it, and a search that
-- begins with the whole name; whose each of the operators' latest actions was, and which prize.
-- No table, index, trigger, policy or table grant changes; one column of rows that exist is rewritten (the last part).
SET LOCAL lock_timeout = '10s';

-- ================================================================ the desk
DROP FUNCTION desk_lookup(uuid, uuid, integer);
DROP FUNCTION desk_find(uuid, text, text, uuid);
DROP FUNCTION desk_items(enrollment, uuid);

-- As 0047 with `picture`, the key of the reward's photo (rank prizes and quest rewards have none). Internal: its callers
-- checked the desk's seat. In PL/pgSQL now, so its plan is kept.
CREATE FUNCTION desk_items(found_n enrollment, me uuid)
  RETURNS TABLE (username text, avatar text, active boolean, hold text, redemption_id uuid, kind text, name_ar text,
                 name_en text, reserved_at timestamptz, reserved_until timestamptz, ready boolean, offered boolean,
                 offer_until timestamptz, rank integer, source text, picture text)
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT p.username, p.avatar, found_n.status IN ('active', 'banned'),
         (SELECT desk_hold(found_n, e) FROM event e WHERE e.id = found_n.event_id),
         d.id, coalesce(r.kind, k.kind, CASE WHEN i.id IS NOT NULL THEN 'item' END),
         coalesce(r.name_ar, k.name_ar, i.name_ar), coalesce(r.name_en, k.name_en, i.name_en), d.created_at,
         d.reserved_until, coalesce(d.collect_until > now(), false),
         coalesce(d.offer_by = me AND d.offer_until > now(), false), CASE WHEN d.offer_by = me THEN d.offer_until END,
         x.rank, CASE WHEN d.id IS NOT NULL THEN redemption_source(d) END, m.key
  FROM player p
  LEFT JOIN redemption d ON d.enrollment_id = found_n.id AND d.status = 'reserved'
  LEFT JOIN reward r ON r.id = d.reward_id
  LEFT JOIN rank_prize k ON k.id = d.rank_prize_id
  LEFT JOIN quest_item i ON i.id = d.quest_item_id
  LEFT JOIN result_place x ON x.redemption_id = d.id
  LEFT JOIN media_object m ON m.id = r.image AND m.event_id = r.event_id AND m.purpose = 'picture' AND m.state = 'stored'
  WHERE p.id = found_n.player_id
  ORDER BY d.created_at, d.id;
END $$;
REVOKE ALL ON FUNCTION desk_items(enrollment, uuid) FROM PUBLIC;

-- As 0047, one column more.
CREATE FUNCTION desk_lookup(target_event uuid, scanned uuid, scanned_version integer)
  RETURNS TABLE (username text, avatar text, active boolean, hold text, redemption_id uuid, kind text, name_ar text,
                 name_en text, reserved_at timestamptz, reserved_until timestamptz, ready boolean, offered boolean,
                 offer_until timestamptz, rank integer, source text, picture text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me      uuid := app_player_id();
  current integer;
  found_n enrollment%ROWTYPE;
BEGIN
  PERFORM desk_operator(target_event, me);
  IF scanned = me THEN
    RAISE EXCEPTION 'an operator cannot scan their own code' USING ERRCODE = 'OY409';
  END IF;
  SELECT p.my_qr_version INTO current FROM player p WHERE p.id = scanned;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not in this event' USING ERRCODE = 'QC404';
  END IF;
  IF current IS DISTINCT FROM scanned_version THEN
    RAISE EXCEPTION 'an earlier My QR' USING ERRCODE = 'OM422';
  END IF;
  SELECT * INTO found_n FROM enrollment n WHERE n.event_id = target_event AND n.player_id = scanned;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not in this event' USING ERRCODE = 'QC404';
  END IF;
  RETURN QUERY SELECT * FROM desk_items(found_n, me);
END $$;
REVOKE ALL ON FUNCTION desk_lookup(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION desk_lookup(uuid, uuid, integer) TO questify_app;

-- As 0240, one column more.
CREATE FUNCTION desk_find(target_event uuid, by_username text, by_phone text, request uuid DEFAULT NULL)
  RETURNS TABLE (username text, avatar text, active boolean, hold text, redemption_id uuid, kind text, name_ar text,
                 name_en text, reserved_at timestamptz, reserved_until timestamptz, ready boolean, offered boolean,
                 offer_until timestamptz, rank integer, source text, picture text)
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

-- Everything that waits at this event's desk, oldest first: the seat of the scan (desk_operator), each prize with the row a
-- scan of its player shows, and the full name the event shows its team. Left out: the operator's own prizes, which they
-- cannot hand over, and those whose pickup time is over with nobody at the desk, which nobody can (desk_hand_over).
-- `after_id` is the last prize of the page before; it may have been handed over since. Not one of this event's: the start.
CREATE FUNCTION desk_waiting(target_event uuid, after_id uuid, page integer)
  RETURNS TABLE (username text, avatar text, active boolean, hold text, redemption_id uuid, kind text, name_ar text,
                 name_en text, reserved_at timestamptz, reserved_until timestamptz, ready boolean, offered boolean,
                 offer_until timestamptz, rank integer, source text, picture text, full_name text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me uuid := app_player_id();
BEGIN
  PERFORM desk_operator(target_event, me);
  RETURN QUERY
  WITH waiting AS MATERIALIZED (
    SELECT d.id, d.created_at, n AS member
    FROM redemption d JOIN enrollment n ON n.id = d.enrollment_id AND n.event_id = d.event_id
    WHERE d.event_id = target_event AND d.status = 'reserved' AND n.player_id <> me
      AND (d.reserved_until > now() OR d.collect_until > now() OR d.offer_until > now())
      AND (after_id IS NULL
           OR NOT EXISTS (SELECT 1 FROM redemption c WHERE c.id = after_id AND c.event_id = target_event)
           OR (d.created_at, d.id) > (SELECT c.created_at, c.id FROM redemption c
                                      WHERE c.id = after_id AND c.event_id = target_event))
    ORDER BY d.created_at, d.id
    LIMIT least(greatest(page, 1), 100))
  SELECT i.*, staff_full_name(target_event, (w.member).player_id)
  FROM waiting w CROSS JOIN LATERAL desk_items(w.member, me) AS i
  WHERE i.redemption_id = w.id
  ORDER BY w.created_at, w.id;
END $$;
REVOKE ALL ON FUNCTION desk_waiting(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION desk_waiting(uuid, uuid, integer) TO questify_app;

-- ================================================================ awarding: whom the operator found
-- As 0240 with `full_name`, by the one rule of the scan's answer.
DROP FUNCTION operator_find_player(uuid, text, text, uuid);
CREATE FUNCTION operator_find_player(target_event uuid, by_username text, by_phone text, request uuid DEFAULT NULL)
  RETURNS TABLE (enrollment_id uuid, username text, avatar text, active boolean, full_name text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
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
  SELECT n.id, p.username, p.avatar, n.status = 'active', staff_full_name(target_event, p.id)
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

-- ================================================================ the players' list
-- As 0152 with two filters: `standing`, the players with this status or, for 'flagged', with an open case, and `one`, this
-- player only (the page of a person). Both read under the list's own rule: the caller's organizer and its editor's
-- events, else no row. A search begins with the player whose whole username is the text, wherever they stand in the
-- order of joining; the rest of the list goes on without them, so nobody comes twice.
DROP FUNCTION event_players(uuid, uuid, integer, text);
CREATE FUNCTION event_players(target uuid, after_id uuid, page integer, prefix text, standing text DEFAULT NULL,
                              one uuid DEFAULT NULL)
  RETURNS TABLE (enrollment_id uuid, username text, avatar text, status text, score bigint, joined_at timestamptz,
                 open_flag bigint, redeem_paused boolean, rehearsal boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  size  integer := least(greatest(page, 1), 100);
  exact uuid;
BEGIN
  IF prefix IS NOT NULL AND one IS NULL THEN
    SELECT n.id INTO exact FROM player p JOIN enrollment n ON n.player_id = p.id AND n.event_id = target
    WHERE username_fold(p.username) = username_fold(prefix);
    IF exact IS NOT NULL AND after_id IS NULL THEN
      RETURN QUERY SELECT * FROM event_players(target, NULL, 1, NULL, standing, exact);
      size := CASE WHEN FOUND THEN size - 1 ELSE size END;
    END IF;
  END IF;
  RETURN QUERY
  SELECT n.id, p.username, p.avatar, n.status, n.score, n.joined_at,
         (SELECT min(f.id) FROM flag f WHERE f.enrollment_id = n.id AND f.status = 'open'),
         n.redeem_paused_at IS NOT NULL,
         n.joined_via IS NOT DISTINCT FROM 'rehearsal'
  FROM event ev
  JOIN enrollment n ON n.event_id = ev.id
  JOIN player p ON p.id = n.player_id
  WHERE ev.id = target
    AND ev.organizer_id = app_organizer_id() AND in_event_scope(ev.id, app_event_scope())
    AND (standing IS NULL OR n.status = standing
         OR (standing = 'flagged'
             AND n.id IN (SELECT f.enrollment_id FROM flag f WHERE f.event_id = target AND f.status = 'open')))
    AND (one IS NULL OR n.id = one)
    AND (prefix IS NULL OR username_fold(p.username) LIKE
         replace(replace(replace(username_fold(left(prefix, 30)), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    AND n.id IS DISTINCT FROM exact
    AND (after_id IS NULL OR after_id = exact
         OR NOT EXISTS (SELECT 1 FROM enrollment c WHERE c.id = after_id AND c.event_id = target)
         OR (n.joined_at, n.id) > (SELECT c.joined_at, c.id FROM enrollment c
                                   WHERE c.id = after_id AND c.event_id = target))
  ORDER BY n.joined_at, n.id
  LIMIT size;
END $$;
REVOKE ALL ON FUNCTION event_players(uuid, uuid, integer, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_players(uuid, uuid, integer, text, text, uuid) TO questify_app;

-- ================================================================ the operators' latest actions
-- As 0111 with whom each action was for, `player` (null once that account is deleted), and the prize that was handed over or
-- cancelled, `rewardAr` and `rewardEn` (null for every other action). In PL/pgSQL now, so its plan is kept.
CREATE OR REPLACE FUNCTION operator_activity_recent(ev event, lim integer) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'at', r.at, 'action', r.action, 'operatorId', r.id, 'username', r.username, 'questId', r.quest_id,
             'titleAr', q.title_ar, 'titleEn', q.title_en, 'player', whom.username,
             'rewardAr', coalesce(w.name_ar, k.name_ar, i.name_ar), 'rewardEn', coalesce(w.name_en, k.name_en, i.name_en))
             ORDER BY r.at DESC, r.id), '[]'::jsonb)
    FROM (
      SELECT u.at, u.action, u.id, u.username, u.quest_id, u.enrollment_id, u.redemption_id
      FROM (
        SELECT o.id, p.username, e.at, operator_action_of(e.kind) AS action,
               CASE WHEN e.kind = 'quest' THEN e.quest_id END AS quest_id, e.enrollment_id, e.redemption_id
        FROM staff_assignment o JOIN player p ON p.id = o.player_id
        CROSS JOIN LATERAL (SELECT l.kind, l.quest_id, l.created_at AS at, l.enrollment_id, l.redemption_id
                            FROM ledger_entry l
                            WHERE l.event_id = ev.id AND l.operator_id = o.player_id
                            ORDER BY l.created_at DESC LIMIT lim) e
        WHERE o.event_id = ev.id
        UNION ALL
        SELECT o.id, p.username, s.at, 'review', NULL::uuid, s.enrollment_id, NULL::uuid
        FROM staff_assignment o JOIN player p ON p.id = o.player_id
        CROSS JOIN LATERAL (SELECT x.reviewed_at AS at, x.enrollment_id FROM submission x
                            WHERE x.event_id = ev.id AND x.reviewed_by_operator = o.player_id
                            ORDER BY x.reviewed_at DESC LIMIT lim) s
        WHERE o.event_id = ev.id
        UNION ALL
        SELECT o.id, p.username, a.at, 'answer', NULL::uuid, a.enrollment_id, NULL::uuid
        FROM staff_assignment o JOIN player p ON p.id = o.player_id
        CROSS JOIN LATERAL (SELECT x.closed_at AS at, x.enrollment_id FROM ticket x
                            WHERE x.event_id = ev.id AND x.answered_by_operator = o.player_id
                            ORDER BY x.closed_at DESC LIMIT lim) a
        WHERE o.event_id = ev.id) u
      ORDER BY u.at DESC, u.id LIMIT lim) r
    LEFT JOIN quest q ON q.id = r.quest_id
    LEFT JOIN enrollment n ON n.id = r.enrollment_id
    LEFT JOIN player whom ON whom.id = n.player_id
    LEFT JOIN redemption d ON d.id = r.redemption_id
    LEFT JOIN reward w ON w.id = d.reward_id
    LEFT JOIN rank_prize k ON k.id = d.rank_prize_id
    LEFT JOIN quest_item i ON i.id = d.quest_item_id);
END $$;
REVOKE ALL ON FUNCTION operator_activity_recent(event, integer) FROM PUBLIC;

-- ================================================================ operator invites sent by email
-- As 0189, but an invite sent by email is named by its masked address, whatever name the caller gives it: the address
-- itself is in `email` alone, which is emptied once the invite is over.
CREATE OR REPLACE FUNCTION create_operator_invites(target_event uuid, invite_kind text, invite_label text,
                                                   invite_email text, invite_abilities text[], how_many integer,
                                                   request uuid) RETURNS SETOF uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  target event;
  batch uuid;
  expiry timestamptz;
  open_count integer;
BEGIN
  target := operator_event_of(target_event);
  IF target.id IS NULL THEN
    RAISE EXCEPTION 'event not found' USING ERRCODE = 'ON404';
  END IF;
  IF NOT (app_is_owner(target.organizer_id) OR app_admin_id() IS NOT NULL) THEN
    RAISE EXCEPTION 'owner only' USING ERRCODE = 'OO403';
  END IF;
  IF event_status_now(target.status, target.starts_at, target.ends_at) NOT IN ('draft', 'scheduled', 'live') THEN
    RAISE EXCEPTION 'event closed' USING ERRCODE = 'OE409';
  END IF;
  IF (invite_kind = 'email') <> (invite_email IS NOT NULL) THEN
    RAISE EXCEPTION 'an email invite needs an email, and only it' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF how_many IS NULL OR how_many < 1 OR how_many > 100 OR (invite_kind = 'email' AND how_many <> 1) THEN
    RAISE EXCEPTION 'how many invites: 1 to 100, one per email' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  -- Serializes invite creation per event so the cap holds.
  PERFORM 1 FROM event WHERE id = target.id FOR NO KEY UPDATE;
  SELECT count(*) INTO open_count FROM operator_invite i
  WHERE i.event_id = target.id AND i.claimed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now();
  IF open_count + how_many > 500 THEN
    RAISE EXCEPTION 'too many open invites' USING ERRCODE = 'OI409';
  END IF;
  expiry := coalesce(target.ends_at, now() + interval '90 days');
  IF invite_kind = 'email' THEN
    expiry := least(expiry, now() + interval '7 days');
  END IF;
  batch := CASE WHEN how_many > 1 THEN gen_random_uuid() END;

  RETURN QUERY
  INSERT INTO operator_invite (organizer_id, event_id, kind, label, email, abilities, batch_id, created_by, expires_at)
  SELECT target.organizer_id, target.id, invite_kind,
         CASE WHEN invite_kind = 'email' THEN left(contact_masked(NULL, invite_email) ->> 'email', 60)
              WHEN how_many > 1 THEN btrim(invite_label) || ' ' || n ELSE btrim(invite_label) END,
         invite_email, invite_abilities, batch, app_staff_user_id(), expiry
  FROM generate_series(1, how_many) AS n
  RETURNING id;

  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, after, request_id)
  VALUES (CASE WHEN app_admin_id() IS NOT NULL THEN 'admin' ELSE 'staff' END,
          app_staff_user_id(), target.organizer_id, target.id,
          'operator.invite', 'event', target.id::text,
          jsonb_build_object('kind', invite_kind, 'count', how_many, 'abilities', to_jsonb(invite_abilities)), request);
END $$;

-- The invites that are there already take the same name.
UPDATE operator_invite SET label = left(contact_masked(NULL, label) ->> 'email', 60)
WHERE kind = 'email' AND strpos(label, '@') > 1;
