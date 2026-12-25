-- What the paired devices, the event's activity and the help page still asked for (order server-extras, points 10, 12 and
-- 15 to 17).
SET LOCAL lock_timeout = '10s';

-- ================================================================ the paired devices
-- As 0221, but a station and a kiosk read the event's words and coin too, not only a screen.
CREATE OR REPLACE FUNCTION device_view() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  d         paired_device := current_device();
  ev        event%ROWTYPE;
  quest_row quest%ROWTYPE;
BEGIN
  SELECT * INTO ev FROM event e WHERE e.id = d.event_id;
  SELECT * INTO quest_row FROM quest q WHERE q.id = d.quest_id;
  RETURN jsonb_build_object(
    'kind', d.kind, 'label', d.label,
    'event', jsonb_build_object('nameAr', ev.name_ar, 'nameEn', ev.name_en),
    'quest', CASE WHEN d.quest_id IS NULL THEN NULL
                  ELSE jsonb_build_object('titleAr', quest_row.title_ar, 'titleEn', quest_row.title_en,
                                          'points', quest_row.points) END,
    'shut', CASE WHEN d.kind = 'screen' THEN screen_view_shut(ev)
                 WHEN device_paused(d) THEN 'paused'
                 ELSE device_quest_state(quest_row, d.kind) END,
    'scenes', CASE WHEN d.kind = 'screen' AND screen_view_shut(ev) IS NULL THEN to_jsonb(big_screen_running(ev)) END,
    'join', CASE WHEN d.kind = 'screen' AND 'code' = ANY (ev.join_methods)
                      AND event_status_now(ev.status, ev.starts_at, ev.ends_at) IN ('scheduled', 'live')
                      AND screen_view_shut(ev) IS NULL AND NOT event_suspended(ev.id) THEN ev.join_code END,
    'terms', ev.config -> 'terms');
END $$;
REVOKE ALL ON FUNCTION device_view() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION device_view() TO questify_app;

-- ================================================================ the event's figures
-- Whether the caller may read this event's figures: AN404 for one outside their organizer or event limit, as every door of
-- the analytics answers. The API asks it before it gives an answer it already has.
CREATE FUNCTION analytics_authorize(target_event uuid) RETURNS void
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM award_event_of(target_event);
END $$;
REVOKE ALL ON FUNCTION analytics_authorize(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION analytics_authorize(uuid) TO questify_app;

-- As 0222, but read from one hour earlier. When clocks go back, an hour of the event's own time happens twice and its
-- start names the second one; the first belongs to the same bucket. What is older still has no bucket in the series.
CREATE OR REPLACE FUNCTION analytics_activity(target_event uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev       event := award_event_of(target_event);
  first_at timestamptz;
  last_at  timestamptz;
  unit     text;
  step     interval;
  since    timestamp;
  upto     timestamp;
  series   jsonb;
BEGIN
  SELECT min(c.created_at), max(c.created_at) INTO first_at, last_at FROM quest_completion c WHERE c.event_id = ev.id;
  IF first_at IS NULL THEN
    RETURN jsonb_build_object('unit', 'hour', 'series', '[]'::jsonb);
  END IF;
  unit := CASE WHEN last_at - first_at <= interval '7 days' THEN 'hour' ELSE 'day' END;
  step := CASE unit WHEN 'hour' THEN interval '1 hour' ELSE interval '1 day' END;
  upto := date_trunc(unit, last_at AT TIME ZONE ev.timezone);
  since := greatest(date_trunc(unit, first_at AT TIME ZONE ev.timezone), upto - 399 * step);
  WITH removed AS MATERIALIZED (
    SELECT x.completion_id FROM ledger_note t JOIN ledger_entry x ON x.id = t.entry_id
    WHERE t.event_id = ev.id AND t.bulk_id IS NULL AND x.kind = 'removal' AND x.completion_id IS NOT NULL
  ), counted AS (
    SELECT date_trunc(unit, c.created_at AT TIME ZONE ev.timezone) AS bucket, count(*)::integer AS completions,
           count(DISTINCT c.enrollment_id)::integer AS players
    FROM quest_completion c
    WHERE c.event_id = ev.id AND c.created_at >= (since AT TIME ZONE ev.timezone) - interval '1 hour'
      AND c.id NOT IN (SELECT r.completion_id FROM removed r)
    GROUP BY 1
  )
  SELECT jsonb_agg(jsonb_build_object('at', to_char(b.bucket, 'YYYY-MM-DD"T"HH24:MI'),
                                      'completions', coalesce(n.completions, 0), 'players', coalesce(n.players, 0))
                   ORDER BY b.bucket) INTO series
  FROM generate_series(since, upto, step) AS b(bucket) LEFT JOIN counted n ON n.bucket = b.bucket;
  RETURN jsonb_build_object('unit', unit, 'series', series);
END $$;
REVOKE ALL ON FUNCTION analytics_activity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION analytics_activity(uuid) TO questify_app;

-- ================================================================ the help page by topic
-- The topic of an article, one of the five the help pictures show; null while nobody has chosen one.
ALTER TABLE help_article ADD COLUMN help_group text
  CONSTRAINT help_article_group_known CHECK (help_group IN ('question', 'problem', 'prize', 'report', 'app'));

-- As 0123 with `group`. In PL/pgSQL now, as the readers below, so their plans are kept.
CREATE OR REPLACE FUNCTION admin_help_doc(h help_article) RETURNS jsonb
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN jsonb_build_object(
    'question', jsonb_build_object('ar', h.question_ar, 'en', h.question_en),
    'answer', jsonb_build_object('ar', h.answer_ar, 'en', h.answer_en),
    'position', h.position, 'published', h.published, 'group', h.help_group);
END $$;
REVOKE ALL ON FUNCTION admin_help_doc(help_article) FROM PUBLIC;

-- As 0123 with `group`: the published articles in their order.
CREATE OR REPLACE FUNCTION help_articles() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
                            'id', h.id, 'group', h.help_group,
                            'question', jsonb_build_object('ar', h.question_ar, 'en', h.question_en),
                            'answer', jsonb_build_object('ar', h.answer_ar, 'en', h.answer_en))
                          ORDER BY h.position, h.id), '[]'::jsonb)
          FROM help_article h WHERE h.published);
END $$;
REVOKE ALL ON FUNCTION help_articles() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION help_articles() TO questify_app;

-- As 0123 with `group`: a document without it leaves the article's group as it is, null takes it away.
CREATE OR REPLACE FUNCTION admin_help_article_save(article_id text, doc jsonb, revert_of bigint, request uuid)
  RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  old     help_article;
  made    help_article;
  q_ar    text;
  q_en    text;
  a_ar    text;
  a_en    text;
  place   integer;
  shown   boolean;
  topic   text;
  edited  jsonb;
  existed boolean;
BEGIN
  PERFORM console_admin();
  IF article_id IS NULL OR article_id !~ '^[a-z][a-z0-9-]{0,63}$' THEN
    RAISE EXCEPTION 'the id must be lower-case letters, digits and hyphens' USING ERRCODE = 'CA400', DETAIL = 'id';
  END IF;
  SELECT * INTO old FROM help_article h WHERE h.id = article_id FOR UPDATE;
  existed := FOUND;
  IF revert_of IS NOT NULL THEN
    IF NOT existed THEN
      RAISE EXCEPTION 'no such article' USING ERRCODE = 'CA404';
    END IF;
    doc := catalog_revert_doc('help_article', article_id, revert_of);
  END IF;
  q_ar := help_text(doc #>> '{question,ar}', 'question.ar', 200);
  q_en := help_text(doc #>> '{question,en}', 'question.en', 200);
  a_ar := help_text(doc #>> '{answer,ar}', 'answer.ar', 4000);
  a_en := help_text(doc #>> '{answer,en}', 'answer.en', 4000);
  IF (q_ar = '') <> (a_ar = '') OR (q_en = '') <> (a_en = '') OR (q_ar = '' AND q_en = '') THEN
    RAISE EXCEPTION 'each language needs its question and its answer, and one language is required'
      USING ERRCODE = 'CA400', DETAIL = 'languages';
  END IF;
  place := (doc ->> 'position')::integer;
  shown := (doc ->> 'published')::boolean;
  IF place IS NULL OR place NOT BETWEEN 1 AND 1000 OR shown IS NULL THEN
    RAISE EXCEPTION 'position and published are required' USING ERRCODE = 'CA400', DETAIL = 'position';
  END IF;
  topic := CASE WHEN doc ? 'group' THEN doc ->> 'group' ELSE old.help_group END;
  IF topic NOT IN ('question', 'problem', 'prize', 'report', 'app') THEN
    RAISE EXCEPTION 'no such group' USING ERRCODE = 'CA400', DETAIL = 'group';
  END IF;
  edited := jsonb_build_object('question', jsonb_build_object('ar', q_ar, 'en', q_en),
                               'answer', jsonb_build_object('ar', a_ar, 'en', a_en),
                               'position', place, 'published', shown, 'group', topic);
  IF existed THEN
    IF admin_help_doc(old) = edited THEN
      RETURN edited || jsonb_build_object('id', old.id, 'updatedAt', old.updated_at);
    END IF;
    UPDATE help_article h SET question_ar = q_ar, question_en = q_en, answer_ar = a_ar, answer_en = a_en,
           position = place, published = shown, help_group = topic, updated_at = now()
    WHERE h.id = article_id RETURNING * INTO made;
  ELSE
    LOCK TABLE help_article IN SHARE ROW EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM help_article h WHERE h.id = article_id) THEN
      RAISE EXCEPTION 'an article with that id was just made' USING ERRCODE = 'CA409';
    END IF;
    INSERT INTO help_article (id, position, question_ar, question_en, answer_ar, answer_en, published, help_group)
    VALUES (article_id, place, q_ar, q_en, a_ar, a_en, shown, topic) RETURNING * INTO made;
  END IF;
  PERFORM catalog_audit(CASE WHEN revert_of IS NOT NULL THEN 'catalog.help.revert' ELSE 'catalog.help.update' END,
                        'help_article', article_id, CASE WHEN existed THEN admin_help_doc(old) END, edited, request);
  RETURN edited || jsonb_build_object('id', made.id, 'updatedAt', made.updated_at);
END $$;
REVOKE ALL ON FUNCTION admin_help_article_save(text, jsonb, bigint, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_help_article_save(text, jsonb, bigint, uuid) TO questify_app;

-- ================================================================ a door nobody opens any more
-- The console's menu reads the open reports from console_queues() (0220).
DROP FUNCTION console_report_counts();
