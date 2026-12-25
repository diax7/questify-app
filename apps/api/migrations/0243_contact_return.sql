-- Giving a player back an earlier contact (ADR-859), in two steps. Support opens the way: the phone number or email the
-- person names gets a link, good for 24 hours and one use. The person confirms on the web page the link opens: only then
-- the contact returns to the account in the place of the present one of its kind, and every sign-in ends.
--
-- `player_contact_return` (new) holds the one open way of a player. `admin_contact_return_open` and
-- `admin_contact_return_unsent` are support's doors, `contact_return_view` and `contact_return_confirm` the link's.
-- `contact_return_refusal` is the one check behind both steps, `contact_changed_lately` holds how far back support can go.
-- Restated: the reset (0155) shares the ending of every sign-in with the confirm and closes an open way; erasure (0241)
-- and the sweep (0184) remove the row; the console's record (0129) shows the last ten contact changes; the export of an
-- account's data (0129) lists the action once its way is used or over; the kind and its reasons (0122).
-- Deny by default: the table is RLS-forced with no policy and no grant, and every function is revoked from PUBLIC.
SET LOCAL lock_timeout = '10s';

-- ================================================================ the open way
CREATE TABLE player_contact_return (
  player_id  uuid PRIMARY KEY REFERENCES player (id) ON DELETE CASCADE,
  channel    text NOT NULL CHECK (channel IN ('phone', 'email')),
  -- In clear only while the way is open: it leaves the row the moment the way is used.
  contact    text CHECK (length(contact) BETWEEN 3 AND 254),
  contact_fp bytea NOT NULL CHECK (octet_length(contact_fp) = 32),
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  action_id  uuid NOT NULL REFERENCES player_admin_action (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  -- A used row stays until `expires_at`, so a person whose answer was lost sees that it is done.
  used_at    timestamptz,
  CHECK ((contact IS NULL) = (used_at IS NOT NULL)),
  -- The shapes a contact change accepts (0020), so what returns is always one the account can hold.
  CHECK (contact IS NULL OR (channel = 'phone' AND contact ~ '^\+9665[0-9]{8}$')
         OR (channel = 'email' AND contact = lower(contact) AND position('@' IN contact) > 1))
);
CREATE INDEX player_contact_return_action_idx ON player_contact_return (action_id);
ALTER TABLE player_contact_return ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_contact_return FORCE ROW LEVEL SECURITY;
REVOKE ALL ON player_contact_return FROM PUBLIC;

-- The day's tries for one player are counted here.
CREATE INDEX audit_log_contact_return_idx ON audit_log (target_id, at) WHERE action = 'player.give_back_contact';

-- ================================================================ the action and its reasons
ALTER TABLE player_admin_action DROP CONSTRAINT player_admin_action_kind_check;
ALTER TABLE player_admin_action ADD CONSTRAINT player_admin_action_kind_check
  CHECK (kind IN ('rename', 'reset_sign_in', 'contact_reveal', 'ban', 'lift_ban', 'revoke_tiers', 'restore_tiers',
                  'give_back_contact'));

-- As 0122, plus the reasons for giving a contact back (internal).
CREATE OR REPLACE FUNCTION player_action_note(action_kind text, code text, note text) RETURNS text
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
BEGIN
  IF code IS NULL OR NOT (code = ANY (CASE action_kind
       WHEN 'contact_reveal' THEN ARRAY['support_request', 'legal_request']
       WHEN 'rename' THEN ARRAY['offensive', 'impersonation', 'personal_data', 'spam', 'other']
       WHEN 'reset_sign_in' THEN ARRAY['lost_access', 'compromised', 'locked_out', 'other']
       WHEN 'ban' THEN ARRAY['cheating', 'abuse', 'spam', 'prize_fraud', 'terms']
       WHEN 'lift_ban' THEN ARRAY['appeal_upheld', 'mistake', 'other']
       WHEN 'revoke_tiers' THEN ARRAY['cheating', 'prize_fraud', 'abuse', 'other']
       WHEN 'restore_tiers' THEN ARRAY['appeal_upheld', 'mistake', 'other']
       WHEN 'give_back_contact' THEN ARRAY['compromised', 'lost_access', 'other']
       ELSE ARRAY[]::text[] END)) THEN
    RAISE EXCEPTION 'unknown reason code for %', action_kind USING ERRCODE = 'PA400';
  END IF;
  IF note IS NULL OR char_length(btrim(note)) NOT BETWEEN 10 AND 300
     OR note ~ '[[:cntrl:]\u2028\u2029\u202A-\u202E\u2066-\u2069]' THEN
    RAISE EXCEPTION 'a note of 10 to 300 characters is required' USING ERRCODE = 'PA400';
  END IF;
  RETURN btrim(note);
END $$;
REVOKE ALL ON FUNCTION player_action_note(text, text, text) FROM PUBLIC;

-- ================================================================ when a contact may return
-- Whether the account's phone number or email was added, replaced, returned or removed in the 90 days before `moment`,
-- or since: how far back support can give a contact back.
CREATE FUNCTION contact_changed_lately(holder uuid, method text, moment timestamptz) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM audit_log a
                 WHERE a.action = 'player.contact_change' AND a.target_id = holder::text
                   AND a.at >= moment - interval '90 days' AND a.after ->> 'channel' = method);
END $$;
REVOKE ALL ON FUNCTION contact_changed_lately(uuid, text, timestamptz) FROM PUBLIC;

-- Why this contact cannot return to the player now, or NULL when it can. The same answer when support opens the way and
-- when the person confirms: banned, locked (the App Review demo), unknown (it was never on this account), too_late (the
-- account's contact of that kind did not change in the 90 days before `moment`), taken (another account has it, or it
-- may not be used).
CREATE FUNCTION contact_return_refusal(p player, method text, contact_value text, fp bytea, moment timestamptz)
  RETURNS text
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  IF p.status IS DISTINCT FROM 'active' THEN
    RETURN 'banned';
  END IF;
  IF is_review_demo_player(p.id) THEN
    RETURN 'locked';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM player_fingerprint f WHERE f.player_id = p.id AND f.fingerprint = fp) THEN
    RETURN 'unknown';
  END IF;
  IF NOT contact_changed_lately(p.id, method, moment) THEN
    RETURN 'too_late';
  END IF;
  IF platform_marked(fp) OR EXISTS (SELECT 1 FROM review_demo d WHERE d.contact = contact_value)
     OR EXISTS (SELECT 1 FROM player_contact c
                WHERE c.player_id <> p.id AND ((method = 'phone' AND c.phone_e164 = contact_value)
                                               OR (method = 'email' AND c.email = contact_value))) THEN
    RETURN 'taken';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION contact_return_refusal(player, text, text, bytea, timestamptz) FROM PUBLIC;

-- ================================================================ support opens the way
-- Opens the way back for one earlier contact, or answers why not: `opened`, or present (it is on the account now), or
-- one of `contact_return_refusal`, or too_many (5 tries for a player in 24 hours; one whose message never left does not
-- count). Every try writes one audit entry with its outcome and the kind of contact, never the contact. An opened way
-- replaces an earlier one and has its action row. The API sends the link after this commits.
CREATE FUNCTION admin_contact_return_open(target uuid, method text, contact_value text, fp bytea, token bytea,
                                          reason_code text, note text, request uuid)
  RETURNS TABLE (outcome text, action_id uuid)
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me     uuid := console_admin();
  clean  text := player_action_note('give_back_contact', reason_code, note);
  p      player := player_for_admin(target, true);
  tries  integer;
  answer text;
  action uuid;
BEGIN
  SELECT coalesce(sum(CASE a.after ->> 'outcome' WHEN 'too_many' THEN 0 WHEN 'not_sent' THEN -1 ELSE 1 END), 0)
  INTO tries FROM audit_log a
  WHERE a.action = 'player.give_back_contact' AND a.target_id = p.id::text AND a.at > now() - interval '24 hours';
  IF tries >= 5 THEN
    answer := 'too_many';
  ELSIF EXISTS (SELECT 1 FROM player_contact c
                WHERE c.player_id = p.id AND ((method = 'phone' AND c.phone_e164 = contact_value)
                                              OR (method = 'email' AND c.email = contact_value))) THEN
    answer := 'present';
  ELSE
    answer := coalesce(contact_return_refusal(p, method, contact_value, fp, now()), 'opened');
  END IF;
  IF answer = 'opened' THEN
    INSERT INTO player_admin_action (player_id, admin_id, kind, reason_code, note)
    VALUES (p.id, me, 'give_back_contact', reason_code, clean) RETURNING id INTO action;
    INSERT INTO player_contact_return AS r (player_id, channel, contact, contact_fp, token_hash, action_id, expires_at)
    VALUES (p.id, method, contact_value, fp, token, action, now() + interval '24 hours')
    ON CONFLICT (player_id) DO UPDATE
      SET channel = EXCLUDED.channel, contact = EXCLUDED.contact, contact_fp = EXCLUDED.contact_fp,
          token_hash = EXCLUDED.token_hash, action_id = EXCLUDED.action_id, created_at = now(),
          expires_at = EXCLUDED.expires_at, used_at = NULL;
  END IF;
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, after, request_id)
  VALUES ('admin', me, 'player.give_back_contact', 'player', p.id::text,
          jsonb_strip_nulls(jsonb_build_object('outcome', answer, 'channel', method, 'reasonCode', reason_code,
                                               'actionId', action)), request);
  RETURN QUERY SELECT answer, action;
END $$;
REVOKE ALL ON FUNCTION admin_contact_return_open(uuid, text, text, bytea, bytea, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_contact_return_open(uuid, text, text, bytea, bytea, text, text, uuid) TO questify_app;

-- The link could not be sent: closes the way that action opened, with an audit entry, and the try does not count. A way
-- that was replaced, used or closed in between is left alone.
CREATE FUNCTION admin_contact_return_unsent(opened_by uuid, request uuid) RETURNS void
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me   uuid := console_admin();
  gone player_contact_return;
BEGIN
  DELETE FROM player_contact_return r WHERE r.action_id = opened_by AND r.used_at IS NULL RETURNING r.* INTO gone;
  IF gone.player_id IS NOT NULL THEN
    INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, after, request_id)
    VALUES ('admin', me, 'player.give_back_contact', 'player', gone.player_id::text,
            jsonb_build_object('outcome', 'not_sent', 'channel', gone.channel, 'actionId', opened_by), request);
  END IF;
END $$;
REVOKE ALL ON FUNCTION admin_contact_return_unsent(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_contact_return_unsent(uuid, uuid) TO questify_app;

-- ================================================================ ending every sign-in, shared
-- Ends every way into an account but its contacts: the open codes of its contacts (and of `also`, a contact about to
-- return), its open contact and deletion codes, every family with its device row, the sessions and the push devices.
-- Answers how many families held a live refresh token. The caller holds the player's deletion codes and then the
-- player's row, and sets `tokens_valid_after` with its last write.
CREATE FUNCTION end_player_sign_ins(holder uuid, also text) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  families integer;
BEGIN
  DELETE FROM player_login_challenge l
  WHERE l.contact = also
     OR l.contact IN (SELECT unnest(ARRAY[pc.phone_e164, pc.email]) FROM player_contact pc WHERE pc.player_id = holder);
  DELETE FROM player_contact_challenge WHERE player_id = holder;
  DELETE FROM player_deletion_challenge WHERE player_id = holder;
  families := end_player_families(holder);
  UPDATE player_session SET revoked_at = now() WHERE player_id = holder AND revoked_at IS NULL;
  DELETE FROM push_send s USING push_device d WHERE s.device_id = d.id AND d.player_id = holder;
  DELETE FROM push_device WHERE player_id = holder;
  RETURN families;
END $$;
REVOKE ALL ON FUNCTION end_player_sign_ins(uuid, text) FROM PUBLIC;

-- As 0155, with the ending in `end_player_sign_ins`; an open way back for an earlier contact closes too, and the
-- player's deletion codes are locked before the player, as erasure takes them (0166).
CREATE OR REPLACE FUNCTION admin_reset_player_sign_in(target uuid, reason_code text, note text, request uuid)
  RETURNS TABLE (action_id uuid, ended integer)
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me       uuid := console_admin();
  clean    text := player_action_note('reset_sign_in', reason_code, note);
  p        player;
  action   uuid;
  families integer;
BEGIN
  PERFORM 1 FROM player_deletion_challenge c WHERE c.player_id = target ORDER BY c.id FOR UPDATE;
  p := player_for_admin(target, true);
  DELETE FROM player_contact_return r WHERE r.player_id = p.id;
  families := end_player_sign_ins(p.id, NULL);
  UPDATE player SET tokens_valid_after = clock_timestamp() WHERE id = p.id;
  INSERT INTO player_admin_action (player_id, admin_id, kind, reason_code, note)
  VALUES (p.id, me, 'reset_sign_in', reason_code, clean) RETURNING id INTO action;
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, after, request_id)
  VALUES ('admin', me, 'player.reset_sign_in', 'player', p.id::text,
          jsonb_build_object('actionId', action, 'reasonCode', reason_code, 'endedFamilies', families), request);
  RETURN QUERY SELECT action, families;
END $$;
REVOKE ALL ON FUNCTION admin_reset_player_sign_in(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_reset_player_sign_in(uuid, text, text, uuid) TO questify_app;

-- ================================================================ the person's link
-- What a link opens, by its token's hash: `open` with the kind of contact and the masked contact, `taken` when another
-- account uses the contact now, `done` once it was used. No row for an unknown, ended or closed one.
CREATE FUNCTION contact_return_view(token bytea) RETURNS TABLE (state text, channel text, masked text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  link   player_contact_return;
  p      player;
  answer text;
BEGIN
  SELECT r.* INTO link FROM player_contact_return r WHERE r.token_hash = token AND r.expires_at > now();
  IF link.player_id IS NULL THEN
    RETURN;
  END IF;
  IF link.used_at IS NOT NULL THEN
    RETURN QUERY SELECT 'done'::text, link.channel, NULL::text;
    RETURN;
  END IF;
  SELECT x.* INTO p FROM player x WHERE x.id = link.player_id;
  answer := coalesce(contact_return_refusal(p, link.channel, link.contact, link.contact_fp, link.created_at), 'open');
  IF answer IN ('open', 'taken') THEN
    RETURN QUERY SELECT answer, link.channel,
      contact_masked(CASE WHEN link.channel = 'phone' THEN link.contact END,
                     CASE WHEN link.channel = 'email' THEN link.contact END) ->> link.channel;
  END IF;
END $$;
REVOKE ALL ON FUNCTION contact_return_view(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION contact_return_view(bytea) TO questify_app;

-- The person confirms: the contact returns in the place of the present one of its kind. The account's other contact
-- goes too when it was added or changed in the same 90 days; an older one stays. Every sign-in ends. Outcomes: returned
-- (with the contact, and the others to tell: those taken off and one that stays), done (used before: nothing changes),
-- taken (the way stays open), closed (unknown, ended, or the account is not active).
-- Lock order: the player's deletion codes, the player, the open way, the codes, the families with their devices, and
-- the contacts last; `tokens_valid_after` is the final write, so nothing signed in before the commit outlives it.
CREATE FUNCTION contact_return_confirm(token bytea, request uuid)
  RETURNS TABLE (outcome text, channel text, contact text, others text[])
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  who     uuid;
  p       player;
  link    player_contact_return;
  mine    player_contact;
  refusal text;
  second  text;
  other   text;
  leaves  boolean;
BEGIN
  SELECT r.player_id INTO who FROM player_contact_return r WHERE r.token_hash = token AND r.expires_at > now();
  PERFORM 1 FROM player_deletion_challenge c WHERE c.player_id = who ORDER BY c.id FOR UPDATE;
  SELECT x.* INTO p FROM player x WHERE x.id = who FOR NO KEY UPDATE;
  SELECT r.* INTO link FROM player_contact_return r WHERE r.token_hash = token AND r.expires_at > now() FOR UPDATE;
  IF link.player_id IS NULL THEN
    RETURN QUERY SELECT 'closed'::text, NULL::text, NULL::text, NULL::text[];
    RETURN;
  END IF;
  IF link.used_at IS NOT NULL THEN
    RETURN QUERY SELECT 'done'::text, link.channel, NULL::text, NULL::text[];
    RETURN;
  END IF;
  refusal := contact_return_refusal(p, link.channel, link.contact, link.contact_fp, link.created_at);
  IF refusal IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN refusal = 'taken' THEN 'taken' ELSE 'closed' END, link.channel, NULL::text,
                        NULL::text[];
    RETURN;
  END IF;
  second := CASE WHEN link.channel = 'phone' THEN 'email' ELSE 'phone' END;
  BEGIN
    PERFORM end_player_sign_ins(p.id, link.contact);
    -- Read once the codes are gone: a change of contact that was being confirmed has finished by now.
    SELECT pc.* INTO mine FROM player_contact pc WHERE pc.player_id = p.id FOR UPDATE;
    other := CASE WHEN link.channel = 'phone' THEN mine.email ELSE mine.phone_e164 END;
    leaves := other IS NOT NULL AND contact_changed_lately(p.id, second, link.created_at);
    INSERT INTO player_contact AS c (player_id, phone_e164, email)
    VALUES (p.id, CASE WHEN link.channel = 'phone' THEN link.contact WHEN NOT leaves THEN other END,
            CASE WHEN link.channel = 'email' THEN link.contact WHEN NOT leaves THEN other END)
    ON CONFLICT (player_id) DO UPDATE SET phone_e164 = EXCLUDED.phone_e164, email = EXCLUDED.email;
  EXCEPTION WHEN unique_violation THEN
    -- Somebody signed up with the contact at the same moment: nothing of this stays, and the way stays open.
    RETURN QUERY SELECT 'taken'::text, link.channel, NULL::text, NULL::text[];
    RETURN;
  END;
  UPDATE player_contact_return r SET used_at = now(), contact = NULL WHERE r.player_id = p.id;
  INSERT INTO audit_log (actor_type, action, target_type, target_id, after, request_id)
  SELECT 'system', 'player.contact_change', 'player', p.id::text,
         jsonb_build_object('channel', change.method, 'kind', change.kind, 'actionId', link.action_id), request
  FROM (VALUES (link.channel, 'returned', true), (second, 'removed', leaves)) AS change (method, kind, made)
  WHERE change.made;
  UPDATE player SET tokens_valid_after = clock_timestamp() WHERE id = p.id;
  RETURN QUERY SELECT 'returned'::text, link.channel, link.contact,
    array_remove(ARRAY[nullif(CASE WHEN link.channel = 'phone' THEN mine.phone_e164 ELSE mine.email END, link.contact),
                       other], NULL);
END $$;
REVOKE ALL ON FUNCTION contact_return_confirm(bytea, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION contact_return_confirm(bytea, uuid) TO questify_app;

-- ================================================================ restated around the open way
-- erase_rows(uuid, uuid[], bytea), as 0241, plus the open way back.
CREATE OR REPLACE FUNCTION erase_rows(me uuid, enrolled uuid[], key bytea) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM player_xp x WHERE x.player_id = me FOR UPDATE;
  DELETE FROM player_equipment WHERE player_id = me;
  PERFORM set_config('app.erasure','on',true);
  DELETE FROM player_item WHERE player_id = me;
  DELETE FROM souvenir_receipt WHERE player_id = me;
  PERFORM set_config('app.erasure','',true);
  -- The append-only histories let a DELETE through under this flag only, for this transaction.
  -- The ban's action row is deleted below; the player row stops pointing at it first (plan review).
  UPDATE player SET ban_action_id = NULL WHERE id = me AND ban_action_id IS NOT NULL;
  -- An open way back for an earlier contact holds that contact and names its action row.
  DELETE FROM player_contact_return WHERE player_id = me;
  PERFORM set_config('app.erasure', 'on', true);
  DELETE FROM username_history WHERE player_id = me;
  DELETE FROM player_acceptance WHERE player_id = me;
  DELETE FROM marketing_consent WHERE player_id = me;
  DELETE FROM player_admin_action WHERE player_id = me;
  PERFORM set_config('app.erasure', '', true);
  DELETE FROM marketing_state WHERE player_id = me;
  DELETE FROM player_preference WHERE player_id = me;
  DELETE FROM invitation_recipient WHERE player_id = me;
  DELETE FROM notice WHERE player_id = me;
  DELETE FROM notification WHERE player_id = me;
  -- Device rows first, in id order, as end_family takes them; otherwise erasure and a sign-out can deadlock.
  PERFORM 1 FROM player_sign_in_device WHERE player_id = me ORDER BY id FOR UPDATE;
  DELETE FROM push_send s USING push_device d WHERE s.device_id = d.id AND d.player_id = me;
  DELETE FROM push_device WHERE player_id = me;
  DELETE FROM push_topic_mute WHERE player_id = me;
  DELETE FROM push_topic_on WHERE player_id = me;
  DELETE FROM player_fingerprint WHERE player_id = me;
  DELETE FROM player_block WHERE blocker_id = me OR blocked_id = me;
  DELETE FROM content_report WHERE target_kind = 'username' AND target_id = me;
  UPDATE content_report SET reporter_id = NULL, note = NULL, marked = false WHERE reporter_id = me;
  -- Open sign-in codes for the account's contacts (they hold the contact in clear).
  DELETE FROM player_login_challenge l
  WHERE l.contact_key = key
     OR l.contact IN (SELECT unnest(ARRAY[pc.phone_e164, pc.email]) FROM player_contact pc WHERE pc.player_id = me);
  -- Every guest list that holds the account's phone number or email.
  DELETE FROM event_guest g USING player_contact pc
  WHERE pc.player_id = me
    AND ((g.kind = 'phone' AND g.value = pc.phone_e164) OR (g.kind = 'email' AND g.value = pc.email));
  DELETE FROM player_contact WHERE player_id = me;
  DELETE FROM player_contact_challenge WHERE player_id = me;
  DELETE FROM player_reauth_challenge WHERE player_id = me;
  DELETE FROM player_sign_in_device WHERE player_id = me;
  DELETE FROM player_session WHERE player_id = me;
  DELETE FROM player_refresh WHERE player_id = me;
  DELETE FROM player_deletion_challenge WHERE player_id = me;
  DELETE FROM staff_assignment WHERE player_id = me;
  DELETE FROM ticket WHERE player_id = me;
  DELETE FROM join_answer WHERE enrollment_id = ANY (enrolled);
  DELETE FROM flag WHERE enrollment_id = ANY (enrolled);
  DELETE FROM completion_position WHERE enrollment_id = ANY (enrolled);
  DELETE FROM meeting m WHERE m.scanner_enrollment = ANY (enrolled) OR m.shown_enrollment = ANY (enrolled);
  DELETE FROM meet_pass p WHERE p.enrollment_id = ANY (enrolled);
  UPDATE quest_completion SET device_id = NULL WHERE enrollment_id = ANY (enrolled) AND device_id IS NOT NULL;
  UPDATE ledger_note t SET reason = NULL
  FROM ledger_entry l WHERE l.id = t.entry_id AND l.enrollment_id = ANY (enrolled) AND t.reason IS NOT NULL;
  UPDATE enrollment n
  SET status = CASE WHEN n.status IN ('active', 'pending') THEN 'left' ELSE n.status END,
      waitlisted = false, goal_reward_id = NULL, redeem_paused_at = NULL
  WHERE n.id = ANY (enrolled);
  -- After the assignment delete and the enrollment update: the order accept_desk_sale locks in (T-612).
  UPDATE desk_sale s SET status = 'withdrawn', ended_at = now() WHERE s.operator_id = me AND s.status = 'offered';
  DELETE FROM desk_sale s WHERE s.enrollment_id = ANY (enrolled);
  UPDATE submission s
  SET body = NULL, reason = CASE WHEN s.reason_system THEN s.reason END, erased_at = now()
  WHERE s.enrollment_id = ANY (enrolled) AND s.erased_at IS NULL;
  DELETE FROM quest_vote WHERE enrollment_id = ANY (enrolled);
  DELETE FROM survey_response WHERE enrollment_id = ANY (enrolled);
  DELETE FROM category_bonus WHERE enrollment_id = ANY (enrolled);
  DELETE FROM category_reveal WHERE enrollment_id = ANY (enrolled);
  DELETE FROM quest_item_miss WHERE enrollment_id = ANY (enrolled);
  DELETE FROM passport_stamp WHERE enrollment_id = ANY (enrolled);
  DELETE FROM quiz_answer a USING quiz_attempt t WHERE t.id = a.attempt_id AND t.enrollment_id = ANY (enrolled);
  DELETE FROM game_round g WHERE g.enrollment_id = ANY (enrolled);
  -- Last: the staff_assignment delete above enqueues while the enrollments are still active (enqueue_souvenir_on_staff).
  DELETE FROM souvenir_work WHERE enrollment_id = ANY (enrolled);
  UPDATE player
  SET status = 'deleted', deleted_at = now(), username = NULL, birth_year = NULL, avatar = 'falcon',
      my_qr_version = my_qr_version + 1
  WHERE id = me;
END $$;
REVOKE ALL ON FUNCTION erase_rows(uuid, uuid[], bytea) FROM PUBLIC;

-- As 0184, plus the ways whose 24 hours are over (`n` counts them too). SKIP LOCKED as the rest: it never waits.
CREATE OR REPLACE FUNCTION sweep_player_sign_in() RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  cut      timestamptz := now() - interval '7 days';
  code_cut timestamptz := now() - interval '1 hour';
  seen     uuid[];
  held     uuid[];
  swept    uuid[];
  found    integer;
  n        integer := 0;
BEGIN
  DELETE FROM player_login_challenge WHERE id IN (
    SELECT l.id FROM player_login_challenge l
    WHERE greatest(l.expires_at, coalesce(l.signup_expires_at, l.expires_at)) < code_cut
    LIMIT 1000 FOR UPDATE SKIP LOCKED);
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  DELETE FROM player_contact_challenge WHERE id IN (
    SELECT c.id FROM player_contact_challenge c WHERE c.expires_at < code_cut LIMIT 1000 FOR UPDATE SKIP LOCKED);
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  DELETE FROM player_contact_return WHERE player_id IN (
    SELECT r.player_id FROM player_contact_return r WHERE r.expires_at < now() LIMIT 1000 FOR UPDATE SKIP LOCKED);
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  -- Sessions that never had a family (before 0013): no device row to take.
  DELETE FROM player_session WHERE id IN (
    SELECT s.id FROM player_session s
    WHERE least(s.revoked_at, s.expires_at) < cut AND s.refresh_family IS NULL
    LIMIT 1000 FOR UPDATE SKIP LOCKED);
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  SELECT coalesce(array_agg(DISTINCT w.family), '{}') INTO seen FROM (
    (SELECT r.family FROM player_refresh r WHERE least(r.revoked_at, r.used_at, r.expires_at) < cut LIMIT 500)
    UNION ALL
    (SELECT s.refresh_family FROM player_session s
     WHERE least(s.revoked_at, s.expires_at) < cut AND s.refresh_family IS NOT NULL LIMIT 500)
    UNION ALL
    (SELECT c.family FROM player_reauth_challenge c WHERE c.expires_at < code_cut LIMIT 500)
    UNION ALL
    (SELECT d.family FROM player_sign_in_device d WHERE d.ended_at < cut LIMIT 500)) w;
  SELECT coalesce(array_agg(h.family), '{}') INTO held FROM (
    SELECT d.family FROM player_sign_in_device d WHERE d.family = ANY (seen) FOR UPDATE SKIP LOCKED) h;
  SELECT held || coalesce(array_agg(f), '{}') INTO swept FROM unnest(seen) f
  WHERE NOT EXISTS (SELECT 1 FROM player_sign_in_device x WHERE x.family = f);
  -- Refresh before sessions, as end_family and rotation. A row's predecessor is always older than it (the successor was
  -- made when it was used), so it goes in the same delete; only a surviving row pointing at a removed one is cleared.
  UPDATE player_refresh SET replaced_by = NULL
  WHERE replaced_by IN (SELECT r.id FROM player_refresh r
                        WHERE r.family = ANY (swept) AND least(r.revoked_at, r.used_at, r.expires_at) < cut)
    AND least(revoked_at, used_at, expires_at) >= cut;
  DELETE FROM player_refresh r WHERE r.family = ANY (swept) AND least(r.revoked_at, r.used_at, r.expires_at) < cut;
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  DELETE FROM player_session s WHERE s.refresh_family = ANY (swept) AND least(s.revoked_at, s.expires_at) < cut;
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  DELETE FROM player_reauth_challenge c WHERE c.family = ANY (swept) AND c.expires_at < code_cut;
  GET DIAGNOSTICS found = ROW_COUNT;
  n := n + found;
  DELETE FROM player_sign_in_device d
  WHERE d.family = ANY (held)
    AND (d.ended_at < cut OR NOT EXISTS (SELECT 1 FROM player_refresh r WHERE r.family = d.family));
  GET DIAGNOSTICS found = ROW_COUNT;
  RETURN n + found;
END $$;
REVOKE ALL ON FUNCTION sweep_player_sign_in() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sweep_player_sign_in() TO questify_app;

-- As 0129: what Questify did to the account, without a way back that is still open; it is listed once it was used or
-- its time is over.
CREATE OR REPLACE FUNCTION data_export_support(target uuid) RETURNS jsonb
  LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'blocks', coalesce((SELECT jsonb_agg(jsonb_build_object('username', p.username, 'at', data_export_time(b.created_at))
                                         ORDER BY b.created_at)
                        FROM player_block b JOIN player p ON p.id = b.blocked_id
                        WHERE b.blocker_id = target AND p.status <> 'deleted'), '[]'),
    'notifications', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', o.kind, 'eventId', o.event_id,
                                                                   'params', o.params, 'at', data_export_time(n.created_at),
                                                                   'readAt', data_export_time(n.read_at))
                                                ORDER BY n.created_at, n.id)
                               FROM notification n JOIN notice o ON o.id = n.notice_id
                               WHERE n.player_id = target), '[]'),
    'tickets', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', t.kind, 'eventId', t.event_id, 'body', t.body,
                                                             'status', t.status, 'outcome', t.outcome, 'reply', t.reply,
                                                             'at', data_export_time(t.created_at),
                                                             'closedAt', data_export_time(t.closed_at))
                                          ORDER BY t.created_at, t.id)
                         FROM ticket t WHERE t.player_id = target), '[]'),
    'reportsMade', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                      'kind', r.target_kind, 'reason', r.reason, 'note', r.note, 'status', r.status,
                                      'outcome', r.outcome,
                                      'snapshot', CASE WHEN r.target_kind <> 'username' THEN r.snapshot END,
                                      'at', data_export_time(r.created_at)) ORDER BY r.created_at, r.id)
                             FROM content_report r WHERE r.reporter_id = target), '[]'),
    'questifyActions', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', a.kind, 'reasonCode', a.reason_code,
                                                                     'at', data_export_time(a.created_at))
                                                  ORDER BY a.created_at, a.id)
                                 FROM player_admin_action a
                                 WHERE a.player_id = target
                                   AND NOT EXISTS (SELECT 1 FROM player_contact_return r
                                                   WHERE r.action_id = a.id AND r.used_at IS NULL
                                                     AND r.expires_at > now())), '[]'),
    'history', coalesce((SELECT jsonb_agg(jsonb_build_object('action', a.action, 'at', data_export_time(a.at))
                                          ORDER BY a.at, a.id)
                         FROM audit_log a
                         WHERE a.target_type = 'player' AND a.target_id = target::text
                           AND (a.action IN ('player.signup', 'player.contact_change', 'player.qr_reset')
                                OR (a.action = 'player.data_export' AND a.after ->> 'source' = 'player'))), '[]'))
$$;
REVOKE ALL ON FUNCTION data_export_support(uuid) FROM PUBLIC;

-- As 0129, with the last ten contact changes, newest first (0129 showed the last one): support compares their dates
-- with what the person tells before a contact is given back.
CREATE OR REPLACE FUNCTION console_player_record(target uuid, request uuid) RETURNS jsonb
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me     uuid := console_admin();
  p      player;
  answer jsonb;
BEGIN
  SELECT x.* INTO p FROM player x WHERE x.id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such player' USING ERRCODE = 'PA404';
  END IF;
  IF p.status = 'deleted' THEN
    answer := jsonb_build_object('player', jsonb_build_object('id', p.id, 'status', p.status,
                                                              'createdAt', p.created_at, 'deletedAt', p.deleted_at));
  ELSE
    answer := jsonb_build_object(
      'player', jsonb_build_object(
        'id', p.id, 'username', p.username, 'avatar', p.avatar, 'status', p.status, 'createdAt', p.created_at,
        'level', coalesce((SELECT xp_level_of(x.xp) FROM player_xp x WHERE x.player_id = p.id), 1),
        'xp', coalesce((SELECT x.xp FROM player_xp x WHERE x.player_id = p.id), 0)),
      'contacts', coalesce((SELECT contact_masked(pc.phone_e164, pc.email)
                            FROM player_contact pc WHERE pc.player_id = p.id),
                           jsonb_build_object('phone', NULL, 'email', NULL)),
      'contactChanges', coalesce((SELECT jsonb_agg(jsonb_build_object('at', c.at,
                                                                      'channel', c.after ->> 'channel',
                                                                      'kind', c.after ->> 'kind')
                                                   ORDER BY c.at DESC, c.id DESC)
                                  FROM (SELECT * FROM audit_log a
                                        WHERE a.action = 'player.contact_change' AND a.target_id = p.id::text
                                        ORDER BY a.at DESC, a.id DESC LIMIT 10) c), '[]'::jsonb),
      'usernames', coalesce((SELECT jsonb_agg(jsonb_build_object('username', h.username, 'reason', h.reason,
                                                                 'changedAt', h.changed_at)
                                              ORDER BY h.changed_at DESC, h.id DESC)
                             FROM (SELECT * FROM username_history u WHERE u.player_id = p.id
                                   ORDER BY u.changed_at DESC, u.id DESC LIMIT 50) h), '[]'::jsonb),
      'events', console_player_events(p.id),
      'achievements', console_player_tiers(p.id),
      'sessions', (SELECT count(DISTINCT r.family)::integer FROM player_refresh r
                   WHERE r.player_id = p.id AND r.revoked_at IS NULL AND r.expires_at > now()
                     AND r.created_at > coalesce(p.tokens_valid_after, '-infinity'::timestamptz)),
      'actions', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                    'id', a.id, 'kind', a.kind, 'reasonCode', a.reason_code, 'note', a.note,
                                    'fromUsername', a.from_username, 'toUsername', a.to_username,
                                    'by', s.email, 'at', a.created_at) ORDER BY a.created_at DESC, a.id)
                           FROM (SELECT * FROM player_admin_action x WHERE x.player_id = p.id
                                 ORDER BY x.created_at DESC LIMIT 100) a
                           JOIN staff_user s ON s.id = a.admin_id), '[]'::jsonb))
      || console_player_flags_reports(p.id);
  END IF;
  answer := answer || jsonb_build_object('legalRequests', console_player_legal(p.id));
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, request_id)
  VALUES ('admin', me, 'console.player_read', 'player', p.id::text, request);
  RETURN answer;
END $$;
REVOKE ALL ON FUNCTION console_player_record(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION console_player_record(uuid, uuid) TO questify_app;
