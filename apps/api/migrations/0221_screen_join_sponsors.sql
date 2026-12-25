-- Two more scenes for the venue screens, and the event's code on them (ruling R17, ADR-855; plan
-- docs/plans/2026-12-24-console-server.md, section 3). No table, index, trigger, policy or table grant changes.
--
-- 1. A team can pick six scenes: `ranking, join, community, poll, photo, sponsors`. An event whose team never picked
--    shows `ranking, join, community, poll, sponsors`; a saved pick is not touched. One helper says what is offered now
--    (`screen_scene_offered`): the ranking while it is on, how to join while a QR or a link may be used and the event is
--    not over, the sponsors while there is one. What is not offered is left out of the running list and refused on save.
-- 2. `screen_join()` answers the event's code for the QR, `screen_sponsors()` the sponsors, highest tier first, each with
--    the storage key of its logo (the API signs it and drops the key). Both take no argument: the event is the paired
--    screen's own (`screen_event`: DV401 for anything else, ES423 while the event is suspended).
-- 3. The ranking scene also says how many quests were finished in the last ten minutes: one number, up to 10,000.
-- 4. The device state gives a screen the code to print beside every scene, only while typing it is allowed, the event is
--    scheduled or live, the screen is not shut and neither the event nor its organizer is suspended.
--
-- Restated from their newest definitions: `big_screen_scenes_ok`, `big_screen_plan`, `big_screen_json` (0195; now
-- PL/pgSQL, ADR-670), `set_big_screen` (0195), `screen_ranking` and `device_view`. Each keeps its signature, owner and
-- grants. Deny by default: the helper is for nobody, the two doors for the API's role alone.
SET LOCAL lock_timeout = '10s';

-- ================================================================ which scenes, and when
-- The table's CHECK calls this one: every saved pick of up to four stays valid.
CREATE OR REPLACE FUNCTION big_screen_scenes_ok(scenes text[]) RETURNS boolean
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN scenes IS NOT NULL AND cardinality(scenes) <= 6
     AND scenes <@ ARRAY['ranking', 'join', 'community', 'poll', 'photo', 'sponsors']::text[]
     AND cardinality(scenes) = (SELECT count(DISTINCT s) FROM unnest(scenes) s);
END $$;
REVOKE ALL ON FUNCTION big_screen_scenes_ok(text[]) FROM PUBLIC;

CREATE FUNCTION screen_scene_offered(ev event, scene text) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN CASE scene
    WHEN 'ranking' THEN ranking_on(ev)
    WHEN 'join' THEN ev.join_methods && ARRAY['qr', 'link']::text[]
                     AND event_status_now(ev.status, ev.starts_at, ev.ends_at) NOT IN ('ended', 'archived')
    WHEN 'sponsors' THEN EXISTS (SELECT 1 FROM sponsor s WHERE s.event_id = ev.id)
    ELSE true END;
END $$;
REVOKE ALL ON FUNCTION screen_scene_offered(event, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION big_screen_plan(ev event) RETURNS text[]
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN (SELECT coalesce(array_agg(u.scene ORDER BY u.pos), '{}'::text[])
          FROM unnest(coalesce((SELECT b.scenes FROM big_screen b WHERE b.event_id = ev.id),
                               ARRAY['ranking', 'join', 'community', 'poll', 'sponsors']::text[]))
               WITH ORDINALITY AS u(scene, pos)
          WHERE screen_scene_offered(ev, u.scene));
END $$;
REVOKE ALL ON FUNCTION big_screen_plan(event) FROM PUBLIC;

CREATE OR REPLACE FUNCTION big_screen_json(ev event) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN jsonb_build_object(
    'scenes', to_jsonb(big_screen_plan(ev)),
    'offered', (SELECT coalesce(jsonb_agg(u.scene ORDER BY u.pos), '[]'::jsonb)
                FROM unnest(ARRAY['ranking', 'join', 'community', 'poll', 'photo', 'sponsors']::text[])
                     WITH ORDINALITY AS u(scene, pos)
                WHERE screen_scene_offered(ev, u.scene)),
    'enabled', big_screen_on(ev));
END $$;
REVOKE ALL ON FUNCTION big_screen_json(event) FROM PUBLIC;

-- As before, with the refusal of a scene that is not offered now naming why.
CREATE OR REPLACE FUNCTION set_big_screen(target_event uuid, new_scenes text[], request uuid) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev     event := award_event_of(target_event);
  before text[];
  picked text;
BEGIN
  IF NOT big_screen_on(ev) THEN
    RAISE EXCEPTION 'the big screen is not active for this event' USING ERRCODE = 'BS403';
  END IF;
  IF NOT big_screen_scenes_ok(new_scenes) THEN
    RAISE EXCEPTION 'unknown, repeated or too many scenes' USING ERRCODE = 'BS422', DETAIL = 'scenes';
  END IF;
  FOREACH picked IN ARRAY new_scenes LOOP
    IF NOT screen_scene_offered(ev, picked) THEN
      RAISE EXCEPTION 'this scene is not offered now' USING ERRCODE = 'BS422',
        DETAIL = CASE picked WHEN 'ranking' THEN 'ranking_off' WHEN 'join' THEN 'join_off' ELSE 'no_sponsors' END;
    END IF;
  END LOOP;
  before := big_screen_plan(ev);
  INSERT INTO big_screen (event_id, organizer_id, scenes, updated_by)
  VALUES (ev.id, ev.organizer_id, new_scenes, app_staff_user_id())
  ON CONFLICT (event_id) DO UPDATE
  SET scenes = excluded.scenes, updated_at = now(), updated_by = excluded.updated_by;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before, after,
                         request_id)
  VALUES ('staff', app_staff_user_id(), ev.organizer_id, ev.id, 'big_screen.update', 'event', ev.id::text,
          jsonb_build_object('scenes', to_jsonb(before)), jsonb_build_object('scenes', to_jsonb(new_scenes)), request);
  RETURN big_screen_json(ev);
END $$;
REVOKE ALL ON FUNCTION set_big_screen(uuid, text[], uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_big_screen(uuid, text[], uuid) TO questify_app;

-- ================================================================ the two scenes
-- The code goes into the QR and its link. A draft shows none: nobody can join it yet, so a hall is not told to. A full
-- event keeps its code, because the join page then offers the waiting list. `closed` repeats the reason for the page.
CREATE FUNCTION screen_join() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev   event := screen_event();
  shut text := screen_shut(ev);
BEGIN
  IF shut IS NULL THEN
    shut := CASE WHEN NOT ev.join_methods && ARRAY['qr', 'link']::text[] THEN 'join_off'
                 WHEN event_status_now(ev.status, ev.starts_at, ev.ends_at) NOT IN ('scheduled', 'live') THEN 'not_open' END;
  END IF;
  IF shut IS NOT NULL THEN
    RETURN jsonb_build_object('shut', shut, 'closed', shut);
  END IF;
  RETURN jsonb_build_object('shut', NULL, 'code', ev.join_code);
END $$;
REVOKE ALL ON FUNCTION screen_join() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION screen_join() TO questify_app;

-- Names and order as `member_sponsors`. A key is answered only for a stored logo of this same event.
CREATE FUNCTION screen_sponsors() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev   event := screen_event();
  shut text := screen_shut(ev);
BEGIN
  IF shut IS NOT NULL THEN
    RETURN jsonb_build_object('shut', shut);
  END IF;
  RETURN jsonb_build_object('shut', NULL, 'sponsors', coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'name', jsonb_build_object('ar', coalesce(s.name_ar, s.name_en), 'en', coalesce(s.name_en, s.name_ar)),
             'tier', s.tier, 'key', m.key)
           ORDER BY sponsor_tier_rank(s.tier), s.created_at, s.id)
    FROM sponsor s
    LEFT JOIN media_object m
      ON m.id = s.logo AND m.event_id = s.event_id AND m.purpose = 'logo' AND m.state = 'stored'
    WHERE s.event_id = ev.id), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION screen_sponsors() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION screen_sponsors() TO questify_app;

-- ================================================================ the ranking's one new number
-- As before, with `recent`: the quests finished in this event in the last ten minutes, counted up to 10,000 through
-- `quest_completion_event_recent_idx`. No player and no quest is named.
CREATE OR REPLACE FUNCTION screen_ranking() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev          event := screen_event();
  shut        text := screen_shut(ev);
  looks       jsonb := ev.config #> '{layout,looks,ranking}';
  show_scores boolean;
  finished    integer;
BEGIN
  IF shut IS NULL AND NOT ranking_on(ev) THEN
    shut := 'ranking_off';
  END IF;
  IF shut IS NOT NULL THEN
    RETURN jsonb_build_object('shut', shut);
  END IF;
  show_scores := looks IS NULL
    OR (jsonb_typeof(looks) = 'object' AND ((looks -> 'scores') IS NULL OR looks -> 'scores' = '"shown"'::jsonb));
  SELECT count(*)::integer INTO finished
  FROM (SELECT 1 FROM quest_completion c
        WHERE c.event_id = ev.id AND c.created_at > now() - interval '10 minutes' LIMIT 10000) r;
  RETURN jsonb_build_object('shut', NULL, 'recent', finished, 'rows', coalesce((
    SELECT jsonb_agg(
      CASE WHEN show_scores
           THEN jsonb_build_object('place', u.place, 'username', p.username, 'avatar', p.avatar, 'score', e.score)
           ELSE jsonb_build_object('place', u.place, 'username', p.username, 'avatar', p.avatar) END
           || full_name_part(e.id)
      ORDER BY u.place)
    FROM unnest(rank_top_ten_ids(ev.id)) WITH ORDINALITY AS u(enrollment_id, place)
    JOIN enrollment e ON e.id = u.enrollment_id
    JOIN player p ON p.id = e.player_id), '[]'::jsonb)) || names_part(ev);
END $$;
REVOKE ALL ON FUNCTION screen_ranking() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION screen_ranking() TO questify_app;

-- ================================================================ the code in the device state
-- As before, with `join`. This door does not look at a suspension for its other fields (a suspended event's page still
-- gets its state), so the code asks for it here: nobody can join a suspended event, or one of a paused organizer.
CREATE OR REPLACE FUNCTION device_view() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  d         paired_device := current_device();
  ev        event%ROWTYPE;
  quest_row quest%ROWTYPE;
BEGIN
  SELECT * INTO ev FROM event e WHERE e.id = d.event_id;
  SELECT * INTO quest_row FROM quest q WHERE q.id = d.quest_id;
  RETURN jsonb_build_object(
    'kind', d.kind, 'label', d.label,
    'event', jsonb_build_object('nameAr', ev.name_ar, 'nameEn', ev.name_en),
    'quest', CASE WHEN d.quest_id IS NULL THEN NULL
                  ELSE jsonb_build_object('titleAr', quest_row.title_ar, 'titleEn', quest_row.title_en,
                                          'points', quest_row.points) END,
    'shut', CASE WHEN d.kind = 'screen' THEN screen_view_shut(ev)
                 WHEN device_paused(d) THEN 'paused'
                 ELSE device_quest_state(quest_row, d.kind) END,
    'scenes', CASE WHEN d.kind = 'screen' AND screen_view_shut(ev) IS NULL THEN to_jsonb(big_screen_running(ev)) END,
    'join', CASE WHEN d.kind = 'screen' AND 'code' = ANY (ev.join_methods)
                      AND event_status_now(ev.status, ev.starts_at, ev.ends_at) IN ('scheduled', 'live')
                      AND screen_view_shut(ev) IS NULL AND NOT event_suspended(ev.id) THEN ev.join_code END,
    'terms', CASE WHEN d.kind = 'screen' THEN ev.config -> 'terms' END);
END $$;
REVOKE ALL ON FUNCTION device_view() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION device_view() TO questify_app;
