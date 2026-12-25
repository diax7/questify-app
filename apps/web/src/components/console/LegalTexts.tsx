"use client";

import {
  LEGAL_NOTE_MAX,
  LEGAL_TEXT_MAX,
  joinList,
  type Language,
  type LegalDocumentId,
} from "@questify/shared";
import { useId, useRef, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { InBoth } from "#src/components/console/InBoth.tsx";
import { useRefused } from "#src/components/console/use-refused.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  LEGAL_API,
  ORGANIZER_DOCUMENTS,
  PLAYER_DOCUMENTS,
  checkPublish,
  missingIn,
  publicTextPath,
  publishDraftOf,
  readLegal,
  readPublicText,
  versionsPath,
  type LegalDocuments,
  type PublishDraft,
} from "#src/lib/console-legal.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { DOCUMENT_NAMES } from "#src/lib/legal-names.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { dayOf } from "#src/lib/saudi-time.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { Stack, SubHeading } from "#src/ui/Section.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Entry = LegalDocuments[number];
type Version = Entry["versions"][number];

const inForceOf = ({ versions }: Entry): Version | undefined =>
  versions.find(({ inForce }) => inForce);

const bindsPlayers = (document: LegalDocumentId): boolean =>
  PLAYER_DOCUMENTS.some((one) => one === document);

const hasNoText = ({ ar, en }: PublishDraft): boolean => `${ar}${en}`.trim() === "";

/** What is typed of a version, what is wrong with it once somebody tried to publish it, and the publishing. */
function usePublish(language: Language, entry: Entry, done: (version: string) => void) {
  const t = translatorFor(language);
  const [draft, setDraft] = useState<PublishDraft>(() =>
    publishDraftOf(inForceOf(entry)?.version ?? "0"),
  );
  const [tried, setTried] = useState(false);
  const { ask, dialog } = useConfirmation(language);
  const { refused, own, forget } = useRefused(language, ["version_not_newer"]);
  const openPlaces = (names: readonly string[]) =>
    t("hq.legal.open", { names: joinList(names.map(isolate), language) });
  const checked = checkPublish(draft);
  const { busy, taken, save } = useSaving(
    language,
    () => done(draft.version.trim()),
    (body) => {
      const missing = missingIn(body);
      return missing.length > 0 ? openPlaces(missing) : own(body);
    },
  );
  const problem = (field: keyof PublishDraft): string | undefined => {
    const fault = tried && !checked.ok ? checked.faults[field] : undefined;
    if (fault === undefined) {
      return field === "version" ? (refused ?? undefined) : undefined;
    }
    return fault.names.length > 0 ? openPlaces(fault.names) : t(fault.key);
  };
  const send = (form: HTMLFormElement) => {
    setTried(true);
    if (!checked.ok) {
      focusFirst(form);
      return;
    }
    const { doc } = checked;
    ask({
      title: t("hq.legal.publish.title", {
        name: t(DOCUMENT_NAMES[entry.document]),
        version: isolate(doc.version),
      }),
      body: t(`hq.legal.publish.${bindsPlayers(entry.document) ? "players" : "organizers"}`),
      confirmLabel: t("console.legal.publish"),
      run: async () => {
        const path = versionsPath(entry.document);
        if ((await save([{ method: "POST", path, payload: doc }])) === 0) {
          focusFirst(form);
        }
      },
    });
  };
  const { ar, en, note } = draft;
  return {
    draft,
    problem,
    busy,
    /** Neither text is written yet. */
    blank: hasNoText(draft),
    unsaved: !taken && [ar, en, note].some((text) => text.trim() !== ""),
    dialog,
    change: (part: Partial<PublishDraft>) => {
      setDraft((before) => ({ ...before, ...part }));
      forget();
    },
    /** Puts both texts in, unless somebody began to write one meanwhile. */
    fill: (text: Pick<PublishDraft, Language>) =>
      setDraft((before) => (hasNoText(before) ? { ...before, ...text } : before)),
    send,
  };
}

/** Puts the text in force into the form, to change a line of it. Only while nothing is written: it would replace that. */
function LoadCurrent({
  language,
  document,
  busy,
  load,
}: Speaks &
  Readonly<{
    document: LegalDocumentId;
    busy: boolean;
    load: (text: Readonly<{ ar: string; en: string }>) => void;
  }>) {
  const { failed } = useToast();
  const [reading, setReading] = useState(false);
  const read = async () => {
    setReading(true);
    const result = await requestJson("GET", publicTextPath(document));
    setReading(false);
    const text = result.ok ? readPublicText(result.body) : undefined;
    if (text === undefined) {
      failed();
    } else {
      load({ ar: text.ar ?? "", en: text.en ?? "" });
    }
  };
  return (
    <Button size="sm" disabled={busy || reading} aria-busy={reading} onClick={() => void read()}>
      {translatorFor(language)("console.legal.loadCurrent")}
    </Button>
  );
}

/** The next version of a document (T-707, FR-1781). It is in force at once and nobody can edit it: that is asked once. */
function PublishDrawer({
  language,
  entry,
  close,
  done,
}: Speaks & Readonly<{ entry: Entry; close: () => void; done: (version: string) => void }>) {
  const t = translatorFor(language);
  const { document } = entry;
  const texts = useRef<HTMLDivElement>(null);
  const form = usePublish(language, entry, done);
  const { draft, problem, busy, blank, unsaved, dialog, change, fill, send } = form;
  return (
    <>
      <FormDrawer
        language={language}
        title={t("console.legal.newVersion", { name: t(DOCUMENT_NAMES[document]) })}
        action={t("console.legal.publish")}
        busy={busy}
        unsaved={unsaved}
        close={close}
        send={send}
      >
        <Field label={t("console.legal.version")} error={problem("version")}>
          <Input
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            maxLength={14}
            value={draft.version}
            readOnly={busy}
            onChange={(typed) => change({ version: typed.target.value })}
          />
        </Field>
        <div ref={texts} className={styles.fields}>
          {inForceOf(entry)?.hasText === true && blank ? (
            <LoadCurrent
              language={language}
              document={document}
              busy={busy}
              load={(text) => {
                fill(text);
                // The button is gone now: the first text it wrote takes the focus.
                texts.current?.querySelector("textarea")?.focus();
              }}
            />
          ) : null}
          <InBoth
            language={language}
            labels={{ ar: t("console.legal.textAr"), en: t("console.legal.textEn") }}
            value={draft}
            errors={{ ar: problem("ar"), en: problem("en") }}
            limit={LEGAL_TEXT_MAX}
            lines={14}
            needsBoth
            busy={busy}
            change={({ ar, en }) => change({ ar, en })}
          />
        </div>
        <Field label={t("console.legal.why")} error={problem("note")}>
          <Input
            maxLength={LEGAL_NOTE_MAX}
            value={draft.note}
            readOnly={busy}
            onChange={(typed) => change({ note: typed.target.value })}
          />
        </Field>
      </FormDrawer>
      {dialog}
    </>
  );
}

const versionName = ({ version }: Version, language: Language): string =>
  translatorFor(language)("hq.legal.version", { version: isolate(version) });

/** One document with the version in force, or the sign that it has no text yet. It opens to its earlier versions. */
function DocumentRow({
  language,
  entry,
  publish,
}: Speaks & Readonly<{ entry: Entry; publish: () => void }>) {
  const t = translatorFor(language);
  const id = useId();
  const [opened, setOpened] = useState(false);
  const name = t(DOCUMENT_NAMES[entry.document]);
  const inForce = inForceOf(entry);
  const shown = inForce?.hasText === true ? inForce : undefined;
  const earlier = entry.versions.filter((version) => !version.inForce && version.hasText);
  return (
    <>
      <ListRow
        language={language}
        title={name}
        opens={earlier.length === 0 ? undefined : { id, opened, toggle: () => setOpened(!opened) }}
        state={
          shown === undefined ? <Badge tone="danger">{t("hq.legal.unpublished")}</Badge> : undefined
        }
        facts={
          shown === undefined
            ? []
            : [versionName(shown, language), dayOf(shown.publishedAt, language), shown.note]
        }
        action={
          <Button onClick={publish} aria-label={t("console.legal.newVersion", { name })}>
            {t("hq.legal.new")}
          </Button>
        }
        menu={[
          shown !== undefined && {
            label: t("hq.legal.read"),
            icon: "eye",
            href: `/${language}/legal/${entry.document}`,
          },
        ]}
      />
      {opened ? (
        <li id={id} className={styles.opened}>
          <List flat label={t("console.legal.history")}>
            {earlier.map((version) => (
              <ListRow
                key={version.version}
                language={language}
                title={versionName(version, language)}
                facts={[dayOf(version.publishedAt, language), version.note]}
              />
            ))}
          </List>
        </li>
      ) : null}
    </>
  );
}

const GROUPS = [
  { title: "console.legal.players", ids: PLAYER_DOCUMENTS },
  { title: "console.legal.organizers", ids: ORGANIZER_DOCUMENTS },
] as const;

/** The six legal documents: what each group accepts, which version is in force and since when (T-707, FR-1781). */
export function LegalTexts({ language }: Speaks) {
  const t = translatorFor(language);
  const { say } = useToast();
  const read = useConsoleRead(LEGAL_API, readLegal);
  const { editing, edit, close } = useDrawerAddress();
  return (
    <Answer language={language} read={read}>
      {(documents) => {
        const opened = documents.find(({ document }) => document === editing);
        return (
          <>
            {GROUPS.map(({ title, ids }) => (
              <Stack key={title}>
                <SubHeading as="h2">{t(title)}</SubHeading>
                <List label={t(title)}>
                  {ids.flatMap((id) =>
                    documents
                      .filter(({ document }) => document === id)
                      .map((entry) => (
                        <DocumentRow
                          key={id}
                          language={language}
                          entry={entry}
                          publish={() => edit(id)}
                        />
                      )),
                  )}
                </List>
              </Stack>
            ))}
            {opened === undefined ? null : (
              <PublishDrawer
                language={language}
                entry={opened}
                close={close}
                done={(version) => {
                  close();
                  say(t("hq.legal.publish.done", { version: isolate(version) }));
                  void read.reload();
                }}
              />
            )}
          </>
        );
      }}
    </Answer>
  );
}
