"use client";

import { formatNumber, type GroupPushView, type Language } from "@questify/shared";
import { Answer, type Read } from "#src/components/console/Answer.tsx";
import { LongList } from "#src/components/console/LongList.tsx";
import { PushDrawer } from "#src/components/console/PushDrawer.tsx";
import { SavedText } from "#src/components/console/SavedText.tsx";
import { readCities } from "#src/lib/cities.ts";
import { nameIn } from "#src/lib/console.ts";
import {
  GROUP_PUSH_API,
  readPushes,
  savedPushText,
  whereText,
  type Places,
} from "#src/lib/console-group-push.ts";
import { SHOWN_TEMPLATES, TEMPLATES_API, readTemplates } from "#src/lib/console-messaging.ts";
import { momentText } from "#src/lib/console-today.ts";
import { readInterests } from "#src/lib/interests.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import type { useDrawerAddress } from "#src/ui/address.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;

/** What a read has answered; nothing until it has. */
const rowsOf = <Row,>({ state }: Read<readonly Row[]>): readonly Row[] =>
  state.kind === "ready" ? state.value : [];

/** Who got it: an event's players, or those who said yes to offers, in a city and by what they like. */
function audienceText(push: GroupPushView, language: Language, places: Places): string {
  const t = translatorFor(language);
  if (push.event === null) {
    return t("console.push.row.promo", { where: whereText(push, language, places) });
  }
  const { name, joinCode } = push.event;
  return t("console.push.row.event", { name: nameIn(name, language), code: isolate(joinCode) });
}

function PushRow({
  language,
  push,
  places,
  now,
}: Speaks & Readonly<{ push: GroupPushView; places: Places; now: number | null }>) {
  const t = translatorFor(language);
  const count = (of: number) => formatNumber(of, language);
  return (
    <ListRow
      language={language}
      title={push.title[language]}
      quote={push.body[language]}
      state={
        push.state === "sending" ? (
          <Badge tone="info">{t("console.push.state.sending")}</Badge>
        ) : undefined
      }
      facts={[
        audienceText(push, language, places),
        t("hq.push.reached", { count: count(push.reach) }),
        push.capped > 0 ? t("hq.push.skipped", { count: count(push.capped) }) : null,
      ]}
      figure={now === null ? null : momentText(push.createdAt, now, language)}
    />
  );
}

/** The pushes sent to a group so far (T-706b, FR-1777), newest first, with the drawers for a new one and the saved text. */
export function Pushes({
  language,
  drawer: { adding, editing, close },
}: Speaks & Readonly<{ drawer: ReturnType<typeof useDrawerAddress> }>) {
  const t = translatorFor(language);
  const now = useNow();
  const { say } = useToast();
  const sent = useConsoleRead(GROUP_PUSH_API, readPushes);
  const templates = useConsoleRead(TEMPLATES_API, readTemplates);
  const cities = useConsoleRead("/v1/cities", readCities);
  const interests = useConsoleRead("/v1/interests", readInterests);
  const places = { cities: rowsOf(cities), interests: rowsOf(interests) };
  const texts = rowsOf(templates);
  return (
    <>
      <Answer language={language} read={sent}>
        {(pushes) =>
          pushes.length === 0 ? (
            <StateView art="horn" title={t("console.push.history.none")} />
          ) : (
            <LongList
              language={language}
              label={t("console.push.history")}
              rows={pushes}
              first={20}
              row={(push) => (
                <PushRow key={push.id} language={language} push={push} places={places} now={now} />
              )}
            />
          )
        }
      </Answer>
      {adding ? (
        <PushDrawer
          language={language}
          lists={{ cities, interests }}
          places={places}
          saved={savedPushText(texts)}
          close={close}
          done={() => {
            close();
            say(t("console.push.sent"));
            void sent.reload();
          }}
        />
      ) : null}
      {editing === SAVED_TEXT ? (
        <SavedText
          language={language}
          row={texts.find(({ key }) => SHOWN_TEMPLATES.some((shown) => shown === key))}
          read={templates}
          close={close}
        />
      ) : null}
    </>
  );
}

/** The address of the saved text's drawer (`?edit=text`). */
export const SAVED_TEXT = "text";
