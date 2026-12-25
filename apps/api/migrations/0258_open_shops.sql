-- The list of a player's events says whether the points of each are there to be spent (order server-after-review,
-- point 4). A phone that has not opened an event yet showed all that was earned there, and after the first visit what
-- was left of it. Now `GET /v1/me/events` carries `shopOpen`, by the rule of the event's own Home: the shop's switch is
-- on and the shop has not closed. One new read, own rows only. No table, index, trigger, policy or table grant changes.
SET LOCAL lock_timeout = '10s';

-- The events of the calling player whose shop has not closed, as `event_shop` and Home judge one event: an active
-- member (a rehearsal's shop is open, T-211), the platform's, the organizer's and the event's switch, and no event
-- on hold.
CREATE FUNCTION own_open_shops() RETURNS TABLE (event_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT e.id
  FROM enrollment n JOIN event e ON e.id = n.event_id JOIN player p ON p.id = n.player_id
  WHERE n.player_id = app_player_id() AND n.status = 'active' AND p.status = 'active'
    AND (play_phase(e, n) = 'rehearsal'
         OR shop_state(e.status, e.starts_at, e.ends_at, e.shop_days_after) <> 'closed')
    AND feature_enabled(e, 'shop') AND NOT event_suspended(e.id);
END $$;
REVOKE ALL ON FUNCTION own_open_shops() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_open_shops() TO questify_app;
