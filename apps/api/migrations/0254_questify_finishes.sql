-- How many players finished each of Questify's own quests, for the console's list (order server-last, point W). No
-- table, column, index, trigger, policy or table grant changes.
SET LOCAL lock_timeout = '10s';

-- `questify_award` keeps one row for each player and quest, written when the quest paid; a deleted account's row stays,
-- so a count never falls. The review demo's players are left out, as in `console_numbers`.
CREATE FUNCTION questify_finishes() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM questify_admin();
  RETURN (
    SELECT coalesce(jsonb_object_agg(f.quest_id, f.players), '{}'::jsonb) FROM (
      SELECT a.quest_id, count(*) AS players FROM questify_award a
      WHERE NOT EXISTS (SELECT 1 FROM review_demo_player d WHERE d.player_id = a.player_id)
      GROUP BY a.quest_id
    ) f);
END $$;
REVOKE ALL ON FUNCTION questify_finishes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION questify_finishes() TO questify_app;
