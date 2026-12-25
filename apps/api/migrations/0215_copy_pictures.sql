-- A copied event keeps its logo, its banner and its prize pictures, a template keeps what the draft already shows, and the
-- rows of a copy get ids the API accepts (plan docs/plans/2026-12-24-player-server.md section 8; ADR-829, ADR-739).

-- ================================================================ ids the API accepts
-- As 0092, but shaped as the name-based id it is (RFC 9562, version 3). A bare md5 is a valid id in one case of eight, and the
-- API refuses the rest before it looks: most quests and rewards of a copied event could be neither opened nor completed. One
-- copy is one transaction, so its references agree; rows copied before this keep the ids they have.
CREATE OR REPLACE FUNCTION copy_id(source_id uuid, target_event uuid) RETURNS uuid
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE
  hash text := md5('copy:' || source_id::text || ':' || target_event::text);
BEGIN
  RETURN (substr(hash, 1, 12) || '3' || substr(hash, 14, 3) || 'a' || substr(hash, 18))::uuid;
END $$;

-- ================================================================ a template keeps the draft's own pictures
-- As 0115, with the template's accent laid into the stored branding instead of over all of it.
CREATE OR REPLACE FUNCTION event_apply_template(target_event uuid, template_key text, request uuid) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  tgt     event := award_event_of(target_event);
  tpl     event_template;
  cfg     jsonb;
  cat     jsonb;
  quests  integer := 0;
  cats    integer := 0;
  rewards integer;
BEGIN
  SELECT * INTO tpl FROM event_template t WHERE t.key = template_key AND t.enabled;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such template' USING ERRCODE = 'ET404', DETAIL = 'unknown_template';
  END IF;
  SELECT * INTO tgt FROM event e WHERE e.id = tgt.id FOR NO KEY UPDATE;
  IF tgt.status <> 'draft' OR NOT event_copy_target_ok(tgt.id) THEN
    RAISE EXCEPTION 'the event must be an empty draft' USING ERRCODE = 'ED409', DETAIL = 'target_not_empty';
  END IF;
  DELETE FROM category c WHERE c.event_id = tgt.id;
  FOR cat IN SELECT c FROM jsonb_array_elements(tpl.body -> 'categories') AS c LOOP
    quests := quests + template_add_category(tgt, cat, cats);
    cats := cats + 1;
  END LOOP;
  rewards := template_add_rewards(tgt, tpl.body -> 'rewards');
  cfg := tpl.body -> 'config';
  UPDATE event e SET
    config = e.config
      || jsonb_build_object('features', coalesce(e.config -> 'features', '{}'::jsonb) || (cfg -> 'features'))
      || jsonb_build_object('branding', coalesce(e.config -> 'branding', '{}'::jsonb)
                                        || jsonb_build_object('accent', cfg -> 'accent')),
    config_version = e.config_version + 1
  WHERE e.id = tgt.id;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, after, request_id)
  VALUES ('staff', app_staff_user_id(), tgt.organizer_id, tgt.id, 'event.template', 'event', tgt.id::text,
          jsonb_build_object('template', tpl.key, 'categories', cats, 'quests', quests, 'rewards', rewards), request);
  RETURN jsonb_build_object('template', tpl.key, 'categories', cats, 'quests', quests, 'rewards', rewards,
                            'layoutPreset', cfg ->> 'layoutPreset');
END $$;

-- ================================================================ the pictures of a copy
-- The bytes live in the media database, so they cannot travel in the copy's own transaction. After it the server asks for the
-- pictures the copy still lacks (`event_copy_pictures` reserves one row of the new event for each), copies the bytes, and names
-- those that arrived (`event_copy_pictures_done`). A picture nobody finished is never named, and the clean-up takes its row and
-- its bytes (0194). The rows have no uploader, so a copy never uses up its maker's thirty uploads.

-- The places of the copy that have no picture though the source's have one. A suspended event and a held reward give none.
CREATE FUNCTION event_copy_missing(src event, tgt event)
  RETURNS TABLE (place text, reward_id uuid, image uuid, rank integer)
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  IF event_suspended(src.id) THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT b.place, NULL::uuid, m.id, b.rank
  FROM (VALUES ('logo', 1), ('banner', 2)) AS b(place, rank)
  JOIN media_object m ON m.key = event_brand_key(src, b.place)
  WHERE tgt.config -> 'branding' ->> b.place IS NULL
  UNION ALL
  SELECT 'reward', made.id, m.id, 3 + made.position
  FROM reward old
  JOIN reward made ON made.id = copy_id(old.id, tgt.id) AND made.event_id = tgt.id
  JOIN media_object m ON m.id = old.image AND m.event_id = src.id AND m.purpose = 'picture' AND m.state = 'stored'
  WHERE old.event_id = src.id AND made.image IS NULL AND made.status = 'active' AND NOT content_held('reward', old.id);
END $$;
REVOKE ALL ON FUNCTION event_copy_missing(event, event) FROM PUBLIC;

-- The new event of a copy: the caller's own, open for images, and a draft.
CREATE FUNCTION event_copy_draft(target_event uuid) RETURNS event
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  ev event := media_image_event(target_event);
BEGIN
  IF ev.status <> 'draft' THEN
    RAISE EXCEPTION 'pictures are copied into a draft' USING ERRCODE = 'ED409', DETAIL = 'target_not_draft';
  END IF;
  RETURN ev;
END $$;
REVOKE ALL ON FUNCTION event_copy_draft(uuid) FROM PUBLIC;

-- What to copy: from the key of each picture the source shows to the key of the row that waits for it in the new event. One
-- picture on two rewards is one row. Asking again reserves nothing new.
CREATE FUNCTION event_copy_pictures(source_event uuid, target_event uuid)
  RETURNS TABLE (image uuid, source_key text, target_key text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  src    event := award_event_of(source_event);
  tgt    event := event_copy_draft(target_event);
  wanted uuid[];
BEGIN
  -- a logo, a banner and the 100 rewards an event can have
  wanted := ARRAY(SELECT m.image FROM event_copy_missing(src, tgt) m GROUP BY m.image ORDER BY min(m.rank), m.image LIMIT 102);
  INSERT INTO media_object (id, organizer_id, event_id, purpose, format, key, request_key)
  SELECT n.id, tgt.organizer_id, tgt.id, old.purpose, old.format,
         'o/' || tgt.organizer_id || '/e/' || tgt.id || '/' || old.purpose || '/' || n.id
           || CASE WHEN old.format = 'png' THEN '.png' ELSE '.jpg' END,
         'copy:' || old.id
  FROM media_object old CROSS JOIN LATERAL (SELECT copy_id(old.id, tgt.id) AS id) n
  WHERE old.id = ANY (wanted)
  ON CONFLICT (id) DO NOTHING;
  RETURN QUERY
  SELECT made.id, old.key, made.key
  FROM unnest(wanted) WITH ORDINALITY AS w(image, n)
  JOIN media_object old ON old.id = w.image
  JOIN media_object made ON made.id = copy_id(old.id, tgt.id) AND made.event_id = tgt.id AND made.state = 'reserved'
  ORDER BY w.n;
END $$;
REVOKE ALL ON FUNCTION event_copy_pictures(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_copy_pictures(uuid, uuid) TO questify_app;

-- Names the pictures whose bytes are written, wherever the copy still has none: one that somebody uploaded meanwhile stays.
-- Answers how many places it named. Lock order of a save (0210): the event row, the rewards, then `media_object`.
CREATE FUNCTION event_copy_pictures_done(source_event uuid, target_event uuid, written uuid[]) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  src     event := award_event_of(source_event);
  tgt     event := event_copy_draft(target_event);
  brand   jsonb;
  places  integer := 0;
  rewards integer;
BEGIN
  SELECT * INTO tgt FROM event e WHERE e.id = tgt.id AND e.status = 'draft' FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'pictures are copied into a draft' USING ERRCODE = 'ED409', DETAIL = 'target_not_draft';
  END IF;
  PERFORM 1 FROM reward r WHERE r.event_id = tgt.id ORDER BY r.id FOR NO KEY UPDATE;
  UPDATE media_object made
  SET state = 'stored', bytes = old.bytes, width = old.width, height = old.height, stored_at = now(), used_at = now()
  FROM (SELECT DISTINCT m.image FROM event_copy_missing(src, tgt) m) w JOIN media_object old ON old.id = w.image
  WHERE made.id = copy_id(old.id, tgt.id) AND made.id = ANY (written) AND made.event_id = tgt.id AND made.state = 'reserved';
  SELECT jsonb_object_agg(m.place, made.id), count(*) INTO brand, places
  FROM event_copy_missing(src, tgt) m
  JOIN media_object made ON made.id = copy_id(m.image, tgt.id) AND made.event_id = tgt.id AND made.state = 'stored'
  WHERE m.reward_id IS NULL;
  UPDATE reward r SET image = made.id
  FROM event_copy_missing(src, tgt) m
  JOIN media_object made ON made.id = copy_id(m.image, tgt.id) AND made.event_id = tgt.id AND made.state = 'stored'
  WHERE r.id = m.reward_id AND r.event_id = tgt.id;
  GET DIAGNOSTICS rewards = ROW_COUNT;
  IF places > 0 THEN
    UPDATE event e
    SET config = e.config || jsonb_build_object('branding', coalesce(e.config -> 'branding', '{}'::jsonb) || brand),
        config_version = e.config_version + 1
    WHERE e.id = tgt.id;
  END IF;
  RETURN places + rewards;
END $$;
REVOKE ALL ON FUNCTION event_copy_pictures_done(uuid, uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_copy_pictures_done(uuid, uuid, uuid[]) TO questify_app;
