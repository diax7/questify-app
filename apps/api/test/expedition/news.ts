import type { Bilingual } from "#test/expedition/client";
import type { EventRef, Stage } from "#test/expedition/stage";

export type PastNews = Readonly<{ at: Date; title: Bilingual; body: Bilingual }>;

/** Bulletins of days gone by: the route only sends now or later. They reached no phone, so no notice stands behind them. */
export async function writePastNews(
  { owner, staff }: Stage,
  event: EventRef,
  news: readonly PastNews[],
): Promise<void> {
  for (const { at, title, body } of news) {
    await owner.query(
      `INSERT INTO announcement (organizer_id, event_id, created_by, title_en, title_ar, body_en, body_ar, push_body_en,
                                 push_body_ar, status, send_at, sent_at, created_at, press, notice_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $6, $7, 'sent', $8, $8, $8, encode(sha256(convert_to($4, 'UTF8')), 'hex'), -1)`,
      [event.orgId, event.eventId, staff.editor, title.en, title.ar, body.en, body.ar, at],
    );
  }
}
