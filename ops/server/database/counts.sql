-- How many rows every table holds, as one JSON object, all read at one moment (docs/SERVER.md, "Copies of the data").
-- Names and numbers only: no row is read out.
\set QUIET on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT coalesce(string_agg(format('SELECT %L AS name, count(*) AS n FROM %I.%I', c.relname, n.nspname, c.relname), ' UNION ALL '),
  'SELECT NULL::text AS name, 0 AS n WHERE false') AS every_table
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition \gset
SELECT coalesce(json_object_agg(name, n ORDER BY name), '{}') FROM (:every_table) AS counted;
COMMIT;
