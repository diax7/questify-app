-- Gives the table `questify_counts` every line of the file on standard input (counts.jsonl) that it lacks, and forgets those
-- older than `oldest`. No line holds the two characters that CSV is told to look for, so each arrives as it is.
\set QUIET on
CREATE TEMPORARY TABLE book (line text NOT NULL);
\copy book FROM pstdin WITH (FORMAT csv, DELIMITER E'\x02', QUOTE E'\x01')
INSERT INTO questify_counts SELECT (line::jsonb ->> 'at')::bigint, line::jsonb FROM book ON CONFLICT DO NOTHING;
DELETE FROM questify_counts WHERE at < :oldest;
