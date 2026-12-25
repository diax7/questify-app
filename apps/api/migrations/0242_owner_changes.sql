-- Who owns an organizer changes only with a fresh sign-in (ADR-859). Three steps, each decided here: inviting the next
-- owner, handing over, and removing somebody who once owned the organizer. A session is fresh for 10 minutes after its
-- sign-in or after a code typed on it (`staff_session_fresh_until`, 0155), the same window as ending another session.
--
-- `owner_invite` (new) is the only way to an owner invite: the policy `invite_insert` (0008) now lets the API's role
-- write editor invites only. `accept_invite` (from 0008) takes the session's token hash, asks for a fresh session for an
-- owner invite, and answers who is to be told; the version without a session is dropped (replace, not deprecate; RUNBOOK
-- deploy note). `accept_invite_new` (from 0008) makes the account, and an owner invite then waits for the first sign-in.
-- `remove_member` (new) is the owner's only way to remove a member: the policy `member_delete` (0191) now lets the API's
-- role delete no row of a team but the caller's own editor row (leaving) and an admin's.
-- Owner invites that are open when this runs were sent before the rule: they are closed, each with its audit entry, and
-- the owner sends a new one.
-- Outcomes are answers, never errors, where the caller may simply be asked for the code: `reauth_required`.
SET LOCAL lock_timeout = '10s';

-- ================================================================ inviting the next owner
ALTER POLICY invite_insert ON organizer_invite
  WITH CHECK (role = 'editor' AND app_is_owner(organizer_id) AND invited_by = app_staff_user_id());

WITH closed AS (DELETE FROM organizer_invite i WHERE i.role = 'owner' RETURNING i.id, i.organizer_id)
INSERT INTO audit_log (actor_type, organizer_id, action, target_type, target_id, after)
SELECT 'system', c.organizer_id, 'organizer.member.invite_cancel', 'organizer_invite', c.id::text,
       jsonb_build_object('reason', 'fresh_sign_in')
FROM closed c;

-- Invites the next owner of the organizer in the caller's own seat, replacing an earlier owner invite and any invite to
-- the same address. Only the owner (QE403), and only from a fresh session. Outcomes: invited, reauth_required. Whether
-- the sender still owns the organizer is checked again when the invite is accepted (`apply_invite`).
CREATE FUNCTION owner_invite(session bytea, org uuid, address text, token bytea, valid_seconds integer, request uuid)
  RETURNS TABLE (outcome text, invite_id uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  here staff_session := staff_current_session(session);
  made uuid;
BEGIN
  IF org IS NULL OR org IS DISTINCT FROM app_organizer_id()
     OR NOT EXISTS (SELECT 1 FROM organizer_member m
                    WHERE m.organizer_id = org AND m.staff_user_id = here.staff_user_id AND m.role = 'owner') THEN
    RAISE EXCEPTION 'only the organizer''s owner invites the next one' USING ERRCODE = 'QE403';
  END IF;
  IF staff_session_fresh_until(here) IS NULL THEN
    RETURN QUERY SELECT 'reauth_required'::text, NULL::uuid;
    RETURN;
  END IF;
  DELETE FROM organizer_invite i WHERE i.organizer_id = org AND (i.role = 'owner' OR i.email = address);
  INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at)
  VALUES (org, address, 'owner', token, here.staff_user_id, now() + make_interval(secs => valid_seconds))
  RETURNING id INTO made;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type, target_id, after, request_id)
  VALUES ('staff', here.staff_user_id, org, 'organizer.owner.invite', 'organizer_invite', made::text,
          jsonb_build_object('role', 'owner', 'limitedToEvents', NULL), request);
  RETURN QUERY SELECT 'invited'::text, made;
END $$;
REVOKE ALL ON FUNCTION owner_invite(bytea, uuid, text, bytea, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION owner_invite(bytea, uuid, text, bytea, integer, uuid) TO questify_app;

-- ================================================================ handing over
-- As 0008, plus the session's token hash: an owner invite needs a fresh session (QI401), an editor invite any live one.
-- Answers the organizer, and for a handover the address of the person who owned it until now and of the new owner. A
-- handover first locks the owner's membership, then the accepting person's own, so it runs before or after somebody
-- leaving or being removed and never beside it, and the organizer is never without an owner.
DROP FUNCTION accept_invite(uuid);
CREATE FUNCTION accept_invite(session bytea, request uuid)
  RETURNS TABLE (org uuid, org_name text, former_owner text, new_owner text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  here   staff_session := staff_current_session(session);
  invite organizer_invite%ROWTYPE;
  former text;
BEGIN
  SELECT i.* INTO invite FROM organizer_invite i WHERE i.token_hash = app_invite_token_hash() FOR UPDATE;
  IF invite.id IS NULL OR invite.expires_at <= now() THEN
    RAISE EXCEPTION 'this invite has expired or was already used' USING ERRCODE = 'QI410';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM staff_user u
                 WHERE u.id = here.staff_user_id AND u.email = invite.email AND u.status = 'active') THEN
    RAISE EXCEPTION 'this invite was sent to another email address' USING ERRCODE = 'QI403';
  END IF;
  IF invite.role = 'owner' THEN
    IF staff_session_fresh_until(here) IS NULL THEN
      RAISE EXCEPTION 'taking over an organizer needs a fresh sign-in' USING ERRCODE = 'QI401';
    END IF;
    SELECT u.email INTO former FROM organizer_member m JOIN staff_user u ON u.id = m.staff_user_id
    WHERE m.organizer_id = invite.organizer_id AND m.role = 'owner'
    FOR UPDATE OF m;
    PERFORM 1 FROM organizer_member m
    WHERE m.organizer_id = invite.organizer_id AND m.staff_user_id = here.staff_user_id
    FOR UPDATE;
  END IF;
  PERFORM apply_invite(invite, here.staff_user_id, request);
  RETURN QUERY SELECT o.id, o.name, former, CASE WHEN invite.role = 'owner' THEN invite.email END
               FROM organizer o WHERE o.id = invite.organizer_id;
END $$;
REVOKE ALL ON FUNCTION accept_invite(bytea, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION accept_invite(bytea, uuid) TO questify_app;

-- As 0008, but an owner invite is not applied here: the link proves the mailbox, not a sign-in. The account is made, the
-- invite stays open, and its holder accepts it with `accept_invite` once the emailed code has signed them in. An invite
-- whose sender no longer owns the organizer still makes no account (QI410).
CREATE OR REPLACE FUNCTION accept_invite_new(new_password_hash text, request uuid, OUT staff_user_id uuid, OUT organizer_id uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  invite organizer_invite%ROWTYPE;
BEGIN
  SELECT i.* INTO invite FROM organizer_invite i WHERE i.token_hash = app_invite_token_hash() FOR UPDATE;
  IF invite.id IS NULL OR invite.expires_at <= now() THEN
    RAISE EXCEPTION 'this invite has expired or was already used' USING ERRCODE = 'QI410';
  END IF;
  IF new_password_hash IS NULL OR new_password_hash !~ '^\$argon2id\$' THEN
    RAISE EXCEPTION 'a new account needs an argon2id password hash' USING ERRCODE = 'check_violation';
  END IF;
  IF invite.role = 'owner' AND NOT EXISTS (
    SELECT 1 FROM organizer_member m
    WHERE m.organizer_id = invite.organizer_id AND m.staff_user_id = invite.invited_by AND m.role = 'owner'
  ) THEN
    RAISE EXCEPTION 'the person who sent this owner invite no longer owns the organizer' USING ERRCODE = 'QI410';
  END IF;
  INSERT INTO staff_user (email, password_hash) VALUES (invite.email, new_password_hash)
    RETURNING staff_user.id INTO staff_user_id;
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, request_id)
  VALUES ('staff', staff_user_id, 'staff.signup', 'staff_user', staff_user_id::text, request);
  IF invite.role = 'editor' THEN
    organizer_id := apply_invite(invite, staff_user_id, request);
  END IF;
END $$;
REVOKE ALL ON FUNCTION accept_invite_new(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION accept_invite_new(text, uuid) TO questify_app;

-- ================================================================ removing a member
ALTER POLICY member_delete ON organizer_member
  USING ((SELECT app_admin_id()) IS NOT NULL OR (staff_user_id = app_staff_user_id() AND role = 'editor'));

-- The owner removes an editor of the organizer in their own seat (QE403 for anyone else). Somebody who once owned it (the
-- audit log names every former owner since the first handover, and is never shortened) is removed from a fresh session
-- only; any other editor goes at once, so an account in the wrong hands is cut off without waiting for a code. An owner
-- invite that still waits for the removed person is closed with them, with its own audit entry. Outcomes: removed (with
-- the former owner's address, NULL for any other editor), not_found, reauth_required. Lock order: the person's invite,
-- the owner's membership, the person's, as in a handover.
CREATE FUNCTION remove_member(session bytea, org uuid, member uuid, request uuid)
  RETURNS TABLE (outcome text, org_name text, former_owner text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  here    staff_session := staff_current_session(session);
  waiting uuid;
  named   text;
  owned   boolean;
BEGIN
  SELECT i.id INTO waiting FROM organizer_invite i JOIN staff_user u ON u.email = i.email
  WHERE i.organizer_id = org AND org = app_organizer_id() AND u.id = member
  FOR UPDATE OF i;
  PERFORM 1 FROM organizer_member m
  WHERE m.organizer_id = org AND m.staff_user_id = here.staff_user_id AND m.role = 'owner'
  FOR SHARE;
  IF NOT FOUND OR org IS DISTINCT FROM app_organizer_id() THEN
    RAISE EXCEPTION 'only the organizer''s owner removes a member' USING ERRCODE = 'QE403';
  END IF;
  SELECT o.name INTO named FROM organizer o WHERE o.id = org;
  PERFORM 1 FROM organizer_member m
  WHERE m.organizer_id = org AND m.staff_user_id = member AND m.role = 'editor'
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, named, NULL::text;
    RETURN;
  END IF;
  owned := EXISTS (SELECT 1 FROM audit_log a
                   WHERE a.organizer_id = org AND a.action = 'organizer.owner.transfer'
                     AND a.before ->> 'owner' = member::text);
  IF owned AND staff_session_fresh_until(here) IS NULL THEN
    RETURN QUERY SELECT 'reauth_required'::text, named, NULL::text;
    RETURN;
  END IF;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type, target_id, request_id)
  VALUES ('staff', here.staff_user_id, org, 'organizer.member.remove', 'staff_user', member::text, request);
  DELETE FROM organizer_member m WHERE m.organizer_id = org AND m.staff_user_id = member AND m.role = 'editor';
  IF waiting IS NOT NULL THEN
    DELETE FROM organizer_invite i WHERE i.id = waiting;
    INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type, target_id, after, request_id)
    VALUES ('staff', here.staff_user_id, org, 'organizer.member.invite_cancel', 'organizer_invite', waiting::text,
            jsonb_build_object('reason', 'member_removed'), request);
  END IF;
  RETURN QUERY SELECT 'removed'::text, named, CASE WHEN owned THEN u.email END FROM staff_user u WHERE u.id = member;
END $$;
REVOKE ALL ON FUNCTION remove_member(bytea, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remove_member(bytea, uuid, uuid, uuid) TO questify_app;
