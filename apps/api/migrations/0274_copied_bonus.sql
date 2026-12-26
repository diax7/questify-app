-- A copied event took a quest's bonus for the first along without its places: players read "+10 · 1 left", nobody was paid and
-- the team saw no bonus on that quest. A copy brings the places now, all of them free, and the copies made so far get theirs:
-- whoever finishes such a quest from now on is paid as promised. A bonus set by hand always had its places (0062).
SET LOCAL lock_timeout = '10s';

-- As 0216, with the places of a bonus.
CREATE OR REPLACE FUNCTION event_copy_quests(src event, tgt event, shift interval) RETURNS integer
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  n integer;
BEGIN
  INSERT INTO quest (id, organizer_id, event_id, category_id, type, title_ar, title_en, description_ar, description_en,
                     points, repeat_cap, opens_at, closes_at, visible, position, type_config, verification, item_id,
                     place_lat, place_lng, place_radius_m, flash, place_ar, place_en, minutes, difficulty, tip_ar, tip_en)
  SELECT copy_id(q.id, tgt.id), tgt.organizer_id, tgt.id, copy_id(q.category_id, tgt.id), q.type, q.title_ar, q.title_en,
         q.description_ar, q.description_en, q.points, q.repeat_cap, q.opens_at + shift, q.closes_at + shift, q.visible,
         q.position,
         CASE WHEN q.type = 'enter_code' THEN jsonb_set(q.type_config, '{code}', to_jsonb(fresh_entry_code()))
              ELSE q.type_config END,
         q.verification, copy_id(q.item_id, tgt.id), q.place_lat, q.place_lng, q.place_radius_m, q.flash,
         q.place_ar, q.place_en, q.minutes, q.difficulty, q.tip_ar, q.tip_en
  FROM quest q WHERE q.event_id = src.id AND q.deleted_at IS NULL AND NOT content_held('quest', q.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO quest_first_bonus (quest_id, organizer_id, event_id, points, slots)
  SELECT copy_id(b.quest_id, tgt.id), tgt.organizer_id, tgt.id, b.points, b.slots
  FROM quest_first_bonus b WHERE b.event_id = src.id AND NOT EXISTS (SELECT 1 FROM quest d WHERE d.id = b.quest_id AND (d.deleted_at IS NOT NULL OR content_held('quest', d.id)));
  -- every place free: whoever had one in the source event had it there
  INSERT INTO quest_bonus_slot (quest_id, place, organizer_id, event_id)
  SELECT b.quest_id, g.place, b.organizer_id, b.event_id
  FROM quest_first_bonus b CROSS JOIN LATERAL generate_series(1, b.slots) AS g(place) WHERE b.event_id = tgt.id;
  INSERT INTO passport_step (id, organizer_id, event_id, quest_id, name_ar, name_en, position)
  SELECT copy_id(p.id, tgt.id), tgt.organizer_id, tgt.id, copy_id(p.quest_id, tgt.id), p.name_ar, p.name_en, p.position
  FROM passport_step p WHERE p.event_id = src.id AND NOT EXISTS (SELECT 1 FROM quest d WHERE d.id = p.quest_id AND (d.deleted_at IS NOT NULL OR content_held('quest', d.id)));
  UPDATE event e SET focus_quest_id = copy_id(src.focus_quest_id, tgt.id)
  WHERE e.id = tgt.id AND src.focus_quest_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM quest d WHERE d.id = src.focus_quest_id AND (d.deleted_at IS NOT NULL OR content_held('quest', d.id)));
  RETURN n;
END $$;

INSERT INTO quest_bonus_slot (quest_id, place, organizer_id, event_id)
SELECT b.quest_id, g.place, b.organizer_id, b.event_id
FROM quest_first_bonus b CROSS JOIN LATERAL generate_series(1, b.slots) AS g(place)
WHERE NOT EXISTS (SELECT 1 FROM quest_bonus_slot s WHERE s.quest_id = b.quest_id);
