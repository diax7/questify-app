"use client";

import { formatNumber, type Language } from "@questify/shared";
import { OnOff } from "#src/components/event/FeatureRows.tsx";
import { useOnOff } from "#src/components/event/use-on-off.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { holdOf, type Hold } from "#src/lib/flags.ts";
import { PAGE_MOST } from "#src/lib/use-pages.ts";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** How many players it is about: "100+" once there are more open cases than one answer holds, in both languages. */
const countOf = ({ players, more }: Hold, language: Language): string =>
  `${formatNumber(players, language)}${more ? "+\u200E" : ""}`;

/**
 * The desk's hold on the prizes of everybody with an open case (FR-1815), and how many people that is now. The owner
 * switches it: off lets those prizes go, so that asks first. An editor sees how it stands.
 */
export function HoldRow({
  language,
  api,
  owner,
}: Readonly<{
  language: Language;
  /** The event's address in the API. */
  api: string;
  owner: boolean;
}>) {
  const t = useTranslator(language);
  const { state } = useEventRead(`${api}/flags?status=open&limit=${PAGE_MOST}`, holdOf, api);
  const { ask, dialog } = useConfirmation(language);
  const hold = state.kind === "ready" ? state.value : null;
  const count = hold === null ? "" : countOf(hold, language);
  const label = t("liveOps.holdPrizes");
  const { on, busy, flip } = useOnOff(
    { language, api, ask },
    {
      path: "/flag-hold",
      now: hold?.on === true,
      payload: (next) => ({ on: next }),
      question: {
        title: t("liveOps.holdOffTitle"),
        body: t("liveOps.holdOffBody", { count }),
        confirmLabel: t("liveOps.holdOff"),
        tone: "danger",
      },
    },
  );
  return (
    <>
      <List>
        <ListRow
          tight
          language={language}
          icon="gift"
          title={label}
          state={infoTip(t, "liveOps.holdInfo")}
          facts={[
            // The line keeps its place until the number is there.
            hold === null
              ? "\u00A0"
              : t(count === "1" ? "liveOps.holdOne" : "liveOps.holdMany", { count }),
          ]}
          action={
            hold === null ? undefined : (
              <OnOff
                language={language}
                label={label}
                owner={owner}
                on={on}
                busy={busy}
                flip={flip}
              />
            )
          }
        />
      </List>
      {dialog}
    </>
  );
}
