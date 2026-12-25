-- Two answers that say more (order server-after-review, points 7 and 9).
--
-- A help article: whoever saves one may say which state of it they read, as `updatedAt` in the document (null for an
-- article that is not there yet). When somebody else saved in between, the save is refused as stale (CA409, as the
-- other catalog doors do); until now the later of two admins overwrote the earlier one without knowing it. A save that
-- does not say it goes through as before, and so does one that changes nothing, so a save sent again because its answer
-- got lost is no conflict.
--
-- A player's notices: each row says what its event is called now. A notice with Questify's own words carries the name
-- itself; a text an organizer wrote does not, and the API sends the name beside it.
--
-- The API of the release before goes on working: it sends no `updatedAt`, and leaves a new key alone. No table, index,
-- trigger, policy or grant changes.
SET LOCAL lock_timeout = '10s';

-- Last body: 0248. New: the check of what the admin read.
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
  IF existed AND admin_help_doc(old) = edited THEN
    RETURN edited || jsonb_build_object('id', old.id, 'updatedAt', old.updated_at);
  END IF;
  -- To the millisecond: a browser keeps no finer time.
  IF doc ? 'updatedAt' AND date_trunc('milliseconds', (doc ->> 'updatedAt')::timestamptz)
                           IS DISTINCT FROM date_trunc('milliseconds', old.updated_at) THEN
    RAISE EXCEPTION 'the article changed after it was read' USING ERRCODE = 'CA409';
  END IF;
  IF existed THEN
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

-- Last body: 0121. New: the event's names.
CREATE OR REPLACE FUNCTION own_notifications(before bigint, size integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  who uuid := push_player();
BEGIN
  RETURN coalesce((
    SELECT jsonb_agg(x.item ORDER BY x.id DESC)
    FROM (SELECT c.id, jsonb_build_object(
                   'id', c.id, 'kind', nt.kind, 'class', k.class, 'topic', k.topic, 'eventId', c.event_id,
                   'refs', nt.refs, 'params', nt.params, 'createdAt', c.created_at, 'read', c.read_at IS NOT NULL,
                   'terms', e.config -> 'terms', 'timezone', e.timezone,
                   'event', CASE WHEN e.id IS NOT NULL
                                 THEN jsonb_build_object('ar', e.name_ar, 'en', e.name_en) END) AS item
          FROM notification c
          JOIN notice nt ON nt.id = c.notice_id
          JOIN notice_kind k ON k.kind = nt.kind
          LEFT JOIN event e ON e.id = c.event_id
          WHERE c.player_id = who AND (before IS NULL OR c.id < before) AND NOT notice_withdrawn(nt)
          ORDER BY c.id DESC
          LIMIT least(greatest(coalesce(size, 20), 1), 50)) x), '[]'::jsonb);
END $$;
