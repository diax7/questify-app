"use client";

import type { Language } from "@questify/shared";
import { InviteRow, OperatorRow, type Now } from "#src/components/onsite/TeamRows.tsx";
import type { TeamActs } from "#src/components/onsite/use-team-acts.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { findsText } from "#src/lib/find-text.ts";
import { TEAM_GROUPS, groupOf, wordsOf, type TeamRow } from "#src/lib/operators.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, SEARCH_FROM, useListFilter } from "#src/ui/ListToolbar.tsx";

const GROUP_WORD = {
  joined: "studio.joined",
  open: "operators.status.open",
  old: "liveOps.pastCodes",
} as const;

/** Everybody at the stations and every code in one list, with its search and its filters. */
export function TeamList({
  language,
  rows,
  now,
  acts,
}: Readonly<{ language: Language; rows: readonly TeamRow[]; now: Now; acts: TeamActs }>) {
  const t = useTranslator(language);
  const filter = useListFilter({ personal: true });
  const { editHref } = useDrawerAddress();
  const found = rows.filter((row) => findsText(filter.query, wordsOf(row)));
  const shown = found.filter((row) => filter.show === "all" || groupOf(row) === filter.show);
  const chips = [
    { key: "all", label: t("studio.list.all"), count: found.length },
    ...TEAM_GROUPS.map((group) => ({
      key: group,
      label: t(GROUP_WORD[group]),
      count: found.filter((row) => groupOf(row) === group).length,
    })),
  ];
  return (
    <>
      <ListToolbar
        language={language}
        list={filter}
        total={rows.length}
        filters={rows.length >= SEARCH_FROM || filter.active ? chips : []}
      />
      {shown.length === 0 ? (
        <NoMatch language={language} list={filter} />
      ) : (
        <List>
          {shown.map((row) =>
            row.kind === "operator" ? (
              <OperatorRow
                key={row.id}
                language={language}
                line={row}
                now={now}
                href={editHref(row.id)}
                acts={acts}
              />
            ) : (
              <InviteRow key={row.id} language={language} invite={row.invite} acts={acts} />
            ),
          )}
        </List>
      )}
    </>
  );
}
