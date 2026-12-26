-- What became of the things quests give (FR-522): how many players took and how many of those still wait at the desk,
-- said as the analytics say it of a reward of the shop. For each thing, and for all of them together with the removed
-- ones, because what a removed thing had handed over is still in somebody's hands.
SET LOCAL lock_timeout = '10s';

DROP FUNCTION quest_items(uuid);
CREATE FUNCTION quest_items(target_event uuid)
RETURNS TABLE(id uuid, name_ar text, name_en text, description_ar text, description_en text, stock_total integer,
              units_out integer, stock_left integer, missed integer, quests jsonb, categories jsonb, redeemed integer,
              unclaimed integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT i.id, i.name_ar, i.name_en, i.description_ar, i.description_en, i.stock_total, i.units_out,
         i.stock_total - i.units_out,
         (SELECT count(*)::integer FROM quest_item_miss m WHERE m.quest_item_id = i.id),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'ar', q.title_ar, 'en', q.title_en)
                                    ORDER BY q.position, q.id), '[]')
          FROM quest q WHERE q.item_id = i.id),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'ar', c.name_ar, 'en', c.name_en)
                                    ORDER BY c.position, c.id), '[]')
          FROM category c WHERE c.item_id = i.id),
         t.redeemed, t.unclaimed
  FROM quest_item i
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE r.status IN ('reserved', 'delivered', 'handed_over'))::integer AS redeemed,
           count(*) FILTER (WHERE r.status = 'reserved')::integer AS unclaimed
    FROM redemption r WHERE r.quest_item_id = i.id) t
  WHERE i.event_id = ev.id AND i.status = 'active'
  ORDER BY i.created_at, i.id;
END $$;
REVOKE ALL ON FUNCTION quest_items(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION quest_items(uuid) TO questify_app;

-- All things quests ever gave in this event, the removed ones too: one row, zeros where there was none.
CREATE FUNCTION quest_items_taken(target_event uuid) RETURNS TABLE(redeemed integer, unclaimed integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT count(*) FILTER (WHERE r.status IN ('reserved', 'delivered', 'handed_over'))::integer,
         count(*) FILTER (WHERE r.status = 'reserved')::integer
  FROM quest_item i JOIN redemption r ON r.quest_item_id = i.id
  WHERE i.event_id = ev.id;
END $$;
REVOKE ALL ON FUNCTION quest_items_taken(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION quest_items_taken(uuid) TO questify_app;
