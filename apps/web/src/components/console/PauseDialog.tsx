"use client";

import { asWritten, type Language } from "@questify/shared";
import { useRef, useState } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import { MessageFields } from "#src/components/console/MessageFields.tsx";
import { useRefused } from "#src/components/console/use-refused.ts";
import { useCalls, useReadNow, useSaving } from "#src/components/console/use-saving.ts";
import type { Change } from "#src/components/organizer/use-change.ts";
import { nameIn } from "#src/lib/console.ts";
import { eventPath, readEventAnswer } from "#src/lib/console-event.ts";
import {
  EVENT_MAINTENANCE_PATH,
  GLOBAL_MAINTENANCE_PATH,
  NOTICES_API,
  joinCodeOf,
  messageOf,
  readNotices,
  type PausedPlace,
} from "#src/lib/console-notices.ts";
import { eventByCodePath, readEventId } from "#src/lib/console-search.ts";
import { NO_MESSAGE, takeMessage, type MessageDraft } from "#src/lib/console-switches.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

type Opened = Readonly<{ language: Language; cancel: () => void }>;

/** Whose play it is about, and the words that stand there already when only they change. */
export type Pausing = Readonly<{ whom: PausedPlace; message: MessageDraft | null }>;

/** What the dialog says: a pause says where and what it does to players, a change of the words says nothing. */
function wordsOf({ whom, message }: Pausing, language: Language) {
  const t = translatorFor(language);
  if (message !== null) {
    const value = whom === "all" ? t("hq.settings.everywhere") : whom.name;
    return {
      title: t("hq.fact", { name: t("hq.settings.message"), value }),
      action: t("studio.save.save"),
    };
  }
  const pause = { action: t("console.notices.pause"), danger: true };
  return whom === "all"
    ? { ...pause, title: t("console.notices.pauseTitle"), body: t("hq.settings.pause.all") }
    : {
        ...pause,
        title: t("hq.settings.pause.title", { name: isolate(whom.name) }),
        body: t("hq.settings.pause.event"),
      };
}

/** The call for it, or null while the words are not right. */
function callFor(whom: PausedPlace, message: MessageDraft): Change | null {
  const taken = takeMessage(message, true);
  if (!taken.ok) {
    return null;
  }
  const words = { message: taken.message };
  return whom === "all"
    ? { method: "PUT", path: GLOBAL_MAINTENANCE_PATH, payload: words }
    : {
        method: "PUT",
        path: EVENT_MAINTENANCE_PATH,
        payload: { joinCode: whom.joinCode, ...words },
      };
}

/**
 * Which event: its join code is looked up before anything is asked about the event, so that the question can name it. A
 * code nobody has is said under the field. One that is paused already opens with the words its players read now.
 */
export function EventByCode({
  language,
  cancel,
  found,
}: Opened & Readonly<{ found: (event: Pausing) => void }>) {
  const t = translatorFor(language);
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const { refused, own, forget } = useRefused(language, ["not_found"], {
    not_found: t("hq.push.noEvent"),
  });
  const { busy, run } = useCalls(language);
  const readNow = useReadNow(language, own);
  const code = joinCodeOf(typed);
  const look = async (joinCode: string): Promise<null> => {
    const id = await readNow(eventByCodePath(joinCode), readEventId);
    if (id !== undefined) {
      const [event, notices] = await Promise.all([
        readNow(eventPath(id), readEventAnswer),
        readNow(NOTICES_API, readNotices),
      ]);
      if (event !== undefined && notices !== undefined) {
        const whom = { joinCode, name: nameIn(event.view.event.name, language) };
        found({ whom, message: messageOf(notices, whom) });
      }
    }
    return null;
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.settings.pause.one")}
      action={t("common.continue")}
      busy={false}
      held={busy}
      first={field}
      cancel={cancel}
      send={async (form) => {
        setTried(true);
        if (code !== undefined) {
          await run(() => look(code));
        }
        focusFirst(form);
      }}
    >
      <Field
        label={t("console.notices.events.code")}
        error={tried && code === undefined ? t("hq.push.needCode") : (refused ?? undefined)}
      >
        <Input
          ref={field}
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={12}
          value={typed}
          readOnly={busy}
          onChange={({ target }) => {
            setTyped(target.value);
            forget();
          }}
        />
      </Field>
    </ActionDialog>
  );
}

/** Pausing play for everybody or in one event, with the words players read meanwhile; the same fields change them later. */
export function PauseDialog({
  language,
  asked,
  cancel,
  done,
}: Opened &
  Readonly<{
    asked: Pausing;
    /** It is over, and what came of it is said: the page reads again what is paused. */
    done: () => void;
  }>) {
  const t = translatorFor(language);
  const { whom, message: before } = asked;
  const [message, setMessage] = useState<MessageDraft>(() => asWritten(before ?? NO_MESSAGE));
  const [tried, setTried] = useState(false);
  const { say, saved, failed } = useToast();
  const readNow = useReadNow(language);
  const { busy, save } = useSaving(language, () => {
    if (before !== null) {
      saved();
    } else {
      say(
        whom === "all"
          ? t("hq.settings.paused.all")
          : t("hq.settings.paused", { name: isolate(whom.name) }),
      );
    }
    done();
  });
  /** New words are sent as a pause is, so only while it is paused: a colleague may have let play run again. */
  const whilePaused = async (call: Change): Promise<readonly Change[] | null> => {
    const now = await readNow(NOTICES_API, readNotices);
    if (now !== undefined && messageOf(now, whom) === null) {
      failed(t("hq.settings.message.playing"));
      done();
      return null;
    }
    return now === undefined ? null : [call];
  };
  return (
    <ActionDialog
      language={language}
      {...wordsOf(asked, language)}
      busy={busy}
      cancel={cancel}
      send={(form) => {
        setTried(true);
        const call = callFor(whom, message);
        if (call === null) {
          focusFirst(form);
        } else {
          void save(before === null ? [call] : () => whilePaused(call));
        }
      }}
    >
      <MessageFields
        language={language}
        value={message}
        needed
        tried={tried}
        busy={busy}
        change={setMessage}
      />
    </ActionDialog>
  );
}
