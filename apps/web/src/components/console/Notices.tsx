"use client";

import type { Language, NoticesView } from "@questify/shared";
import { useState } from "react";
import { BannerPart } from "#src/components/console/BannerPart.tsx";
import { Part } from "#src/components/console/Parts.tsx";
import { EventByCode, PauseDialog, type Pausing } from "#src/components/console/PauseDialog.tsx";
import { useRowsFocus } from "#src/components/console/use-rows-focus.ts";
import { actionId } from "#src/components/inbox/use-answered.ts";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { nameIn } from "#src/lib/console.ts";
import {
  EVENT_MAINTENANCE_PATH,
  GLOBAL_MAINTENANCE_PATH,
  eventResumePath,
  type PausedEvent,
} from "#src/lib/console-notices.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

type Speaks = Readonly<{ language: Language }>;
type Ask = (what: Pausing) => void;
/** Lets play run again. The toast's Undo pauses it with the same words. */
type Resume = (resume: Change, pause: Change) => void;

/** Whether play runs at all: pausing it stands in the menu, letting it run again on the row. */
function EveryEvent({
  language,
  paused,
  busy,
  ask,
  resume,
}: Speaks &
  Readonly<{
    paused: NoticesView["maintenance"]["global"];
    busy: boolean;
    ask: Ask;
    resume: Resume;
  }>) {
  const t = translatorFor(language);
  const title = t("hq.settings.everywhere");
  const path = GLOBAL_MAINTENANCE_PATH;
  return paused === null ? (
    <ListRow
      language={language}
      title={title}
      state={<Badge tone="success">{t("hq.settings.playing")}</Badge>}
      menu={[
        {
          label: t("console.notices.pause"),
          icon: "pause",
          danger: true,
          select: () => ask({ whom: "all", message: null }),
        },
      ]}
    />
  ) : (
    <ListRow
      language={language}
      title={title}
      state={<Badge tone="danger">{t("studio.list.paused")}</Badge>}
      quote={paused[language]}
      action={
        <Button
          variant="primary"
          disabled={busy}
          onClick={() =>
            resume(
              { method: "DELETE", path },
              { method: "PUT", path, payload: { message: paused } },
            )
          }
        >
          {t("hq.settings.resume")}
        </Button>
      }
      menu={[
        {
          label: t("hq.settings.message.edit"),
          icon: "edit",
          select: () => ask({ whom: "all", message: paused }),
        },
      ]}
    />
  );
}

/** One event whose players cannot play, with the words they read. */
function PausedRow({
  language,
  event,
  busy,
  ask,
  resume,
}: Speaks & Readonly<{ event: PausedEvent; busy: boolean; ask: Ask; resume: Resume }>) {
  const t = translatorFor(language);
  const { eventId, joinCode, message } = event;
  const name = nameIn(event.name, language);
  const word = t("hq.settings.resume");
  return (
    <ListRow
      language={language}
      title={name}
      href={`/${language}/console/events/${eventId}`}
      state={<Badge tone="warning">{t("studio.list.paused")}</Badge>}
      facts={[joinCode]}
      quote={message[language]}
      action={
        <Button
          id={actionId(eventId)}
          disabled={busy}
          aria-label={t("liveOps.rowAction", { action: word, name })}
          onClick={() =>
            resume(
              { method: "DELETE", path: eventResumePath(eventId) },
              { method: "PUT", path: EVENT_MAINTENANCE_PATH, payload: { joinCode, message } },
            )
          }
        >
          {word}
        </Button>
      }
      menu={[
        {
          label: t("hq.settings.message.edit"),
          icon: "edit",
          select: () => ask({ whom: { joinCode, name }, message }),
        },
      ]}
    />
  );
}

/**
 * What stands in the way of play, everywhere or in single events, and the banner on Questify Home (T-703b, FR-1771,
 * FR-1772).
 */
export function Notices({
  language,
  notices,
  reload,
}: Speaks & Readonly<{ notices: NoticesView; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { maintenance } = notices;
  const { busy, change } = useChange(language, "");
  /** The dialog that is open: `code` asks which event it is about. */
  const [asked, setAsked] = useState<Pausing | "code" | null>(null);
  useRowsFocus(maintenance.events.map(({ eventId }) => eventId));
  const run = async (asking: Change, says?: string, undo?: () => void) => {
    await change(asking, says, undo);
    await reload();
  };
  const resume: Resume = (again, pause) =>
    void run(again, t("hq.settings.resumed"), () => void run(pause));
  const row = { language, busy, ask: setAsked, resume };
  return (
    <>
      <Part
        title={t("hq.settings.play")}
        action={<Button onClick={() => setAsked("code")}>{t("hq.settings.pause.one")}</Button>}
      >
        <List label={t("hq.settings.play")}>
          <EveryEvent {...row} paused={maintenance.global} />
          {maintenance.events.map((event) => (
            <PausedRow key={event.eventId} {...row} event={event} />
          ))}
        </List>
      </Part>
      <BannerPart language={language} notices={notices} reload={reload} />
      {asked === "code" ? (
        <EventByCode language={language} cancel={() => setAsked(null)} found={setAsked} />
      ) : asked === null ? null : (
        <PauseDialog
          language={language}
          asked={asked}
          cancel={() => setAsked(null)}
          done={() => {
            setAsked(null);
            void reload();
          }}
        />
      )}
    </>
  );
}
