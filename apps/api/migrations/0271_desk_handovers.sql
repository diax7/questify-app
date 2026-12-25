-- What has just changed hands at a prize desk, for the page My QR (T-206, T-612): what was handed over or paid in the
-- last day, newest first. The page can then say what became of a prize that has left the desk without asking the
-- shop of its event, which may be switched off. What the desk sold goes by the offer it was paid under as well.
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION my_desk_handovers() RETURNS TABLE(redemption_id uuid, event_id uuid, sale_id uuid, at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT d.id, n.event_id, s.id, d.ended_at
  FROM enrollment n
  JOIN redemption d ON d.enrollment_id = n.id AND d.status = 'handed_over' AND d.ended_at > now() - interval '1 day'
  LEFT JOIN desk_sale s ON s.redemption_id = d.id
  WHERE n.player_id = app_player_id() AND n.status = 'active'
  ORDER BY d.ended_at DESC, d.id
  LIMIT 20;
END $$;
REVOKE ALL ON FUNCTION my_desk_handovers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION my_desk_handovers() TO questify_app;
