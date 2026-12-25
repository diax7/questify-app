"use client";

import type { Language, TemplateAdmin } from "@questify/shared";
import { useId, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { becomes } from "#src/components/console/Becomes.tsx";
import styles from "#src/components/console/catalog.module.css";
import { InBoth, bothWrong, type Both } from "#src/components/console/InBoth.tsx";
import { InBothViews, Name } from "#src/components/console/PlayerView.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useRowBack, type Rows } from "#src/components/console/use-row-back.ts";
import { useCalls, useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { Fold } from "#src/components/event/Fold.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useReadNow } from "#src/components/organizer/use-read-now.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { templateBecoming } from "#src/lib/console-becoming.ts";
import {
  TEMPLATES_API,
  bodyText,
  checkTemplate,
  freshKey,
  isOwnSetup,
  isTemplateDirty,
  newKeyAmong,
  newTemplateDraft,
  parseBody,
  readSavedTemplate,
  readTemplates,
  rowPath,
  storedBodyIssues,
  templateCounts,
  templateDraftOf,
  templateHolds,
  type Keyed,
  type TemplateDraft,
} from "#src/lib/console-catalog.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { translatorFor } from "#src/lib/language.ts";
import { coverOf } from "#src/lib/new-event.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Badge, Notice, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Field, Select, Switch, Textarea } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Templates = readonly TemplateAdmin[];

const ROWS: Rows<TemplateAdmin> = {
  path: TEMPLATES_API,
  read: readTemplates,
  holds: (key) => (rows) => rows.filter((row) => row.key === key).map(templateHolds),
};

/** Nothing is wrong, or nobody has tried to save yet. */
const NO_FAULTS = {
  fields: new Set<string>() as ReadonlySet<string>,
  messages: [] as readonly string[],
} as const;

/** What a template brings, each number under the one of the row before. */
function Brings({
  language,
  quests,
  rewards,
}: Speaks & Readonly<{ quests: number; rewards: number }>) {
  const t = translatorFor(language);
  return (
    <span className={styles.brings}>
      <span>{t("hq.questify.quests", { count: quests })}</span>
      <span>{t("hq.catalog.template.rewards", { count: rewards })}</span>
    </span>
  );
}

/** A template's picture at the start of its row. */
export const TemplateCover = ({ of }: Readonly<{ of: string }>) => (
  <span data-cover="" className={styles.cover}>
    <ArtImage src={WEB_ART[coverOf(of)]} width={72} height={44} />
  </span>
);

/** A template as organizers meet it when they make an event (`components/new-event/StartStep.tsx`). */
function OfferCard({
  language,
  cover,
  name,
  body,
}: Speaks & Readonly<{ cover: string; name: Both; body: unknown }>) {
  const counts = templateCounts(body);
  return (
    <div className={styles.offer}>
      <ArtImage src={WEB_ART[coverOf(cover)]} width={1200} height={675} />
      <div>
        <Name>{textIn(name, language)}</Name>
        <span>
          {counts === undefined ? null : translatorFor(language)("studio.new.counts", counts)}
        </span>
      </div>
    </div>
  );
}

const offered = ({ name, description, body }: TemplateAdmin, on: boolean) => ({
  name,
  description,
  body,
  enabled: on,
});

/** Whether organizers are offered it: saved at once, with the way back in the message. */
function Offered({
  language,
  row: { key, name, enabled },
  reload,
}: Speaks & Readonly<{ row: TemplateAdmin; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { busy, run } = useCalls(language);
  const readNow = useReadNow(language, TEMPLATES_API, readTemplates);
  const { saved } = useToast();
  /** Where it was put, until the list says so too. */
  const [put, setPut] = useState<boolean | null>(null);
  /** A template is sent whole: the rest of it goes along as it is by now. */
  const offer = async (on: boolean): Promise<void> => {
    setPut(on);
    await run(
      async () => {
        const now = (await readNow())?.find((row) => row.key === key);
        return now === undefined
          ? null
          : [{ method: "PUT", path: rowPath(TEMPLATES_API, key), payload: offered(now, on) }];
      },
      async ({ all }) => {
        if (all) {
          saved(() => void offer(!on));
          await reload();
        }
      },
    );
    setPut(null);
  };
  return (
    <Switch
      label={
        <ScreenReaderOnly>
          {t("liveOps.rowAction", {
            action: t("console.catalog.templates.enabled"),
            name: textIn(name, language),
          })}
        </ScreenReaderOnly>
      }
      checked={put ?? enabled}
      disabled={busy}
      onChange={({ target }) => void offer(target.checked)}
    />
  );
}

function TemplateRow({
  language,
  row,
  reload,
  back,
}: Speaks & Readonly<{ row: TemplateAdmin; reload: () => Promise<void>; back: () => void }>) {
  const t = translatorFor(language);
  const { editing, editHref } = useDrawerAddress();
  const broken = storedBodyIssues(row).length > 0;
  const counts = templateCounts(row.body);
  return (
    <ListRow
      tight
      language={language}
      picture={<TemplateCover of={row.key} />}
      title={textIn(row.name, language)}
      href={editHref(row.key)}
      current={editing === row.key}
      state={broken ? <Badge tone="warning">{t("hq.catalog.template.broken")}</Badge> : undefined}
      facts={[counts && <Brings key="brings" language={language} {...counts} />]}
      action={broken ? undefined : <Offered language={language} row={row} reload={reload} />}
      menu={[row.revertible && { label: t("hq.goBack"), icon: "undo", select: back }]}
    />
  );
}

type Opened = Speaks &
  Readonly<{
    /** Null for a new one. */
    row: TemplateAdmin | null;
    source: Source<Templates>;
    close: () => void;
    done: (last: PostResult | null) => void;
  }>;

/** Whether closing would lose something: words typed for a new one, or a change to one that is there. */
const holdsEdits = (row: TemplateAdmin | null, rows: Templates, draft: TemplateDraft): boolean =>
  row === null
    ? [draft.name, draft.description].some(({ ar, en }) => `${ar}${en}` !== "") ||
      isOwnSetup(rows, draft.body)
    : isTemplateDirty(row, draft);

/** What is typed about a template, what is wrong with it, and its save. */
function useTemplateForm({ language, row, source, done }: Opened) {
  const rows = source.known;
  const { draft, put } = useDraft(row, (stored: TemplateAdmin | null) =>
    stored === null ? newTemplateDraft(rows[0]) : templateDraftOf(stored),
  );
  const [tried, setTried] = useState(row !== null && storedBodyIssues(row).length > 0);
  const [sent, setSent] = useState<Keyed | null>(null);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  const checked = checkTemplate(draft);
  /** The key of a new one is made from its name and never one that is taken: a save would replace what stands there. */
  const newKeyIn = (all: Templates): string => {
    const there = all.map((one) => ({ key: one.key, holds: templateHolds(one) }));
    const { name } = draft;
    return newKeyAmong(there, sent, (keys) =>
      freshKey(name.en, keys, { spare: "template", join: "_" }),
    );
  };
  const key = row?.key ?? newKeyIn(rows);
  const faults = tried && !checked.ok ? checked : NO_FAULTS;
  return {
    draft,
    key,
    wrong: faults.fields,
    /** What is wrong with the setup, line by line, as the check says it. */
    lines: faults.messages.filter((line) => line.startsWith("body")),
    busy,
    unsaved: !taken && holdsEdits(row, rows, draft),
    change: (part: Partial<TemplateDraft>) => put({ ...draft, ...part }),
    send: (form: HTMLFormElement) => {
      setTried(true);
      if (!checked.ok) {
        focusFirst(form);
        return;
      }
      const { doc } = checked;
      void save(async () => {
        if ((await unchanged(source, row === null ? newKeyIn : ROWS.holds(key))) === null) {
          return null;
        }
        setSent({ key, holds: templateHolds(doc) });
        return [{ method: "PUT", path: rowPath(TEMPLATES_API, key), payload: doc }];
      });
    },
  };
}

type Form = ReturnType<typeof useTemplateForm>;

/** What an event gets from it, as the file it is. Few people need it, so it is folded away. */
function Setup({
  language,
  form: { draft, lines, busy, change },
}: Speaks & Readonly<{ form: Form }>) {
  const t = translatorFor(language);
  const id = useId();
  const [open] = useState(lines.length > 0);
  return (
    <Fold title={t("console.catalog.templates.setup")} open={open}>
      <Textarea
        className={styles.setup}
        aria-label={t("console.catalog.templates.setup")}
        dir="ltr"
        lang="en"
        rows={14}
        spellCheck={false}
        value={draft.body}
        readOnly={busy}
        {...(lines.length === 0 ? {} : { "aria-invalid": true, "aria-describedby": id })}
        onChange={(typed) => change({ body: typed.target.value })}
      />
      {lines.length === 0 ? null : (
        <Notice tone="warning" as="div" id={id}>
          {t("console.catalog.templates.issues")}
          <ul className={styles.issues} dir="ltr" lang="en">
            {lines.slice(0, 8).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Notice>
      )}
    </Fold>
  );
}

/** Which template a new one takes its setup from. What somebody has written in the setup is not replaced unasked. */
function StartsFrom({
  language,
  rows,
  form: { draft, busy, change },
}: Speaks & Readonly<{ rows: Templates; form: Form }>) {
  const t = translatorFor(language);
  const [from, setFrom] = useState(rows[0]?.key ?? "");
  const { ask, dialog } = useConfirmation(language);
  const start = (next: string) => {
    setFrom(next);
    change({ body: bodyText(rows.find(({ key }) => key === next)?.body ?? {}) });
  };
  const choose = (next: string) =>
    isOwnSetup(rows, draft.body)
      ? ask({
          title: t("setup.unsaved.title"),
          body: t("common.unsavedBody"),
          confirmLabel: t("setup.unsaved.confirm"),
          tone: "danger",
          run: () => start(next),
        })
      : start(next);
  return (
    <>
      <Field label={t("hq.catalog.template.start")}>
        <Select value={from} disabled={busy} onChange={({ target }) => choose(target.value)}>
          {rows.map(({ key, name }) => (
            <option key={key} value={key}>
              {textIn(name, language)}
            </option>
          ))}
        </Select>
      </Field>
      {dialog}
    </>
  );
}

function TemplateDrawer(props: Opened) {
  const { language, row, source, close } = props;
  const t = translatorFor(language);
  const form = useTemplateForm(props);
  const { draft, key, wrong, busy, unsaved, change, send } = form;
  return (
    <FormDrawer
      language={language}
      title={row === null ? t("console.catalog.templates.new") : textIn(row.name, language)}
      action={t("studio.save.save")}
      outcome={becomes(language, templateBecoming(row, draft, language))}
      busy={busy}
      unsaved={unsaved}
      close={close}
      send={send}
    >
      <Switch
        label={t("console.catalog.templates.enabled")}
        checked={draft.enabled}
        disabled={busy}
        onChange={({ target }) => change({ enabled: target.checked })}
      />
      <InBothViews
        language={language}
        label={t("hq.catalog.template.seen")}
        oneByOne
        view={(code) => (
          <OfferCard language={code} cover={key} name={draft.name} body={parseBody(draft.body)} />
        )}
      />
      {row === null ? <StartsFrom language={language} rows={source.known} form={form} /> : null}
      <InBoth
        language={language}
        labels={{ ar: t("events.field.nameAr"), en: t("events.field.nameEn") }}
        value={draft.name}
        errors={bothWrong(language, wrong, "name", 120)}
        limit={120}
        busy={busy}
        change={(name) => change({ name })}
      />
      <InBoth
        language={language}
        labels={{ ar: t("quests.field.descriptionAr"), en: t("quests.field.descriptionEn") }}
        value={draft.description}
        errors={bothWrong(language, wrong, "description", 300)}
        limit={300}
        lines={4}
        busy={busy}
        change={(description) => change({ description })}
      />
      <Setup language={language} form={form} />
    </FormDrawer>
  );
}

/**
 * The event templates (T-709b, FR-1403): what organizers can start an event from, each as its card shows it to them. The
 * setup is checked by the template's own rules before it is saved; a change reaches events made afterwards.
 */
export function CatalogTemplates({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(TEMPLATES_API, readTemplates);
  const { editing, adding, close } = useDrawerAddress();
  const { saved } = useToast();
  const { back, dialog } = useRowBack(language, ROWS, read.refresh);
  return (
    <>
      <Answer language={language} read={read}>
        {(rows) => {
          const open = rows.find(({ key }) => key === editing) ?? null;
          return (
            <>
              <div className={styles.offers}>
                <List ordered label={t("console.catalog.tab.templates")}>
                  {rows.map((row) => (
                    <TemplateRow
                      key={row.key}
                      language={language}
                      row={row}
                      reload={read.reload}
                      back={() => back(row.key, rows)}
                    />
                  ))}
                </List>
              </div>
              {open === null && !adding ? null : (
                <TemplateDrawer
                  key={adding ? "new" : open?.key}
                  language={language}
                  row={adding ? null : open}
                  source={{ ...ROWS, known: rows, renew: read.refresh }}
                  close={close}
                  done={(last) => {
                    const now = open === null ? undefined : readSavedTemplate(last?.body);
                    saved(now && open ? () => back(open.key, now) : undefined);
                    close();
                    void read.reload();
                  }}
                />
              )}
            </>
          );
        }}
      </Answer>
      {dialog}
    </>
  );
}
