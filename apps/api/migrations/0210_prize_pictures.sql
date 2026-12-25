-- A picture on every prize (plan docs/plans/2026-12-24-player-server.md section 4; coverage C-03, ADR-829, ADR-854).
-- An owner or editor uploads a `picture` through the event's image door, as for a game's picture, and the reward names it.
-- The composite key makes an image of another event impossible to name, even by a direct write, and clears the name when
-- the image row goes (the 365-day purge). `event_image_refs` counts the name, so the daily clean-up keeps the picture.
-- A player's reads answer an image only while it is a stored `picture`: a row that named a player's photo shows nothing.
--
-- Lock order of a save: the event row, the reward, then `media_object` (media_images_use), then the write. The clean-up
-- takes `media_object` rows with SKIP LOCKED and never waits (0194).
SET LOCAL lock_timeout = '10s';
LOCK TABLE reward IN ACCESS EXCLUSIVE MODE;
LOCK TABLE media_object IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE reward ADD COLUMN image uuid;
ALTER TABLE reward ADD CONSTRAINT reward_image_fk
  FOREIGN KEY (image, event_id) REFERENCES media_object (id, event_id) ON DELETE SET NULL (image);
CREATE INDEX reward_image ON reward (image) WHERE image IS NOT NULL;
-- the table's own grants are by column (0024); row-level security stays the wall between tenants
GRANT INSERT (image), UPDATE (image) ON reward TO questify_app;

-- ================================================================ what an event's settings name
-- As 0194 with the rewards. Removed ones too: their reservations are still collected, and the pass shows the picture.
CREATE OR REPLACE FUNCTION event_image_refs(target_event uuid) RETURNS uuid[]
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  shape constant text := '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  found uuid[];
BEGIN
  SELECT coalesce(array_agg(DISTINCT r.id), '{}') INTO found FROM (
    SELECT lower(m[1])::uuid AS id FROM event e, regexp_matches(e.config::text, shape, 'g') AS m
    WHERE e.id = target_event
    UNION ALL
    SELECT lower(m[1])::uuid FROM quest q, regexp_matches(q.type_config::text, shape, 'g') AS m
    WHERE q.event_id = target_event
    UNION ALL
    SELECT lower(m[1])::uuid FROM change_set s JOIN change_set_item i ON i.change_set_id = s.id,
           regexp_matches(i.body::text, shape, 'g') AS m
    WHERE s.event_id = target_event AND s.status = 'open' AND i.status = 'pending'
    UNION ALL
    SELECT x.image FROM event_map x WHERE x.event_id = target_event AND x.image IS NOT NULL
    UNION ALL
    SELECT w.image FROM reward w WHERE w.event_id = target_event AND w.image IS NOT NULL
    UNION ALL
    SELECT s.logo FROM sponsor s WHERE s.event_id = target_event AND s.logo IS NOT NULL
    UNION ALL
    SELECT s.banner FROM sponsor s WHERE s.event_id = target_event AND s.banner IS NOT NULL) AS r;
  RETURN found;
END $$;

-- ================================================================ the shop, with the picture
-- As 0121 with one more column at the end; a new column of a function needs it dropped first.
DROP FUNCTION shop_rewards(uuid);
CREATE FUNCTION shop_rewards(target uuid)
RETURNS TABLE (id uuid, kind text, name_ar text, name_en text, description_ar text, description_en text, price integer,
               stock_left integer, per_player_limit integer, opens_at timestamptz, closes_at timestamptz, section text,
               tag_new boolean, tag_limited boolean, popular boolean, held_by_me integer, community_lock jsonb,
               image uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  popular_floor CONSTANT integer := 3;
  popular_count CONSTANT integer := 3;
  mine          uuid;
BEGIN
  SELECT n.id INTO mine FROM enrollment n JOIN player p ON p.id = n.player_id
  WHERE n.event_id = target AND n.player_id = app_player_id() AND n.status = 'active' AND p.status = 'active';
  IF mine IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
  WITH taken AS (
    SELECT d.reward_id FROM redemption d
    WHERE d.event_id = target AND d.reward_id IS NOT NULL AND d.status NOT IN ('cancelled', 'expired')
    GROUP BY d.reward_id HAVING count(*) >= popular_floor
    ORDER BY count(*) DESC, d.reward_id LIMIT popular_count
  )
  SELECT r.id, r.kind, r.name_ar, r.name_en, r.description_ar, r.description_en, r.price,
         r.stock_total - r.units_out, r.per_player_limit, r.opens_at, r.closes_at, r.section, r.tag_new,
         r.tag_limited, EXISTS (SELECT 1 FROM taken t WHERE t.reward_id = r.id),
         (SELECT count(*)::integer FROM redemption d
          WHERE d.enrollment_id = mine AND d.reward_id = r.id AND d.status NOT IN ('cancelled', 'expired')),
         community_lock_note(reward_community_lock(r)), m.id
  FROM reward r
  LEFT JOIN media_object m ON m.id = r.image AND m.event_id = r.event_id AND m.purpose = 'picture' AND m.state = 'stored'
  WHERE r.event_id = target AND r.status = 'active' AND r.held_at IS NULL
    AND in_audience(mine, r.audience_kind, r.audience_field_id, r.audience_values)
  ORDER BY r.position, r.id;
END $$;
REVOKE ALL ON FUNCTION shop_rewards(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop_rewards(uuid) TO questify_app;

-- ================================================================ the player's own prizes, with the picture
-- As 0047, now plpgsql (docs/rules.md, a call per screen), with the picture of a shop reward; a rank prize and a quest's
-- item have none. A reward held for review keeps its name on the pass, as before, but not its picture.
DROP FUNCTION my_redemptions(uuid);
CREATE FUNCTION my_redemptions(target uuid)
RETURNS TABLE (id uuid, reward_id uuid, kind text, name_ar text, name_en text, price integer, status text,
               reserved_until timestamptz, created_at timestamptz, ended_at timestamptz, code_cipher bytea,
               collect_until timestamptz, offer_until timestamptz, rank integer, source text, image uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT d.id, d.reward_id, coalesce(r.kind, k.kind, 'item'), coalesce(r.name_ar, k.name_ar, i.name_ar),
         coalesce(r.name_en, k.name_en, i.name_en), d.price, d.status, d.reserved_until, d.created_at, d.ended_at,
         c.code_cipher, CASE WHEN d.collect_until > now() THEN d.collect_until END,
         CASE WHEN d.offer_until > now() THEN d.offer_until END, x.rank, redemption_source(d), m.id
  FROM enrollment n JOIN redemption d ON d.enrollment_id = n.id LEFT JOIN reward r ON r.id = d.reward_id
  LEFT JOIN rank_prize k ON k.id = d.rank_prize_id LEFT JOIN quest_item i ON i.id = d.quest_item_id
  LEFT JOIN result_place x ON x.redemption_id = d.id
  LEFT JOIN reward_code c ON c.redemption_id = d.id
  LEFT JOIN media_object m ON m.id = r.image AND m.event_id = r.event_id AND r.held_at IS NULL
                          AND m.purpose = 'picture' AND m.state = 'stored'
  WHERE n.event_id = target AND n.player_id = app_player_id()
  ORDER BY d.created_at DESC, d.id
  LIMIT 100;
END $$;
REVOKE ALL ON FUNCTION my_redemptions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION my_redemptions(uuid) TO questify_app;
