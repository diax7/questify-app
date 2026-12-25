-- After the review of 0245 to 0250 (order server-extras): the release that runs while this one is deployed, or after it
-- was taken back, reads the help articles by the parts it knows and by no others. An article's topic (0248) is
-- therefore answered to whoever asks for it; without that the answer is the one from before 0248. No table, column,
-- index, trigger or policy changes.
SET LOCAL lock_timeout = '10s';

-- As 0248: the published articles in their order. `group` is there only `with_group`.
DROP FUNCTION help_articles();
CREATE FUNCTION help_articles(with_group boolean DEFAULT false) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
                            'id', h.id,
                            'question', jsonb_build_object('ar', h.question_ar, 'en', h.question_en),
                            'answer', jsonb_build_object('ar', h.answer_ar, 'en', h.answer_en))
                          || CASE WHEN with_group THEN jsonb_build_object('group', h.help_group) ELSE '{}' END
                          ORDER BY h.position, h.id), '[]'::jsonb)
          FROM help_article h WHERE h.published);
END $$;
REVOKE ALL ON FUNCTION help_articles(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION help_articles(boolean) TO questify_app;
