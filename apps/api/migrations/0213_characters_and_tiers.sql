-- The three characters and the counts of an achievement's tiers (plan docs/plans/2026-12-24-player-server.md section 6;
-- ADR-845 point 7, FR-701, FR-707, FR-708). Levels 9, 15 and 21 give a sand cat, an oryx and a horse instead of a title.
-- Nothing anybody owns goes away: whoever reached such a level keeps its title, with the source `questify` (the precedent
-- of 0164), and gets the character once.
--
-- Locks: in the live path's order (0164), each at the strongest mode a later statement needs, so none is upgraded
-- mid-way. player_xp first: a level-up locks the player's row there before it writes level_reached and player_item, so
-- with it held no level-up stands between the two. Reads of a player's items wait only while `item` is held. The file
-- changes a few rows per player who reached level 9; an admin's save of the XP table at the same moment can deadlock
-- with it, PostgreSQL then aborts one side and the runner tries the file again whole.
SET LOCAL lock_timeout = '10s';
LOCK TABLE player_xp IN EXCLUSIVE MODE;
LOCK TABLE level_reached IN EXCLUSIVE MODE;
LOCK TABLE item IN ACCESS EXCLUSIVE MODE;
LOCK TABLE player_item IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE level_item IN SHARE ROW EXCLUSIVE MODE;

-- ================================================================ the pictures an item may name
-- As 0063 with the three animals. They belong to Questify's own levels: an organizer's souvenir is a chest, as before.
ALTER TABLE item DROP CONSTRAINT item_visual_key_check;
ALTER TABLE item ADD CONSTRAINT item_visual_key_check CHECK (
  (kind = 'title' AND visual_key IS NULL)
  OR (kind = 'character' AND (visual_key = 'chest'
      OR (visual_key IN ('sand-cat', 'oryx', 'horse') AND id NOT LIKE 'souvenir-%')))
  OR (kind = 'frame' AND visual_key ~ '^frame-(0[1-9]|1[0-9]|20)$'));

INSERT INTO item (id, kind, name_ar, name_en, visual_key) VALUES
  ('character-sand-cat', 'character', 'قط الرمال', 'Sand cat', 'sand-cat'),
  ('character-oryx', 'character', 'المها العربي', 'Arabian oryx', 'oryx'),
  ('character-horse', 'character', 'الحصان العربي', 'Arabian horse', 'horse');

-- ================================================================ the levels that give them
-- Only a level that still gives its first title. One whose reward an admin changed is left as it is, and its character
-- waits in the catalog. The guard freezes the source of an owned item; the owner turns it off by name for this one
-- UPDATE, under the table's lock, and back on ALWAYS at once.
ALTER TABLE player_item DISABLE TRIGGER owned_item_guard;
UPDATE player_item o SET source = 'questify', source_level = NULL
FROM level_item m
WHERE o.source_level = m.level AND o.item_id = m.item_id
  AND (m.level, m.item_id) IN ((9, 'level-9'), (15, 'level-15'), (21, 'level-21'));
ALTER TABLE player_item ENABLE ALWAYS TRIGGER owned_item_guard;

UPDATE level_item m SET item_id = c.character_id
FROM (VALUES (9, 'level-9', 'character-sand-cat'),
             (15, 'level-15', 'character-oryx'),
             (21, 'level-21', 'character-horse')) AS c (level, title_id, character_id)
WHERE m.level = c.level AND m.item_id = c.title_id;

-- Everyone who had reached one of these levels gets its character, dated to the day they reached it (0063; it gives only
-- what is missing and skips deleted accounts).
SELECT backfill_level_items();

-- ================================================================ the counts of the three tiers
-- The catalog's own numbers, the same for everyone, for a signed-in active player. A function of its own: the released
-- code reads own_level_rewards() with a closed shape, so a new field there would break it during a deploy.
CREATE FUNCTION achievement_tiers() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  answer jsonb;
BEGIN
  IF profile_player() IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT coalesce(jsonb_object_agg(a.id, jsonb_build_array(
           jsonb_build_object('tier', 'bronze', 'target', a.bronze),
           jsonb_build_object('tier', 'silver', 'target', a.silver),
           jsonb_build_object('tier', 'gold', 'target', a.gold))), '{}'::jsonb) INTO answer
  FROM achievement a;
  RETURN answer;
END $$;
REVOKE ALL ON FUNCTION achievement_tiers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION achievement_tiers() TO questify_app;
