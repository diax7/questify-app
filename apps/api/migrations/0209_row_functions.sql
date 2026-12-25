-- The four functions that read a whole row of `event` or `event_streak` get a text body (ADR-861).
--
-- PostgreSQL 17.12 and 16.16 (November 2026, CVE-2026-6460) refuse to add a column with a default to a table while a
-- function with a standard body (RETURN, BEGIN ATOMIC) takes the table's row. A database made before that update would
-- keep running, and the next migration that adds such a column to `event` would fail. The answers, arguments, owners,
-- rights and inlining stay as they are. A new database makes the first three this way from the start: 0030 and 0035
-- were restated for it, and the runner accepts the text they were deployed with.
--
-- None is SECURITY DEFINER and none has a setting, so the planner inlines them (docs/rules.md, ADR-354 (5)). A text body
-- finds its names when it is planned, so the one name outside pg_catalog is written with its schema.
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.event_day(at timestamptz, ev event) RETURNS date
  LANGUAGE sql STABLE AS $$
  SELECT ((at AT TIME ZONE ev.timezone) - make_interval(hours => ev.day_start_hour))::date
$$;

CREATE OR REPLACE FUNCTION public.event_day_start(ev event, day date) RETURNS timestamptz
  LANGUAGE sql STABLE AS $$
  SELECT (day + make_interval(hours => ev.day_start_hour)) AT TIME ZONE ev.timezone
$$;

CREATE OR REPLACE FUNCTION public.event_multi_day(ev event) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT ev.starts_at IS NOT NULL AND ev.ends_at IS NOT NULL
    AND public.event_day(ev.starts_at, ev) <> public.event_day(ev.ends_at - interval '1 microsecond', ev)
$$;

CREATE OR REPLACE FUNCTION public.streak_day_closed(settings event_streak, day date) RETURNS boolean
  LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(extract(isodow FROM day)::smallint = ANY (settings.closed_weekdays)
                  OR day = ANY (settings.closed_days), false)
$$;
