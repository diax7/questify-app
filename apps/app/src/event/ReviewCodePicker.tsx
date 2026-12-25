import { useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import {
  REVIEW_KIND_TEXT,
  fetchReviewCodes,
  fetchReviewMeetCode,
  pickOf,
  type ReviewCode,
  type ReviewCodeKind,
} from "#src/event/review-codes.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useRead } from "#src/questify/use-read.ts";

const PICTURES: Readonly<Record<ReviewCodeKind, ArtName>> = {
  quest: questArt("scan_qr").icon,
  step: questArt("passport").icon,
  reveal: IDEA_ART.hidden,
  meet: questArt("meet").icon,
};

/** The event's codes, one row each: its quest or stage, what kind of code it is, and the step's own name. */
function Codes({
  eventId,
  onPicked,
}: Readonly<{ eventId: string; onPicked: (data: string) => void }>) {
  const { t, language } = useI18n();
  const read = useRead(async () => {
    const answer = await fetchReviewCodes(api.session, eventId);
    return answer.kind === "codes" ? answer.codes : null;
  }, [eventId]);
  const [problem, setProblem] = useState<string | null>(null);
  const asking = useRef(false);

  /** A meeting needs the fresh code of a player who does not exist; every other code is as printed. */
  const pick = async (code: ReviewCode) => {
    const chosen = pickOf(code);
    if (chosen === undefined || asking.current) return;
    if (chosen.kind === "scan") {
      onPicked(chosen.data);
      return;
    }
    asking.current = true;
    const meet = await fetchReviewMeetCode(api.session, eventId, chosen.questId);
    asking.current = false;
    if (meet.kind === "code") onPicked(meet.code);
    else
      setProblem(
        t(meet.kind === "none_left" ? "scanner.review.noneLeft" : "scanner.review.failed"),
      );
  };

  const noteOf = ({ kind, label }: ReviewCode) =>
    [t(REVIEW_KIND_TEXT[kind]), label === null ? "" : textIn(label, language)]
      .filter((part) => part !== "")
      .join(" · ");

  return (
    <Loaded read={read} size="section" rows={5}>
      {(codes) =>
        codes.length === 0 ? (
          <StateView size="section" pose="search" title={t("scanner.review.empty")} />
        ) : (
          <>
            {problem === null ? null : <Alarm text={problem} />}
            <Rows>
              {codes.map((code) => (
                <Row
                  key={`${code.kind}:${code.id}`}
                  art={PICTURES[code.kind]}
                  title={textIn(code.title, language)}
                  note={noteOf(code)}
                  onPress={() => void pick(code)}
                />
              ))}
            </Rows>
          </>
        )
      }
    </Loaded>
  );
}

/**
 * The codes of the App Review demo (T-710b, FR-303's review half, ADR-565): the scanner offers them only when Home said
 * the player is the reviewer in the demo event (`useReviewDemo`). The picked one goes to the scanner's own hands, so
 * every rule is the one a real scan meets. No picture and no gallery: the server decides who sees the list.
 */
export function ReviewCodePicker({
  eventId,
  onScan,
}: Readonly<{ eventId: string; onScan: (data: string) => void }>) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="quiet" label={t("scanner.review.pick")} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={t("scanner.review.title")} onClose={() => setOpen(false)}>
        {open ? (
          <Codes
            eventId={eventId}
            onPicked={(data) => {
              setOpen(false);
              onScan(data);
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}
