-- A quest whose type is switched off is nobody's to see (found by the re-check of 0217; plan
-- docs/plans/2026-12-24-player-server.md section 9). A function only, no table is locked.

-- As 0078, and not a quest of a type the event, its organizer or Questify has switched off: no list of quests shows it
-- (`switched-off.ts`; `public_quests_of`), so no report, sponsor or notice may take it for one the member sees. A report keeps the
-- quest's place and tip, and the player's own data export gives the report back.
CREATE OR REPLACE FUNCTION member_sees_quest(member uuid, target uuid) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  q  quest;
  c  category;
  ev event;
BEGIN
  SELECT x.* INTO q FROM quest x WHERE x.id = target;
  IF NOT FOUND OR NOT q.visible OR coalesce(q.opens_at > now(), false) OR coalesce(q.closes_at <= now(), false) THEN
    RETURN false;
  END IF;
  -- Asked once for every member an event notice goes to, so the other types pay nothing here: no query in the condition.
  IF q.type IN ('share', 'meet', 'game') THEN
    SELECT x.* INTO ev FROM event x WHERE x.id = q.event_id;
    IF NOT feature_enabled(ev, CASE q.type WHEN 'share' THEN 'shareQuests' WHEN 'meet' THEN 'meetSomeone'
                                           ELSE 'miniGames' END) THEN
      RETURN false;
    END IF;
  END IF;
  SELECT x.* INTO c FROM category x
  WHERE x.id = q.category_id AND x.event_id = q.event_id
    AND EXISTS (SELECT 1 FROM enrollment n WHERE n.id = member AND n.event_id = q.event_id);
  IF NOT FOUND OR (q.flash AND NOT flash_shown(q)) THEN
    RETURN false;
  END IF;
  -- A category with no audience that is not hidden is seen by every member: no call for the usual case.
  RETURN (c.audience_kind IS NULL AND NOT c.hidden) OR sees_category(member, c);
END $$;
