-- The functions behind the event card and the join as plpgsql (ADR-852, after ADR-670 and migration 0148).
--
-- PostgreSQL plans a LANGUAGE sql function that is a definer or has a SET clause again on every call; plpgsql keeps the
-- plan. These ten run on every card read or join, the two requests a whole hall sends in the same minute. Since 0211
-- the card also asks for the rules, whose planning alone took almost half of it.
--
-- As in 0148 only the language and the frame around the query change: same signature, owner, grants, SECURITY DEFINER,
-- search_path and volatility, `#variable_conflict use_column` as in a SQL function, a scalar by SELECT ... INTO, a set
-- by RETURN QUERY. test/db/hot-path-plpgsql.int.test.ts compares every answer with the old body's.
--
-- Catalog only: no table is locked, and an API started before this file keeps working. Rollback: a new migration made
-- of the `definition` values of these ten in test/db/hot-path-plpgsql.fixture.json.
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION erased_marked(holder uuid, target_event uuid, mark text) RETURNS boolean
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_value boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM player_fingerprint f JOIN erased_mark m ON m.fingerprint = f.fingerprint
    WHERE f.player_id = holder AND m.event_id IS NOT DISTINCT FROM target_event AND m.kind = mark
      AND (m.expires_at IS NULL OR m.expires_at > now()))
    INTO found_value;
  RETURN found_value;
END $$;

CREATE OR REPLACE FUNCTION event_join_fields_json(target uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_value jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'labelAr', f.label_ar,
                                               'labelEn', f.label_en, 'required', f.required,
                                               'options', f.options)
                            ORDER BY f.position, f.id), '[]'::jsonb)
    INTO found_value
  FROM event_join_field f WHERE f.event_id = target;
  RETURN found_value;
END $$;

CREATE OR REPLACE FUNCTION event_name_notice(ev event) RETURNS text
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN CASE WHEN ev.name_display = 'username' THEN NULL ELSE ev.name_audience END;
END $$;

CREATE OR REPLACE FUNCTION feature_enabled(ev event, feature text) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN coalesce(ev.config -> 'features' -> feature <> 'false'::jsonb, true)
     AND platform_feature_on(ev.organizer_id, feature);
END $$;

CREATE OR REPLACE FUNCTION platform_feature_on(org uuid, k text) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_value boolean;
BEGIN
  SELECT coalesce(
    (SELECT o.enabled FROM organizer_feature_override o WHERE o.organizer_id = org AND o.feature = k),
    coalesce((SELECT s.value -> k -> 'enabled' <> 'false'::jsonb FROM platform_setting s WHERE s.key = 'features'),
             true))
    INTO found_value;
  RETURN found_value;
END $$;

CREATE OR REPLACE FUNCTION player_invited(target_event uuid, target_player uuid) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_value boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM player_contact pc JOIN event_guest g ON g.event_id = target_event
    WHERE pc.player_id = target_player
      AND ((g.kind = 'phone' AND g.value = pc.phone_e164) OR (g.kind = 'email' AND g.value = pc.email)))
    INTO found_value;
  RETURN found_value;
END $$;

CREATE OR REPLACE FUNCTION public_event(code text)
  RETURNS TABLE (id uuid, join_code text, name_ar text, name_en text, venue_ar text, venue_en text, kind text,
                 timezone text, starts_at timestamptz, ends_at timestamptz, status_now text, access text,
                 join_methods text[])
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT e.id, e.join_code, e.name_ar, e.name_en, e.venue_ar, e.venue_en, e.kind, e.timezone, e.starts_at, e.ends_at,
         event_status_now(e.status, e.starts_at, e.ends_at), e.access, e.join_methods
  FROM event e
  WHERE lower(e.join_code) = lower(code) AND e.status NOT IN ('draft', 'archived') AND NOT event_suspended(e.id);
END $$;

CREATE OR REPLACE FUNCTION public_event_join_rules(code text)
  RETURNS TABLE (guest_list_only boolean, email_domains text[], welcome_points integer, fields jsonb,
                 name_display text, name_audience text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT e.guest_list_only, e.email_domains, e.welcome_points, event_join_fields_json(e.id), e.name_display,
         e.name_audience
  FROM event e
  WHERE lower(e.join_code) = lower(code) AND e.status NOT IN ('draft', 'archived') AND NOT event_suspended(e.id);
END $$;

CREATE OR REPLACE FUNCTION public_event_rules(code text) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_value jsonb;
BEGIN
  SELECT rules_of(e) INTO found_value FROM event e
  WHERE lower(e.join_code) = lower(code) AND e.status NOT IN ('draft', 'archived') AND NOT event_suspended(e.id);
  RETURN found_value;
END $$;

CREATE OR REPLACE FUNCTION rules_of(ev event) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_value jsonb;
BEGIN
  SELECT jsonb_build_object(
    'rankPrizes', ev.rank_prizes,
    'prizes', CASE WHEN ev.rank_prizes THEN (
      SELECT coalesce(jsonb_agg(jsonb_build_object('rankFrom', p.rank_from, 'rankTo', p.rank_to, 'kind', p.kind,
                                                   'nameAr', p.name_ar, 'nameEn', p.name_en) ORDER BY p.rank_from),
                      '[]')
      FROM rank_prize p WHERE p.event_id = ev.id AND p.status = 'active') ELSE '[]'::jsonb END,
    'organizer', (SELECT o.name FROM organizer o WHERE o.id = ev.organizer_id),
    'endsAt', ev.ends_at,
    'timezone', ev.timezone,
    'claimUntil', (SELECT x.claim_until FROM event_result x WHERE x.event_id = ev.id),
    'rulesAr', ev.rules_ar,
    'rulesEn', ev.rules_en)
    INTO found_value;
  RETURN found_value;
END $$;
