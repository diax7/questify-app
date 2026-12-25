"use client";

import { formatNumber, oneLanguageSchema, type OneLanguage } from "@questify/shared";
import { useDropDeadLink } from "#src/components/inbox/use-opened.ts";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { NotLoaded } from "#src/components/overview/NotLoaded.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { LANGUAGES, oneLanguageRow } from "#src/lib/one-language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

const answerOf = (body: unknown): OneLanguage | undefined => oneLanguageSchema.safeParse(body).data;

/** Every text of the event that stands in one language, each leading to the place where the other one is written. */
function Things({
  info,
  answer: { total, things },
  close,
}: Readonly<{ info: EventInfo; answer: OneLanguage; close: () => void }>) {
  const { language } = info;
  const t = useTranslator(language);
  const shown = formatNumber(things.length, language);
  const count = formatNumber(total, language);
  return (
    <Drawer
      language={language}
      title={t("studio.oneLanguage")}
      state={
        things.length < total ? (
          <Badge>{t("studio.oneLanguage.first", { shown, count })}</Badge>
        ) : undefined
      }
      close={close}
    >
      <List label={t("studio.oneLanguage")}>
        {things
          .map((thing) => oneLanguageRow(thing, language, t))
          .map(({ key, title, page, icon, path }) => (
            <ListRow
              key={key}
              language={language}
              title={title}
              href={`${eventPages(info)}${path}`}
              icon={icon}
              facts={[page]}
            />
          ))}
      </List>
    </Drawer>
  );
}

/**
 * The quiet line of the checks before the start (ADR-898): how many things of the event have words in one language only.
 * It counts for nothing in the checklist and blocks nothing; it leads to them. An event without any shows nothing.
 */
export function OneLanguageLine({ info }: Readonly<{ info: EventInfo }>) {
  const { language } = info;
  const t = useTranslator(language);
  const api = eventApi(info);
  const { state, reload } = useEventRead(`${api}/one-language`, answerOf, api);
  const { editing, editHref, close } = useDrawerAddress();
  const answer = state.kind === "ready" ? state.value : null;
  const asked = editing === LANGUAGES;
  useDropDeadLink(asked && answer?.total === 0, close);
  if (state.kind === "failed") {
    return <NotLoaded language={language} what={t("studio.oneLanguage")} retry={reload} />;
  }
  if (answer === null || answer.total === 0) {
    return null;
  }
  return (
    <>
      <List>
        <ListRow
          language={language}
          title={t("studio.oneLanguage.count", { count: formatNumber(answer.total, language) })}
          href={editHref(LANGUAGES)}
          icon="globe"
          current={asked}
        />
      </List>
      {asked ? <Things info={info} answer={answer} close={close} /> : null}
    </>
  );
}
