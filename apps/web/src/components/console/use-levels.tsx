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
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAgreed, type Question } from "#src/components/console/use-agreed.ts";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useCalls, type Sent } from "#src/components/console/use-saving.ts";
import { useUnchanged } from "#src/components/console/use-unchanged.ts";
import { useConfirmation, type Confirmation } from "#src/components/useConfirmation.tsx";
import {
  LEVEL_TITLES_API,
  checkLevelTitles,
  isLevelTitlesDirty,
  levelTitlesDraftOf,
  readLevelTitles,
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
  readXpTable,
  rowsOver,
  sentTitles,
  tableHolds,
  titlesOver,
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

type Stored = Readonly<{
  table: XpTableAdmin;
  set: LevelTitlesAdmin;
  /** Reads everything again after a change of its own, and `refresh` after one that somebody else has made. */
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
}>;

/** What a table does to players, asked before it is saved: about how many go up and are paid, and how many go down. */
function questionOf(
  language: Language,
  { up, down, levels }: XpTablePreview,
  run: Confirmation["run"],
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
function useDrafts({ table, set }: Stored, editing: string | null) {
  const xp = useDraft(table, xpDraftOf, rowsOver);
  const names = useDraft(set, levelTitlesDraftOf, titlesOver);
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
    /** Whether the title at this place is the one that is saved for the first level: it stays there. */
    isFirst: (at: number): boolean => set.titles[at]?.levelFrom === 1,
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
    dropRows: xp.drop,
    drop: () => {
      xp.drop();
      names.drop();
    },
  };
}

type Drafts = ReturnType<typeof useDrafts>;

const titlesHold = ({ titles }: LevelTitlesAdmin) => titles;

/** The calls: the table first, since it asks what it does to players, then the titles; and the way back for each. */
function useSends(
  language: Language,
  drafts: Drafts,
  { table, set, reload, refresh }: Stored,
  leave: () => void,
) {
  const t = translatorFor(language);
  const { ask, dialog: question } = useConfirmation(language);
  const agreed = useAgreed(language);
  const { saved, say, failed } = useToast();
  const unchanged = useUnchanged(language);
  const { busy, run } = useCalls(language, (body) =>
    isBusy(undefined, body) ? t("console.catalog.xp.busy") : agreed.own(body),
  );
  /** The titles may stand in other places by now, so an open drawer closes: what is typed in it waits in the page. */
  const renew = async () => {
    leave();
    await refresh();
  };
  const tableIs = (known: XpTableAdmin) =>
    unchanged({ path: XP_TABLE_API, read: readXpTable, known, renew }, tableHolds);
  const titlesAre = (known: LevelTitlesAdmin) =>
    unchanged({ path: LEVEL_TITLES_API, read: readLevelTitles, known, renew }, titlesHold);
  const back = (api: string, stillThere: () => Promise<unknown>) =>
    void agreed.start(loweringOf(language), (yes) => {
      const payload = yes ? { confirmed: true } : {};
      return run(
        async () =>
          (await stillThere()) === null
            ? null
            : [{ method: "POST", path: revertPath(api), payload }],
        async ({ all }) => {
          if (all) {
            say(t("console.catalog.reverted"));
            await reload();
          }
        },
      );
    });
  const backTitles = (known: LevelTitlesAdmin) => back(LEVEL_TITLES_API, () => titlesAre(known));
  const { checkedTitles, titlesUnsaved } = drafts;
  const titles =
    titlesUnsaved && checkedTitles.ok
      ? ({ method: "PUT", path: LEVEL_TITLES_API, payload: checkedTitles.doc } as const)
      : null;
  /** A refused document keeps what was typed; one that was taken before it is saved all the same. */
  const settle = async ({ all, taken }: Sent, undo?: () => void) => {
    if (all) {
      saved(undo);
      leave();
    }
    if (taken > 0) {
      await reload();
      (all ? drafts.drop : drafts.dropRows)();
    }
  };
  const saveTitles = () =>
    run(
      async () => (titles === null || (await titlesAre(set)) === null ? null : [titles]),
      (sent) => {
        const now = readLevelTitles(sent.last?.body);
        return settle(sent, now && (() => backTitles(now)));
      },
    );
  const saveTable = (doc: XpTableDoc) => {
    const put = () =>
      run(async () => {
        const same =
          (await tableIs(table)) !== null && (titles === null || (await titlesAre(set)) !== null);
        const payload = { ...doc, confirmed: true };
        return same
          ? [{ method: "PUT", path: XP_TABLE_API, payload }, ...(titles === null ? [] : [titles])]
          : null;
      }, settle);
    return run([{ method: "POST", path: XP_PREVIEW_API, payload: doc }], ({ last }) => {
      const preview = last === null ? null : readPreview(last.body);
      if (preview === undefined) {
        failed();
      } else if (preview !== null) {
        ask(questionOf(language, preview, put));
      }
    });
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
    saveTitles,
    backTable: () => back(XP_TABLE_API, () => tableIs(table)),
    backTitles: () => backTitles(set),
  };
}

/**
 * The levels as the page edits them: the XP table and the titles, each a document that is saved whole. What is typed in a
 * drawer waits in the page until Save, which sends the documents that have changed and nothing else.
 */
export function useLevels(language: Language, stored: Stored) {
  const { editing, edit, turnTo, close } = useDrawerAddress();
  const drafts = useDrafts(stored, editing);
  const [tried, setTried] = useState(false);
  /** What is open now, not when the call was made: the way back in a message is pressed later, maybe on another tab. */
  const leave = useRef<() => void>(undefined);
  useEffect(() => {
    leave.current = () => {
      setTried(false);
      if (editing !== null) {
        close();
      }
    };
  });
  const calls = useSends(language, drafts, stored, () => leave.current?.());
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
      void calls.saveTitles();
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
