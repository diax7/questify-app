"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { ExcludeDrawer, KIND_WORD } from "#src/components/players/ExcludeDrawer.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { readExclusions, type Exclusion } from "#src/lib/exclusions.ts";
import { isolate } from "#src/lib/language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { PageState } from "#src/ui/PageState.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** The page's name with how long the list is; its one action is the owner's. */
function Head({
  language,
  entries,
  add,
}: Readonly<{
  language: Language;
  /** null until the list was read. */
  entries: readonly Exclusion[] | null;
  add: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  return (
    <PageHeader
      title={t("studio.menu.notRanked")}
      info={infoTip(t, "exclusions.intro")}
      state={
        <>
          <PageState />
          {add === undefined ? <Badge>{t("studio.state.ownerOnly")}</Badge> : null}
        </>
      }
      meta={
        entries === null ? (
          <>&nbsp;</>
        ) : (
          t("exclusions.count", { count: formatNumber(entries.length, language) })
        )
      }
      primary={
        add === undefined ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("exclusions.add")}
          </Button>
        )
      }
    />
  );
}

/** Nobody is left out. */
function Nobody({
  language,
  add,
}: Readonly<{ language: Language; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="podium"
      title={t("studio.empty.notRanked")}
      action={<FirstAction onClick={add}>{t("exclusions.add")}</FirstAction>}
    />
  );
}

/** The numbers and domains on the list. Its owner can take one off again, from the menu. */
function Entries({
  language,
  api,
  entries,
  add,
}: Readonly<{
  language: Language;
  api: string;
  entries: readonly Exclusion[];
  add: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const { change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const remove = ({ id, value }: Exclusion) =>
    ask({
      title: t("exclusions.removeTitle", { value: isolate(value) }),
      body: t("exclusions.removeBody"),
      confirmLabel: t("exclusions.remove"),
      tone: "danger",
      run: () => change({ method: "DELETE", path: `/exclusions/${id}` }, t("exclusions.removed")),
    });
  return entries.length === 0 ? (
    <Nobody language={language} add={add} />
  ) : (
    <>
      <List>
        {entries.map((entry) => (
          <ListRow
            key={entry.id}
            language={language}
            icon={entry.kind === "phone" ? "phone" : "globe"}
            title={entry.value}
            facts={[t(KIND_WORD[entry.kind])]}
            menu={[
              add !== undefined && {
                label: t("exclusions.remove"),
                icon: "trash",
                danger: true,
                select: () => remove(entry),
              },
            ]}
          />
        ))}
      </List>
      {dialog}
    </>
  );
}

/**
 * Who the event's ranking leaves out (FR-319): mobile numbers and email domains. Those people still play. Only the owner
 * changes the list; everybody in the team sees it, numbers by their last digits.
 */
export function ExclusionsPage(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const { adding, add, close } = useDrawerAddress();
  const mayAdd = useEventInfo()?.owner === true ? add : undefined;
  const list = useEventRead(`${api}/exclusions`, readExclusions, api);
  const entries = list.state.kind === "ready" ? list.state.value : null;
  const open = adding && mayAdd !== undefined;
  const answered = useAnswered(open, close);
  return (
    <Stack>
      <Head language={language} entries={entries} add={mayAdd} />
      <Awaited language={language} read={list}>
        <Entries language={language} api={api} entries={entries ?? []} add={mayAdd} />
      </Awaited>
      {open ? (
        <ExcludeDrawer
          language={language}
          api={api}
          close={close}
          done={(says) => answered({ says })}
        />
      ) : null}
    </Stack>
  );
}
