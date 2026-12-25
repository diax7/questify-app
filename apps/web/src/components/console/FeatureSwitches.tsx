"use client";

import { asWritten, type FeatureRow, type Language } from "@questify/shared";
import { useState } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import { MessageFields } from "#src/components/console/MessageFields.tsx";
import { useReadNow, useSaving } from "#src/components/console/use-saving.ts";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import {
  NO_MESSAGE,
  SWITCHES_API,
  featurePath,
  nameKeyOf,
  readSwitches,
  takeMessage,
  type MessageDraft,
} from "#src/lib/console-switches.ts";
import { findsText } from "#src/lib/find-text.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Switch } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Named = Readonly<{ row: FeatureRow; name: string }>;

/**
 * Switching a feature off takes it from every player, so this says it once and asks for the words they read instead. The
 * same fields change those words later.
 */
function OffDialog({
  language,
  row,
  name,
  cancel,
  done,
  stale,
}: Named &
  Readonly<{
    language: Language;
    cancel: () => void;
    done: () => void;
    /** Somebody switched it on meanwhile, and that has been said: the page reads again what is off. */
    stale: () => void;
  }>) {
  const t = translatorFor(language);
  const [message, setMessage] = useState<MessageDraft>(
    row.message === null ? NO_MESSAGE : asWritten(row.message),
  );
  const [tried, setTried] = useState(false);
  const { failed } = useToast();
  const readNow = useReadNow(language);
  const { busy, save } = useSaving(language, done);
  /** New words are sent as switching off is, so only while it is off: a colleague may have switched it on again. */
  const whileOff = async (call: Change): Promise<readonly Change[] | null> => {
    const now = await readNow(SWITCHES_API, readSwitches);
    if (now?.features.find(({ key }) => key === row.key)?.enabled === true) {
      failed(t("hq.settings.message.isOn", { name: isolate(name) }));
      stale();
      return null;
    }
    return now === undefined ? null : [call];
  };
  const words = row.enabled
    ? {
        title: t("hq.settings.off.title", { name }),
        body: t("hq.settings.off.body"),
        action: t("hq.settings.off.go"),
      }
    : {
        title: t("hq.fact", { name: t("hq.settings.message"), value: name }),
        action: t("studio.save.save"),
      };
  return (
    <ActionDialog
      language={language}
      {...words}
      danger={row.enabled}
      busy={busy}
      cancel={cancel}
      send={(form) => {
        setTried(true);
        const taken = takeMessage(message, false);
        if (taken.ok) {
          const call = put(row, { enabled: false, message: taken.message });
          void save(row.enabled ? [call] : () => whileOff(call));
        } else {
          focusFirst(form);
        }
      }}
    >
      <MessageFields
        language={language}
        value={message}
        needed={false}
        tried={tried}
        busy={busy}
        change={setMessage}
      />
    </ActionDialog>
  );
}

const namedIn = (rows: readonly FeatureRow[], language: Language): readonly Named[] => {
  const t = translatorFor(language);
  return rows
    .map((row) => {
      const key = nameKeyOf("feature", row.key);
      return { row, name: key === undefined ? row.key : t(key) };
    })
    .toSorted((one, other) => one.name.localeCompare(other.name, language));
};

/** What the switch of a feature sends. */
const put = (
  row: FeatureRow,
  payload: Readonly<{ enabled: boolean; message: MessageDraft | null }>,
): Change => ({ method: "PUT", path: featurePath(row.key), payload });

/** Switching a feature, said with its name and each time with the way back. */
function useTurning(language: Language, reload: () => Promise<void>) {
  const { say } = useToast();
  const { busy, change } = useChange(language, "");
  const says = ({ name }: Named, on: boolean) =>
    translatorFor(language)(on ? "hq.settings.isOn" : "hq.settings.isOff", { name: isolate(name) });
  const turn = async (one: Named, on: boolean, undo?: () => void) => {
    const { row } = one;
    const asked = put(row, { enabled: on, message: on ? null : row.message });
    if ((await change(asked, says(one, on), undo)) !== null) {
      await reload();
    }
  };
  return {
    busy,
    on: (one: Named) => void turn(one, true, () => void turn(one, false)),
    /** The dialog has switched it off. */
    wentOff: (one: Named) => {
      say(says(one, false), () => void turn(one, true));
      void reload();
    },
  };
}

/**
 * Every feature of the app with its switch, for all events at once (T-703, FR-1405, FR-1769). What is off shows the words
 * players read instead.
 */
export function FeatureSwitches({
  language,
  rows,
  reload,
}: Readonly<{ language: Language; rows: readonly FeatureRow[]; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const list = useListFilter();
  const { saved } = useToast();
  const turning = useTurning(language, reload);
  const [asked, setAsked] = useState<Named | null>(null);
  const shown = namedIn(rows, language).filter(
    ({ row, name }) => (list.show !== "off" || !row.enabled) && findsText(list.query, [name]),
  );
  /** What is off has a menu, so all switches leave the room for one. */
  const someOff = shown.some(({ row }) => !row.enabled);
  const done = (one: Named) => {
    setAsked(null);
    if (one.row.enabled) {
      turning.wentOff(one);
    } else {
      saved();
      void reload();
    }
  };
  return (
    <>
      <ListToolbar
        language={language}
        list={list}
        total={rows.length}
        filters={[
          { key: "all", label: t("studio.list.all"), count: rows.length },
          {
            key: "off",
            label: t("studio.state.off"),
            count: rows.filter(({ enabled }) => !enabled).length,
          },
        ]}
      />
      {shown.length === 0 ? (
        <NoMatch language={language} list={list} />
      ) : (
        <List label={t("console.switches.tab.features")}>
          {shown.map((one) => (
            <ListRow
              key={one.row.key}
              tight
              language={language}
              title={one.name}
              quote={one.row.message?.[language]}
              action={
                <Switch
                  label={<ScreenReaderOnly>{one.name}</ScreenReaderOnly>}
                  checked={one.row.enabled}
                  disabled={turning.busy}
                  onChange={({ target }) => (target.checked ? turning.on(one) : setAsked(one))}
                />
              }
              menu={[
                !one.row.enabled && {
                  label: t("hq.settings.message.edit"),
                  icon: "edit",
                  select: () => setAsked(one),
                },
              ]}
              menuRoom={one.row.enabled && someOff}
            />
          ))}
        </List>
      )}
      {asked === null ? null : (
        <OffDialog
          language={language}
          {...asked}
          cancel={() => setAsked(null)}
          done={() => done(asked)}
          stale={() => {
            setAsked(null);
            void reload();
          }}
        />
      )}
    </>
  );
}
