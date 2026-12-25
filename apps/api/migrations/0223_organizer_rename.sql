-- An owner changes the organizer's name (plan docs/plans/2026-12-24-console-server.md, section 7). One new function; no
-- table, index, trigger, policy or table grant changes. The API's role may still only read `organizer`: this function is
-- the only way to a new name.
--
-- `organizer_rename(org, name, request)` is for the owner of the organizer in the caller's own seat, never for another
-- organizer, an editor, a player or support (QE403), and not while Questify has paused the organizer (ES423, as every
-- other write). The API has already cleaned the name (`checkOrganizerName`: no address in it, no hidden characters); the
-- length is checked again here. The same name again changes nothing and writes nothing. A change is audited as
-- `organizer.rename` with the name before and after, which the console shows in that organizer's history: a new name
-- reaches players at once, so Questify must be able to see one that poses as somebody else. The slug, the links and the
-- join codes do not change.
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION organizer_rename(org uuid, new_name text, request uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me     uuid := app_staff_user_id();
  before organizer%ROWTYPE;
BEGIN
  IF me IS NULL OR org IS NULL OR org IS DISTINCT FROM app_organizer_id()
     OR NOT EXISTS (SELECT 1 FROM organizer_member m
                    WHERE m.organizer_id = org AND m.staff_user_id = me AND m.role = 'owner') THEN
    RAISE EXCEPTION 'only the organizer''s owner changes its name' USING ERRCODE = 'QE403';
  END IF;
  SELECT o.* INTO before FROM organizer o WHERE o.id = org FOR NO KEY UPDATE;
  IF before.status = 'paused' THEN
    RAISE EXCEPTION 'Questify has paused this organizer' USING ERRCODE = 'ES423';
  END IF;
  IF new_name IS NULL OR new_name <> btrim(new_name) OR char_length(new_name) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'a name has 2 to 80 characters' USING ERRCODE = 'check_violation';
  END IF;
  IF new_name = before.name THEN
    RETURN before.name;
  END IF;
  UPDATE organizer o SET name = new_name WHERE o.id = org;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type, target_id, before, after, request_id)
  VALUES ('staff', me, org, 'organizer.rename', 'organizer', org::text, jsonb_build_object('name', before.name),
          jsonb_build_object('name', new_name), request);
  RETURN new_name;
END $$;
REVOKE ALL ON FUNCTION organizer_rename(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION organizer_rename(uuid, text, uuid) TO questify_app;
