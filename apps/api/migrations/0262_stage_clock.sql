-- The clock of an event's stages stops when the event ends (ADR-901): the day or week of a stage that starts again is
-- the one of the earlier of now and the event's last moment. What is done, its points, its bonus and its order stay as
-- they stood then.
--
-- event_clock is the one place that says the moment. A draft has no end yet: its rehearsal goes by today, whatever
-- dates it has.
--
-- category_resets_at is null when the event is over before the next start, so on the last day or in the last week too.
--
-- The API of the release before goes on working: names, arguments and answers keep their form.
SET LOCAL lock_timeout = '10s';

-- Inlined like event_day, so it carries no setting and has a text body (docs/rules.md, ADR-861).
CREATE FUNCTION event_clock(ev event) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN ev.status = 'draft' THEN now() ELSE least(now(), ev.ends_at - interval '1 microsecond') END
$$;
REVOKE ALL ON FUNCTION event_clock(event) FROM PUBLIC;

-- Last body: 0148. New: event_clock in the place of now().
CREATE OR REPLACE FUNCTION category_period_start(cat category, ev event) RETURNS timestamptz
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  found_value timestamptz;
BEGIN
  SELECT CASE cat.refresh
           WHEN 'daily' THEN event_day_start(ev, d.today)
           WHEN 'weekly' THEN event_day_start(ev, d.first + 7 * floor((d.today - d.first) / 7.0)::integer)
           ELSE '-infinity'::timestamptz
         END INTO found_value
  FROM (SELECT event_day(event_clock(ev), ev) AS today,
               event_day(coalesce(ev.starts_at, ev.created_at), ev) AS first) d;
  RETURN found_value;
END $$;

-- Last body: 0046. New: plpgsql, counted from the period's own start, and null when the event is over by then.
CREATE OR REPLACE FUNCTION category_resets_at(cat category, ev event) RETURNS timestamptz
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  days_long integer := CASE cat.refresh WHEN 'daily' THEN 1 WHEN 'weekly' THEN 7 END;
  next_start timestamptz;
BEGIN
  IF days_long IS NULL THEN
    RETURN NULL;
  END IF;
  next_start := event_day_start(ev, event_day(category_period_start(cat, ev), ev) + days_long);
  RETURN CASE WHEN ev.status = 'draft' OR ev.ends_at IS NULL OR next_start < ev.ends_at THEN next_start END;
END $$;
