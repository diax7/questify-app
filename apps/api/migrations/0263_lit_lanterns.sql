-- One count of lanterns (ADR-881): a quest's lantern burns from its first payment on. Home, the list of quests and the
-- story of an event say the same number. In a stage that starts again it is the number of its present day or week, and
-- once the event is over of its last (ADR-901).
--
-- lit_quests counts them for one member by the rule of member_event_quests, so also for a member who has left. What the
-- list does not show counts nowhere: a hidden or deleted quest, a stage the member has not found, a flash quest that is
-- over, and a kind of quest that is switched off. A quest whose points were taken back stays done, and counts.
--
-- The API of the release before goes on working: it calls event_recap with the event alone, and reads the same columns.
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION lit_quests(member uuid, target uuid, switched_off text[]) RETURNS integer
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  lit integer;
BEGIN
  SELECT count(*) INTO lit
  FROM category c JOIN quest q ON q.category_id = c.id AND q.event_id = target
  WHERE c.event_id = target AND q.visible AND q.type <> ALL (switched_off) AND flash_shown(q)
    AND sees_category(member, c) AND quest_done(member, q.id);
  RETURN lit;
END $$;
REVOKE ALL ON FUNCTION lit_quests(uuid, uuid, text[]) FROM PUBLIC;

-- Last body: 0143. New: plpgsql, the kinds that are switched off, and lit_quests in the place of the ledger's count.
DROP FUNCTION event_recap(uuid);
CREATE FUNCTION event_recap(target uuid, switched_off text[] DEFAULT '{}')
  RETURNS TABLE (status_now text, name jsonb, local_date text, city jsonb, rank integer, rank_state text,
                 quests_done integer, souvenirs jsonb)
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
          WHERE o.player_id = n.player_id AND o.source = 'souvenir' AND o.source_event_id = e.id)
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
