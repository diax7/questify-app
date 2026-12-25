"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { Place } from "#src/components/joining/use-joining.ts";
import { Awaited, type Needed } from "#src/components/organizer/Awaited.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  entriesOf,
  nameIn,
  ruleWords,
  type AudienceEntry,
  type AudienceRule,
  type AudienceView,
} from "#src/lib/audience.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** Who sees it now, in words. */
function useWho(language: Language, fields: AudienceView["fields"]) {
  const t = useTranslator(language);
  return ({ audience }: AudienceEntry): string => {
    const words = ruleWords(audience, fields, language);
    if (words === null) {
      return t("audience.everyone");
    }
    return words.field === null
      ? t("audience.byTag", { values: words.values })
      : t("audience.byAnswer", { field: words.field, values: words.values });
  };
}

/** What is kept for a group, and the press that gives it back to everyone. */
function Kept({
  language,
  api,
  view,
  entries,
  hrefOf,
}: Readonly<{
  language: Language;
  api: string;
  view: AudienceView;
  entries: readonly AudienceEntry[];
  hrefOf: ((id: string) => string) | undefined;
}>) {
  const t = useTranslator(language);
  const who = useWho(language, view.fields);
  const { change } = useChange(language, api);
  const put = ({ kind, id }: AudienceEntry, rule: AudienceRule | null, undo?: () => void) =>
    change({ method: "PUT", path: `/audience/${kind}/${id}`, payload: { rule } }, undefined, undo);
  const free = (entry: AudienceEntry) =>
    void put(entry, null, () => void put(entry, entry.audience));
  return entries.map((entry) => (
    <ListRow
      key={entry.id}
      language={language}
      icon={entry.kind === "rewards" ? "gift" : "compass"}
      title={nameIn(entry.name, language)}
      href={hrefOf?.(entry.id)}
      state={entry.removed ? <Badge>{t("audience.removed")}</Badge> : undefined}
      facts={[
        who(entry),
        entry.members === null
          ? null
          : t("audience.members", { count: formatNumber(entry.members, language) }),
      ]}
      menu={[
        hrefOf !== undefined && {
          label: t("office.forEveryone"),
          icon: "eye",
          select: () => free(entry),
        },
      ]}
    />
  ));
}

/**
 * Which stages and rewards only a group sees (FR-1708). Everything that everyone sees stays out of the list: with nothing
 * kept for anybody, it says just that.
 */
export function Limits({
  place: { language },
  api,
  read,
  view,
  hrefOf,
  add,
}: Readonly<{
  place: Place;
  api: string;
  read: Needed;
  view: AudienceView | undefined;
  /** The address of a form, and the press for a new one; left out once nothing can change. */
  hrefOf: ((id: string) => string) | undefined;
  add: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const entries =
    view === undefined ? [] : entriesOf(view).filter((entry) => entry.audience !== null);
  return (
    <PagePart
      title={t("audience.title")}
      aside={
        <>
          {infoTip(t, "audience.intro")}
          {add === undefined ? null : (
            <Button size="sm" onClick={add}>
              <Icon name="eye" />
              {t("office.keepForGroup")}
            </Button>
          )}
        </>
      }
    >
      <Awaited language={language} read={read}>
        {view === undefined ? null : (
          <List label={t("audience.title")}>
            {entries.length === 0 ? (
              <ListRow language={language} icon="eye" title={t("office.everyoneSees")} />
            ) : (
              <Kept language={language} api={api} view={view} entries={entries} hrefOf={hrefOf} />
            )}
          </List>
        )}
      </Awaited>
    </PagePart>
  );
}
