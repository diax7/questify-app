-- An operator's limit to some quests is the owner's word (FR-908), so it stays when a quest in it is deleted: the rows
-- of staff_assignment_quest go with the operator, or when the owner chooses anew. A row whose quest is gone allows
-- nothing; no row means every quest.
--
-- set_operator takes the event's quests and, beside them, what already stands in this operator's limit: another right
-- is saved without touching the limit.
--
-- The API of the release before goes on working: it reads and writes the limit through the same functions. The change
-- waits for a short lock on staff_assignment_quest and quest. The index only served the reference.
SET LOCAL lock_timeout = '10s';

ALTER TABLE staff_assignment_quest DROP CONSTRAINT staff_assignment_quest_quest_id_event_id_fkey;
DROP INDEX staff_assignment_quest_quest_idx;

-- Last body: 0189. New: the limit that stands is read first, and its ids are taken as they are.
CREATE OR REPLACE FUNCTION set_operator(target_event uuid, target uuid, new_abilities text[],
                                        new_can_play boolean, new_quests uuid[], request uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  target_ev event;
  found staff_assignment;
  old_quests uuid[];
  wanted uuid[];
BEGIN
  target_ev := operator_event_of(target_event);
  IF target_ev.id IS NULL THEN
    RETURN 'not_found';
  END IF;
  SELECT * INTO found FROM staff_assignment sa WHERE sa.id = target AND sa.event_id = target_ev.id FOR UPDATE;
  IF found.id IS NULL THEN
    RETURN 'not_found';
  END IF;
  IF NOT (app_is_owner(target_ev.organizer_id) OR app_admin_id() IS NOT NULL) THEN
    RETURN 'not_owner';
  END IF;
  IF new_abilities IS NULL OR new_can_play IS NULL OR new_quests IS NULL THEN
    RAISE EXCEPTION 'abilities, may play and quests are required' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  SELECT coalesce(array_agg(DISTINCT q ORDER BY q), '{}') INTO wanted FROM unnest(new_quests) AS q;
  SELECT coalesce(array_agg(quest_id ORDER BY quest_id), '{}') INTO old_quests
  FROM staff_assignment_quest WHERE assignment_id = found.id;
  IF EXISTS (SELECT 1 FROM unnest(wanted) AS w(id)
             WHERE (w.id = ANY (old_quests)) IS NOT TRUE
               AND NOT EXISTS (SELECT 1 FROM quest q WHERE q.id = w.id AND q.event_id = target_ev.id)) THEN
    RETURN 'bad_quest';
  END IF;
  IF found.abilities @> new_abilities AND found.abilities <@ new_abilities AND found.can_play = new_can_play
     AND old_quests = wanted THEN
    RETURN 'unchanged';
  END IF;
  UPDATE staff_assignment SET abilities = (SELECT coalesce(array_agg(DISTINCT a ORDER BY a), '{}')
                                           FROM unnest(new_abilities) AS a),
                              can_play = new_can_play
  WHERE id = found.id;
  DELETE FROM staff_assignment_quest WHERE assignment_id = found.id;
  INSERT INTO staff_assignment_quest (assignment_id, event_id, quest_id)
  SELECT found.id, target_ev.id, q FROM unnest(wanted) AS q;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before, after,
                         request_id)
  VALUES (CASE WHEN app_admin_id() IS NOT NULL THEN 'admin' ELSE 'staff' END,
          app_staff_user_id(), target_ev.organizer_id,
          target_ev.id, 'operator.update', 'staff_assignment', found.id::text,
          jsonb_build_object('abilities', to_jsonb(found.abilities), 'canPlay', found.can_play, 'quests',
                             to_jsonb(old_quests)),
          jsonb_build_object('abilities', to_jsonb(new_abilities), 'canPlay', new_can_play, 'quests', to_jsonb(wanted)),
          request);
  RETURN 'changed';
END $$;
