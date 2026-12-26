-- The last day that is offered for collecting a prize (FR-520, ADR-162): the desk's last closing, as long as it is an
-- hour away, the shortest time the reveal takes; before, a desk that closed within a day got none, on the very
-- evening most winners are told. Without desk hours it stays the shop's closing, a day away at least. Never more than
-- 60 days, and none once the desk is about to close for good.
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION default_claim_until(ev event) RETURNS timestamptz
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  closing timestamptz := upper(ev.desk_hours);
  latest  timestamptz := now() + interval '60 days';
BEGIN
  IF closing IS NULL THEN
    RETURN least(greatest(ev.ends_at + make_interval(days => ev.shop_days_after), now() + interval '1 day'), latest);
  END IF;
  IF closing < now() + interval '1 hour' THEN
    RETURN NULL;
  END IF;
  RETURN least(closing, latest);
END $$;
