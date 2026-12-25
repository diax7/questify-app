-- The event page as an invitation, and the one public picture door (plan docs/plans/2026-12-24-player-server.md section 3;
-- coverage C-01, ADR-854 points 5 and 6). The public card says who runs the event, its prizes, up to six rewards of the
-- shop, its sponsors, how much there is to play and its look. The door gives the key of a picture of that same card: the
-- banner, the logo, a sponsor's logo or a listed reward's picture. It takes no image id.
--
-- Both start with the event by its code under the rule of `public_event` (0018, 0114): no draft, no archived or suspended
-- event. A private event's quests and rewards stay its members' (FR-111). Reads only: no row is written or locked.
-- The public quest list is restated on the same rule as the card's totals, so the two always agree.

-- ================================================================ closed helpers
-- The event anyone with its code may see; a row of nulls for none.
CREATE FUNCTION public_event_of(code text) RETURNS event
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  found event;
BEGIN
  SELECT e.* INTO found FROM event e
  WHERE lower(e.join_code) = lower(code) AND e.status NOT IN ('draft', 'archived') AND NOT event_suspended(e.id);
  RETURN found;
END $$;
REVOKE ALL ON FUNCTION public_event_of(text) FROM PUBLIC;

-- The quests, categories and rewards the event's community goals still hold shut, in one list: the rule of
-- `quest_community_lock`, `category_community_lock` and `reward_community_lock` (0054), read once for the event. Asked for
-- every row, those three made the card of an event with 100 quests and 100 rewards seven times slower.
CREATE FUNCTION event_community_shut(target_event uuid) RETURNS uuid[]
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  shut uuid[];
BEGIN
  SELECT coalesce(array_agg(coalesce(s.unlock_quest_id, s.unlock_category_id, s.unlock_reward_id)), '{}') INTO shut
  FROM community_goal g JOIN community_step s ON s.goal_id = g.id AND s.reward = 'unlock'
  WHERE g.event_id = target_event AND NOT EXISTS (SELECT 1 FROM community_reach r WHERE r.step_id = s.id);
  RETURN shut;
END $$;
REVOKE ALL ON FUNCTION event_community_shut(uuid) FROM PUBLIC;

-- The quests anyone may see before joining: visible, no flash quest, in a category shown to everybody, no community goal in
-- front, and of a type the event has switched on (QUEST_TYPE_SWITCHES in packages/shared; a switch is only looked up when
-- the event has such a quest). None of a private event.
CREATE FUNCTION public_quests_of(ev event) RETURNS SETOF quest
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  shut uuid[];
  off  text[];
BEGIN
  IF ev.access = 'private' THEN
    RETURN;
  END IF;
  shut := event_community_shut(ev.id);
  WITH used AS MATERIALIZED (
    SELECT DISTINCT q.type FROM quest q WHERE q.event_id = ev.id AND q.type IN ('share', 'meet', 'game'))
  SELECT coalesce(array_agg(u.type), '{}') INTO off FROM used u
  WHERE NOT feature_enabled(ev, CASE u.type WHEN 'share' THEN 'shareQuests' WHEN 'meet' THEN 'meetSomeone' ELSE 'miniGames' END);
  RETURN QUERY
  SELECT q.* FROM category c
  JOIN quest q ON q.category_id = c.id AND q.event_id = c.event_id AND q.visible AND NOT q.flash
  WHERE c.event_id = ev.id AND c.audience_kind IS NULL AND NOT c.hidden
    AND c.id <> ALL (shut) AND q.id <> ALL (shut) AND q.type <> ALL (off);
END $$;
REVOKE ALL ON FUNCTION public_quests_of(event) FROM PUBLIC;

-- The key of the picture the event's branding names as its `logo` or its `banner`: a stored image of this event, made for
-- that place. A setting that is no image id, or that names any other file, is no picture.
CREATE FUNCTION event_brand_key(ev event, place text) RETURNS text
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  named text := ev.config -> 'branding' ->> place;
  found text;
BEGIN
  IF named IS NULL OR named !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;
  SELECT m.key INTO found FROM media_object m
  WHERE m.id = named::uuid AND m.event_id = ev.id AND m.purpose = place AND m.purpose IN ('logo', 'banner')
    AND m.state = 'stored';
  RETURN found;
END $$;
REVOKE ALL ON FUNCTION event_brand_key(event, text) FROM PUBLIC;

-- The rewards the card shows, with the key of each picture: the first six of the shop that anyone could still take. Not
-- one of a private event, a shop that is off or closed, sold out, past its time, held for review, for some players only
-- or behind a community goal.
CREATE FUNCTION public_card_rewards(ev event)
  RETURNS TABLE (id uuid, name_ar text, name_en text, price integer, section text, place bigint, picture text)
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  shown CONSTANT integer := 6;
  shut  uuid[];
BEGIN
  IF ev.access = 'private' OR NOT feature_enabled(ev, 'shop')
     OR shop_state(ev.status, ev.starts_at, ev.ends_at, ev.shop_days_after) = 'closed' THEN
    RETURN;
  END IF;
  shut := event_community_shut(ev.id);
  RETURN QUERY
  WITH listed AS (
    SELECT r.id, r.name_ar, r.name_en, r.price, r.section, r.image, row_number() OVER (ORDER BY r.position, r.id) AS place
    FROM reward r
    WHERE r.event_id = ev.id AND r.status = 'active' AND r.held_at IS NULL AND r.units_out < r.stock_total
      AND (r.closes_at IS NULL OR r.closes_at > now()) AND r.audience_kind IS NULL AND r.id <> ALL (shut)
    ORDER BY r.position, r.id
    LIMIT shown)
  SELECT l.id, coalesce(l.name_ar, l.name_en), coalesce(l.name_en, l.name_ar), l.price, l.section, l.place, m.key
  FROM listed l
  LEFT JOIN media_object m ON m.id = l.image AND m.event_id = ev.id AND m.purpose = 'picture' AND m.state = 'stored'
  ORDER BY l.place;
END $$;
REVOKE ALL ON FUNCTION public_card_rewards(event) FROM PUBLIC;

-- ================================================================ the card's parts
-- Null for a code that names no event anyone may see. `rules` is `rules_of` (0034), the source of the rules page: the
-- organizer's name and the ranking's prizes come from it. `quests` counts what `public_event_quests` lists and adds up
-- what they are worth, a quiz its points for every question; null for a private event. `banner` is a mark that changes
-- with the banner and cannot be turned back into its id.
CREATE FUNCTION public_event_card(code text) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev       event := public_event_of(code);
  banner   text;
  quests   jsonb;
  rewards  jsonb;
  sponsors jsonb;
BEGIN
  IF ev.id IS NULL THEN
    RETURN NULL;
  END IF;
  banner := event_brand_key(ev, 'banner');
  IF ev.access <> 'private' THEN
    SELECT jsonb_build_object('count', count(*), 'points', coalesce(sum(
             q.points::bigint * CASE WHEN q.type = 'quiz' AND jsonb_typeof(q.type_config -> 'questions') = 'array'
                                     THEN jsonb_array_length(q.type_config -> 'questions') ELSE 1 END), 0))
      INTO quests FROM public_quests_of(ev) AS q;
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
    'branding', jsonb_build_object(
      'accent', ev.config -> 'branding' -> 'accent',
      'banner', left(encode(sha256(convert_to(banner, 'UTF8')), 'hex'), 12),
      'logo', event_brand_key(ev, 'logo') IS NOT NULL));
END $$;
REVOKE ALL ON FUNCTION public_event_card(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_event_card(text) TO questify_app;

-- ================================================================ the picture door
-- The key of one picture of the card: `banner`, `logo`, or the picture of a `sponsor` or a `prize` (a listed reward), the
-- last two by the sponsor's or the reward's own id. `known` (the code names an event) and `listed` (the public list shows
-- it now, `public_events`, so its code is no secret) are for the server alone, which never tells them apart in an answer.
-- With `listed_only` (an address that used up its wrong codes) any other event is answered like a code that names nothing.
CREATE FUNCTION public_event_picture(code text, what text, target uuid, listed_only boolean)
  RETURNS TABLE (known boolean, listed boolean, key text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev      event := public_event_of(code);
  on_list boolean;
  found   text;
BEGIN
  on_list := ev.id IS NOT NULL AND ev.access = 'public' AND 'public_list' = ANY (ev.join_methods)
    AND event_status_now(ev.status, ev.starts_at, ev.ends_at) IN ('scheduled', 'live')
    AND NOT EXISTS (SELECT 1 FROM review_demo d WHERE d.event_id = ev.id);
  IF ev.id IS NULL OR (listed_only AND NOT on_list) THEN
    RETURN QUERY SELECT false, false, NULL::text;
    RETURN;
  END IF;
  IF what IN ('banner', 'logo') THEN
    found := event_brand_key(ev, what);
  ELSIF what = 'sponsor' THEN
    SELECT m.key INTO found FROM sponsor s
    JOIN media_object m ON m.id = s.logo AND m.event_id = s.event_id AND m.purpose = 'logo' AND m.state = 'stored'
    WHERE s.id = target AND s.event_id = ev.id;
  ELSIF what = 'prize' THEN
    SELECT r.picture INTO found FROM public_card_rewards(ev) AS r WHERE r.id = target;
  END IF;
  RETURN QUERY SELECT true, on_list, found;
END $$;
REVOKE ALL ON FUNCTION public_event_picture(text, text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_event_picture(text, text, uuid, boolean) TO questify_app;

-- ================================================================ the public quest list
-- As 0055 on `public_quests_of`: the same columns and order. It asked for the community locks of every row, and an
-- unlisted event's list kept the types its organizer had switched off (the server's settings read sees public events only).
CREATE OR REPLACE FUNCTION public_event_quests(code text)
  RETURNS TABLE (category_id uuid, category_name_ar text, category_name_en text, category_position integer, quest_id uuid,
                 title_ar text, title_en text, description_ar text, description_en text, type text, points integer,
                 opens_at timestamptz, closes_at timestamptz, quest_position integer)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := public_event_of(code);
BEGIN
  IF ev.id IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT c.id, c.name_ar, c.name_en, c.position, q.id, q.title_ar, q.title_en, q.description_ar, q.description_en,
         q.type, q.points, q.opens_at, q.closes_at, q.position
  FROM public_quests_of(ev) AS q JOIN category c ON c.id = q.category_id AND c.event_id = ev.id
  ORDER BY c.position, c.id, q.position, q.id;
END $$;
REVOKE ALL ON FUNCTION public_event_quests(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_event_quests(text) TO questify_app;
