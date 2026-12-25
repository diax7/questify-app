-- What the event page and the public list still asked for (order server-extras, points 1 to 3; ADR-854). The public card
-- names the event's coin and the kinds of its quests, so the page needs no second answer; the public list and a player's
-- own events carry the banner's short mark, as the card does, and the list whether there is a logo. Reads only: no table,
-- index, trigger, policy or table grant changes.

-- ================================================================ closed helper
-- The short mark of a picture, from its key: it changes with the picture and cannot be turned back into it. Null for none.
CREATE FUNCTION picture_mark(key text) RETURNS text
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN left(encode(sha256(convert_to(key, 'UTF8')), 'hex'), 12);
END $$;
REVOKE ALL ON FUNCTION picture_mark(text) FROM PUBLIC;

-- ================================================================ the card
-- As 0211, with two more parts. `currency.icon` is the coin as the organizer saved it, null for none (the API answers one
-- name of its fixed list); it is on a private event's card too. `quests.kinds` are the types `public_event_quests` lists,
-- each once, in the order of that list; a private event keeps `quests: null`.
CREATE OR REPLACE FUNCTION public_event_card(code text) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev       event := public_event_of(code);
  quests   jsonb;
  rewards  jsonb;
  sponsors jsonb;
BEGIN
  IF ev.id IS NULL THEN
    RETURN NULL;
  END IF;
  IF ev.access <> 'private' THEN
    WITH listed AS (
      SELECT q.type, row_number() OVER (ORDER BY c.position, c.id, q.position, q.id) AS place,
             q.points::bigint * CASE WHEN q.type = 'quiz' AND jsonb_typeof(q.type_config -> 'questions') = 'array'
                                     THEN jsonb_array_length(q.type_config -> 'questions') ELSE 1 END AS worth
      FROM public_quests_of(ev) AS q JOIN category c ON c.id = q.category_id AND c.event_id = ev.id
    ), kinds AS (
      SELECT l.type, min(l.place) AS place FROM listed l GROUP BY l.type
    )
    SELECT jsonb_build_object(
             'count', count(*), 'points', coalesce(sum(l.worth), 0),
             'kinds', (SELECT coalesce(jsonb_agg(k.type ORDER BY k.place), '[]') FROM kinds k))
      INTO quests FROM listed l;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'name', jsonb_build_object('ar', r.name_ar, 'en', r.name_en), 'price', r.price,
           'section', r.section, 'image', r.picture IS NOT NULL) ORDER BY r.place), '[]')
    INTO rewards FROM public_card_rewards(ev) AS r;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id,
           'name', jsonb_build_object('ar', coalesce(s.name_ar, s.name_en), 'en', coalesce(s.name_en, s.name_ar)),
           'tier', s.tier, 'logo', m.id IS NOT NULL)
         ORDER BY sponsor_tier_rank(s.tier), s.created_at, s.id), '[]')
    INTO sponsors
  FROM sponsor s
  LEFT JOIN media_object m ON m.id = s.logo AND m.event_id = s.event_id AND m.purpose = 'logo' AND m.state = 'stored'
  WHERE s.event_id = ev.id;
  RETURN jsonb_build_object(
    'rules', rules_of(ev), 'quests', quests, 'rewards', rewards, 'sponsors', sponsors,
    'currency', jsonb_build_object('icon', ev.config #> '{terms,currency,icon}'),
    'branding', jsonb_build_object(
      'accent', ev.config -> 'branding' -> 'accent',
      'banner', picture_mark(event_brand_key(ev, 'banner')),
      'logo', event_brand_key(ev, 'logo') IS NOT NULL));
END $$;
REVOKE ALL ON FUNCTION public_event_card(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_event_card(text) TO questify_app;

-- ================================================================ the public list
-- As 0144 with the pictures of the card, looked up for the rows of the page alone: `banner`, its mark, and whether there is
-- a `logo`. In PL/pgSQL now, so its plan is kept.
DROP FUNCTION public_events(uuid, integer);
CREATE FUNCTION public_events(after_id uuid, page integer)
  RETURNS TABLE (id uuid, join_code text, name_ar text, name_en text, venue_ar text, venue_en text, kind text,
                 timezone text, starts_at timestamptz, ends_at timestamptz, status_now text, banner text, logo boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  WITH shown AS MATERIALIZED (
    SELECT e AS ev, e.starts_at AS begins, e.id AS event_id, event_status_now(e.status, e.starts_at, e.ends_at) AS now_is
    FROM event e
    WHERE e.access = 'public' AND 'public_list' = ANY (e.join_methods)
      AND event_status_now(e.status, e.starts_at, e.ends_at) IN ('scheduled', 'live')
      AND NOT event_suspended(e.id)
      AND NOT EXISTS (SELECT 1 FROM review_demo d WHERE d.event_id = e.id)
      AND (after_id IS NULL
           OR NOT EXISTS (SELECT 1 FROM event c WHERE c.id = after_id)
           OR (e.starts_at, e.id) > (SELECT c.starts_at, c.id FROM event c WHERE c.id = after_id))
    ORDER BY e.starts_at, e.id
    LIMIT least(greatest(page, 1), 100))
  SELECT (s.ev).id, (s.ev).join_code, (s.ev).name_ar, (s.ev).name_en, (s.ev).venue_ar, (s.ev).venue_en, (s.ev).kind,
         (s.ev).timezone, (s.ev).starts_at, (s.ev).ends_at, s.now_is, picture_mark(event_brand_key(s.ev, 'banner')),
         event_brand_key(s.ev, 'logo') IS NOT NULL
  FROM shown s ORDER BY s.begins, s.event_id;
END $$;
REVOKE ALL ON FUNCTION public_events(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_events(uuid, integer) TO questify_app;

-- ================================================================ a player's own events
-- The mark again, for each of the caller's own events (the list of their events) whose banner its code shows. Not here: an
-- event without one, and a draft, an archived or a suspended one, whose picture the public door refuses.
CREATE FUNCTION own_event_banners() RETURNS TABLE (event_id uuid, banner text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT s.event_id, picture_mark(s.key)
  FROM (SELECT e.id AS event_id, event_brand_key(e, 'banner') AS key
        FROM enrollment n JOIN event e ON e.id = n.event_id
        WHERE n.player_id = app_player_id() AND n.status IN ('active', 'pending', 'declined')
          AND e.status NOT IN ('draft', 'archived') AND NOT event_suspended(e.id)) AS s
  WHERE s.key IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION own_event_banners() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_event_banners() TO questify_app;
