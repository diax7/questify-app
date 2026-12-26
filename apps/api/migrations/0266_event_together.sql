-- The event's common number (FR-407, ADR-339): how many quests everybody finished together, each player's first time of
-- a quest counted once, as the control room and the dashboard's wrap-up count them. It is kept with the results, when
-- nothing is paid any more, so that the winners' scene reads one number, however many players open it at once. A
-- player's story of the event says it from the reveal on, also to somebody who finished nothing.
SET LOCAL lock_timeout = '10s';

ALTER TABLE event_result ADD COLUMN quests_done integer CHECK (quests_done >= 0);
CREATE FUNCTION event_result_count() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  SELECT count(*) INTO NEW.quests_done FROM quest_completion c
  WHERE c.event_id = NEW.event_id AND c.occurrence = 1;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION event_result_count() FROM PUBLIC;
CREATE TRIGGER event_result_count BEFORE INSERT ON event_result FOR EACH ROW EXECUTE FUNCTION event_result_count();
-- Events whose results were confirmed before.
UPDATE event_result x SET quests_done = (SELECT count(*) FROM quest_completion c
                                         WHERE c.event_id = x.event_id AND c.occurrence = 1);
ALTER TABLE event_result ALTER COLUMN quests_done SET NOT NULL;

-- As 0263, plus the common number once the winners are known.
DROP FUNCTION event_recap(uuid, text[]);
CREATE FUNCTION event_recap(target uuid, switched_off text[] DEFAULT '{}')
RETURNS TABLE(status_now text, name jsonb, local_date text, city jsonb, rank integer, rank_state text,
              quests_done integer, souvenirs jsonb, together integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT st.now,
         jsonb_build_object('ar', coalesce(e.name_ar, e.name_en), 'en', coalesce(e.name_en, e.name_ar)),
         to_char(coalesce(e.starts_at, e.created_at) AT TIME ZONE e.timezone, 'YYYY-MM-DD'),
         CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('ar', c.name_ar, 'en', c.name_en) END,
         CASE WHEN r.revealed_at IS NOT NULL THEN f.rank END,
         CASE WHEN st.now NOT IN ('ended', 'archived') THEN 'live'
              WHEN r.revealed_at IS NULL THEN 'pending'
              WHEN f.rank IS NULL THEN 'unranked'
              ELSE 'final' END,
         lit_quests(n.id, e.id, switched_off),
         (SELECT coalesce(jsonb_agg(item_json(o.item_id)
                                    || jsonb_build_object('presentedBy', souvenir_presented_by(o.source_rule_id))
                                    ORDER BY o.earned_at, o.item_id), '[]'::jsonb)
          FROM player_item o
          WHERE o.player_id = n.player_id AND o.source = 'souvenir' AND o.source_event_id = e.id),
         CASE WHEN r.revealed_at IS NOT NULL THEN r.quests_done END
  FROM enrollment n JOIN event e ON e.id = n.event_id
  LEFT JOIN city c ON c.id = e.city_id
  LEFT JOIN event_result r ON r.event_id = e.id
  LEFT JOIN final_rank f ON f.event_id = e.id AND f.enrollment_id = n.id
  CROSS JOIN LATERAL (SELECT event_status_now(e.status, e.starts_at, e.ends_at) AS now) st
  WHERE n.event_id = target AND n.player_id = profile_player()
    AND n.status NOT IN ('pending', 'declined', 'banned', 'removed') AND n.joined_via IS DISTINCT FROM 'rehearsal';
END $$;
REVOKE ALL ON FUNCTION event_recap(uuid, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_recap(uuid, text[]) TO questify_app;
