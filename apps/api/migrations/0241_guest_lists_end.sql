-- Guest lists end (ADR-859): an event's list is emptied a while after the event, and an account that is deleted leaves
-- every list it was on.

SET LOCAL lock_timeout = '10s';

-- ================================================================ after the event
-- How many days a guest list stays after its event ended: 30 until the console says otherwise (1 to 180). Internal.
CREATE FUNCTION guest_list_days() RETURNS integer
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN platform_tuning_int('guestListDays', 30, 1, 180);
END $$;
REVOKE ALL ON FUNCTION guest_list_days() FROM PUBLIC;

-- Empties the lists of events that ended that many days ago or more, the longest ago first, at most `batch` entries a run
-- (10 000 at most; a longer list takes several), whatever became of the event: a draft that never opened counts by its
-- dates too. The entries' tags go with them. Reads across organizers on purpose (a retention sweep, rules.md). Answers
-- how many entries went.
CREATE FUNCTION purge_guest_lists(batch integer) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  gone integer;
BEGIN
  DELETE FROM event_guest d WHERE d.id IN (
    SELECT g.id FROM event e JOIN event_guest g ON g.event_id = e.id
    WHERE e.ends_at <= now() - guest_list_days() * interval '1 day'
    ORDER BY e.ends_at, e.id LIMIT least(greatest(coalesce(batch, 10000), 1), 10000));
  GET DIAGNOSTICS gone = ROW_COUNT;
  RETURN gone;
END $$;
REVOKE ALL ON FUNCTION purge_guest_lists(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_guest_lists(integer) TO questify_app;

-- ================================================================ with the account
-- erase_rows(uuid, uuid[], bytea), as 0155, plus the guest lists that hold the account's phone number or email.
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
