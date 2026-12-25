-- 0224_legal_placeholders.sql: a legal text with an unfilled place can never be published (console spec (f) 5).
--
-- The drafts name what is still missing as {{CR_NUMBER}}. A published version is frozen and is what a person accepts, so
-- the text that is stored must be the whole text. The API fills the one value the code knows (the account-deletion page)
-- and names the others; this is the same wall in the database, for every other path: LG400, detail 'placeholder'. It
-- looks for the opening braces only, so a broken place ("{{CR_NUMBER}") is refused as well.
--
-- Only admin_legal_publish changes: the same signature, owner, rights and answer as in 0123.

SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION admin_legal_publish(doc text, new_version text, text_ar text, text_en text, why text, request uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  admin_id uuid := console_admin();
  current  text;
  clean_ar text := btrim(text_ar);
  clean_en text := btrim(text_en);
  clean_why text := nullif(btrim(why), '');
  made     legal_version;
BEGIN
  IF doc IS NULL OR doc NOT IN ('terms_of_use', 'privacy_policy', 'community_guidelines', 'organizer_terms',
                                'organizer_dpa', 'organizer_content_rules') THEN
    RAISE EXCEPTION 'unknown document' USING ERRCODE = 'LG400', DETAIL = 'document';
  END IF;
  IF new_version IS NULL OR new_version !~ '^[0-9]{1,4}(\.[0-9]{1,4}){0,2}$' THEN
    RAISE EXCEPTION 'the version must look like 1.2 or 2' USING ERRCODE = 'LG400', DETAIL = 'version';
  END IF;
  IF clean_ar IS NULL OR char_length(clean_ar) NOT BETWEEN 1 AND 100000 OR clean_ar ~ '\x00' THEN
    RAISE EXCEPTION 'the Arabic text must have 1 to 100000 characters' USING ERRCODE = 'LG400', DETAIL = 'text.ar';
  END IF;
  IF clean_en IS NULL OR char_length(clean_en) NOT BETWEEN 1 AND 100000 OR clean_en ~ '\x00' THEN
    RAISE EXCEPTION 'the English text must have 1 to 100000 characters' USING ERRCODE = 'LG400', DETAIL = 'text.en';
  END IF;
  IF strpos(clean_ar, '{{') > 0 OR strpos(clean_en, '{{') > 0 THEN
    RAISE EXCEPTION 'the text has a place that is not filled' USING ERRCODE = 'LG400', DETAIL = 'placeholder';
  END IF;
  IF clean_why IS NOT NULL AND char_length(clean_why) > 300 THEN
    RAISE EXCEPTION 'the note is at most 300 characters' USING ERRCODE = 'LG400', DETAIL = 'note';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('legal_version:' || doc));
  SELECT version INTO current FROM legal_in_force_rows() WHERE document = doc;
  IF current IS NOT NULL AND legal_version_key(new_version) <= legal_version_key(current) THEN
    RAISE EXCEPTION 'version % is not later than the version in force (%)', new_version, current
      USING ERRCODE = 'LG409', DETAIL = current;
  END IF;
  INSERT INTO legal_version (document, version, body_ar, body_en, note, published_by)
  VALUES (doc, new_version, clean_ar, clean_en, clean_why, admin_id)
  RETURNING * INTO made;
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, before, after, request_id)
  VALUES ('admin', admin_id, 'legal.publish', 'legal_document', doc,
          jsonb_build_object('version', current),
          jsonb_build_object('version', new_version, 'note', clean_why), request);
  RETURN jsonb_build_object('document', doc, 'version', made.version, 'publishedAt', made.published_at);
END $$;

REVOKE ALL ON FUNCTION admin_legal_publish(text, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_legal_publish(text, text, text, text, text, uuid) TO questify_app;
