-- The people erased in the last `minutes` minutes, players and staff: the time and the id, nothing else. After a restore to an
-- earlier moment they are erased again (docs/RUNBOOK.md, "Re-apply erasures after a restore (T-708, ADR-484)").
SELECT to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || ' ' || target_id
FROM audit_log
WHERE action IN ('player.delete', 'staff.erase') AND at > now() - make_interval(mins => :minutes)
ORDER BY at;
