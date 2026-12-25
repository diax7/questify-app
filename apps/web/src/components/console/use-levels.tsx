"use client";

import {
  formatNumber,
  joinList,
  type Language,
  type LevelTitlesAdmin,
  type XpTableAdmin,
  type XpTableDoc,
  type XpTablePreview,
} from "@questify/shared";
import { useState, type ReactNode } from "react";
import { useAgreed, type Question } from "#src/components/console/use-agreed.ts";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation, type Confirmation } from "#src/components/useConfirmation.tsx";
import {
  LEVEL_TITLES_API,
  checkLevelTitles,
  isLevelTitlesDirty,
  levelTitlesDraftOf,
  revertPath,
  type LevelTitleDraft,
} from "#src/lib/console-catalog.ts";
import {
  XP_PREVIEW_API,
  XP_TABLE_API,
  begunRows,
  checkXpTable,
  isBusy,
  isEmptyTitle,
  isXpTableDirty,
  readPreview,
  sentTitles,
  withLevelAdded,
  wrongTitles,
  xpDraftOf,
  xpLoweringOf,
  type XpRowDraft,
} from "#src/lib/console-catalog-xp.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** What the drawer of a level, or of a title by its place in the draft, is called in the address. */
export const levelKey = (level: number): string => `level-${level}`;
export const titleKey = (at: number): string => `title-${at}`;

/** The number of the level, or the place of the title, whose drawer is open. */
export function openAt(editing: string | null, kind: "level" | "title"): number | undefined {
  const [named, number] = (editing ?? "").split("-");
  return named === kind ? Number(number) : undefined;
}

const NO_TITLE: LevelTitleDraft = { levelFrom: "", name: { ar: "", en: "" } };

type Saved = Readonly<{
  table: XpTableAdmin;
  set: LevelTitlesAdmin;
  reload: () => Promise<void>;
}>;

/** What a table does to players, asked before it is saved: about how many go up and are paid, and how many go down. */
function questionOf(
  language: Language,
  { up, down, levels }: XpTablePreview,
  run: () => Promise<void>,
): Confirmation {
  const t = translatorFor(language);
  const lines = [
    up > 0 && t("console.catalog.xp.up", { up: formatNumber(up, language) }),
    down > 0 && t("console.catalog.xp.down", { down: formatNumber(down, language) }),
  ].filter((line) => line !== false);
  const [first = t("hq.catalog.same"), second] = lines;
  return {
    title: t("console.catalog.xp.confirm"),
    body: first,
    facts: second === undefined ? undefined : <p>{second}</p>,
    ...(levels > 0
      ? { confirmLabel: t("console.catalog.xp.pay"), tone: "danger" as const }
      : { confirmLabel: t("console.catalog.save") }),
    run,
  };
}

/** Going back to a table that pays: which levels it lowers. */
const loweringOf =
  (language: Language): Question =>
  (body) => {
    const t = translatorFor(language);
    const lowering = xpLoweringOf(body);
    return lowering === undefined
      ? undefined
      : {
          title: t("hq.catalog.back"),
          body: t("console.catalog.xp.lowering", {
            levels: joinList(
              lowering.levels.map((level) => formatNumber(level, language)),
              language,
            ),
          }),
          confirmLabel: t("console.catalog.amounts.revertApply"),
          tone: "danger",
        };
  };

/**
 * The drafts of the two documents, what is wrong in them, and every way to change them. What was added and left empty is not
 * part of them, and only wrong while its drawer is open.
 */
function useDrafts({ table, set }: Saved, editing: string | null) {
  const xp = useDraft(table, xpDraftOf);
  const names = useDraft(set, levelTitlesDraftOf);
  const rows = begunRows(xp.draft);
  const titles = sentTitles(names.draft);
  const checkedRows = checkXpTable(rows);
  const checkedTitles = checkLevelTitles(titles);
  const isWrong = (index: number): boolean =>
    !checkedRows.ok &&
    (checkedRows.fields.has(`levels.${index}.xpFrom`) ||
      checkedRows.fields.has(`levels.${index}.itemId`));
  const wrongRows = xp.draft
    .filter(({ level }, index) =>
      index < rows.length ? isWrong(index) : level === openAt(editing, "level"),
    )
    .map(({ level }) => levelKey(level));
  const wrongNames = wrongTitles(names.draft, openAt(editing, "title"));
  return {
    /** What is typed, with what was added and is still empty. */
    typed: { rows: xp.draft, titles: names.draft },
    rows,
    titles,
    checkedRows,
    checkedTitles,
    wrongNames,
    /** The drawers in which something is wrong, the first one first. */
    faults: [...wrongRows, ...[...wrongNames].map((name) => titleKey(Number.parseInt(name, 10)))],
    tableUnsaved: isXpTableDirty(table, rows),
    titlesUnsaved: isLevelTitlesDirty(set, titles),
    addLevel: (): number => {
      xp.put(withLevelAdded(rows));
      return rows.length + 1;
    },
    changeLevel: (level: number, part: Partial<XpRowDraft>) =>
      xp.put(xp.draft.map((row) => (row.level === level ? { ...row, ...part } : row))),
    removeTop: () => xp.put(rows.slice(0, -1)),
    addTitle: (): number => {
      const waiting = names.draft.findIndex(isEmptyTitle);
      if (waiting === -1) {
        names.put([...names.draft, NO_TITLE]);
      }
      return waiting === -1 ? names.draft.length : waiting;
    },
    changeTitle: (at: number, part: Partial<LevelTitleDraft>) =>
      names.put(names.draft.map((title, place) => (place === at ? { ...title, ...part } : title))),
    /** Its place stays, empty, so the drawer that is still open never shows the title after it. */
    removeTitle: (at: number) =>
      names.put(names.draft.map((title, place) => (place === at ? NO_TITLE : title))),
    drop: () => {
      xp.drop();
      names.drop();
    },
  };
}

type Drafts = ReturnType<typeof useDrafts>;

/** The calls: the table first, since it asks what it does to players, then the titles; and the way back for each. */
function useCalls(language: Language, drafts: Drafts, { reload }: Saved, done: () => void) {
  const t = translatorFor(language);
  const { ask, dialog: question } = useConfirmation(language);
  const agreed = useAgreed(language);
  const { saved, say, failed } = useToast();
  const { busy, send } = useChange(language, "", (body) =>
    isBusy(undefined, body) ? t("console.catalog.xp.busy") : agreed.own(body),
  );
  const back = (api: string) =>
    void agreed.start(loweringOf(language), async (yes) => {
      const payload = yes ? { confirmed: true } : {};
      if ((await send({ method: "POST", path: revertPath(api), payload })) !== null) {
        say(t("console.catalog.reverted"));
        await reload();
      }
    });
  const saveTitles = async (): Promise<boolean> => {
    const { checkedTitles, titlesUnsaved } = drafts;
    if (!titlesUnsaved || !checkedTitles.ok) {
      return true;
    }
    const payload = checkedTitles.doc;
    return (await send({ method: "PUT", path: LEVEL_TITLES_API, payload })) !== null;
  };
  /** A refused document keeps what was typed; one that was taken before it is saved all the same. */
  const finish = async (undo?: () => void) => {
    if (await saveTitles()) {
      saved(undo);
      done();
    }
    await reload();
  };
  const saveTable = async (doc: XpTableDoc) => {
    const answer = await send({ method: "POST", path: XP_PREVIEW_API, payload: doc });
    const preview = answer === null ? null : readPreview(answer.body);
    if (preview === undefined) {
      failed();
    }
    if (preview === null || preview === undefined) {
      return;
    }
    const put = async () => {
      const payload = { ...doc, confirmed: true };
      if ((await send({ method: "PUT", path: XP_TABLE_API, payload })) !== null) {
        await finish();
      }
    };
    ask(questionOf(language, preview, put));
  };
  const dialog: ReactNode = (
    <>
      {question}
      {agreed.dialog}
    </>
  );
  return {
    busy,
    dialog,
    saveTable,
    finish,
    backTable: () => back(XP_TABLE_API),
    backTitles: () => back(LEVEL_TITLES_API),
  };
}

/**
 * The levels as the page edits them: the XP table and the titles, each a document that is saved whole. What is typed in a
 * drawer waits in the page until Save, which sends the documents that have changed and nothing else.
 */
export function useLevels(language: Language, stored: Saved) {
  const { editing, edit, turnTo, close } = useDrawerAddress();
  const drafts = useDrafts(stored, editing);
  const [tried, setTried] = useState(false);
  const calls = useCalls(language, drafts, stored, () => {
    setTried(false);
    if (editing !== null) {
      close();
    }
  });
  const { faults, checkedRows, tableUnsaved, titlesUnsaved } = drafts;
  const unsaved = tableUnsaved || titlesUnsaved;
  const show = (fault: string, form: HTMLFormElement | undefined) => {
    setTried(true);
    if (form === undefined) {
      edit(fault);
    } else if (editing === fault) {
      focusFirst(form);
    } else {
      turnTo(fault);
    }
  };
  /** From the page's save bar, or from the `form` of an open drawer. */
  const save = (form?: HTMLFormElement) => {
    const [fault] = faults;
    if (fault !== undefined) {
      show(fault, form);
    } else if (tableUnsaved && checkedRows.ok) {
      void calls.saveTable(checkedRows.doc);
    } else if (titlesUnsaved) {
      void calls.finish(calls.backTitles);
    } else {
      close();
    }
  };
  return {
    ...drafts,
    ...calls,
    unsaved,
    /** The drawers to mark, once somebody has tried to save. */
    wrong: new Set(tried ? faults : []) as ReadonlySet<string>,
    save,
    discard: () => {
      drafts.drop();
      setTried(false);
    },
  };
}

export type Levels = ReturnType<typeof useLevels>;
