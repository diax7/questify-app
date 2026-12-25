"use client";

import type { Language, PlayerSearchRow } from "@questify/shared";
import { useRef, useState } from "react";
import styles from "#src/components/console/console.module.css";
import { NothingFound } from "#src/components/console/Parts.tsx";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useAskedPlayer } from "#src/lib/asked-player.ts";
import { dayOf } from "#src/lib/console-organizers.ts";
import {
  PLAYERS_SEARCH_API,
  USERNAME_LEAST,
  playerQuestion,
  readSearch,
} from "#src/lib/console-players.ts";
import type { PlayerQuestion } from "#src/lib/console-search.ts";
import { translatorFor } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { infoTip } from "#src/ui/info.tsx";

const STATUS_TONE = { active: "neutral", banned: "danger", deleted: "neutral" } as const;

function PlayerLine({ language, row }: Readonly<{ language: Language; row: PlayerSearchRow }>) {
  const t = translatorFor(language);
  const { phone, email } = row.contacts;
  return (
    <ListRow
      language={language}
      picture={<Avatar name={row.avatar} frame={row.frame} username={row.username} size={44} />}
      title={`@${row.username}`}
      href={`/${language}/console/players/${row.id}`}
      state={
        row.status === "active" ? undefined : (
          <Badge tone={STATUS_TONE[row.status]}>{t(`console.players.status.${row.status}`)}</Badge>
        )
      }
      facts={[
        phone === null ? null : (
          <bdi key="phone" dir="ltr">
            {phone}
          </bdi>
        ),
        email === null ? null : (
          <bdi key="email" dir="ltr">
            {email}
          </bdi>
        ),
        t("console.players.joined", { date: dayOf(row.createdAt, language) }),
      ]}
    />
  );
}

/** What the search brought: nothing yet, the rows on their way, nobody, or the players. */
type Found =
  | Readonly<{ kind: "idle" }>
  | Readonly<{ kind: "asking" }>
  | Readonly<{ kind: "found"; rows: readonly PlayerSearchRow[] }>;

function Results({
  language,
  found,
  clear,
}: Readonly<{ language: Language; found: Found; clear: () => void }>) {
  const t = translatorFor(language);
  if (found.kind === "idle") {
    return null;
  }
  if (found.kind === "asking") {
    return <Skeleton label={t("common.loading")} />;
  }
  return found.rows.length === 0 ? (
    <NothingFound language={language} title={t("console.players.none")} clear={clear} />
  ) : (
    <List label={t("console.players.title")}>
      {found.rows.map((row) => (
        <PlayerLine key={row.id} language={language} row={row} />
      ))}
    </List>
  );
}

/**
 * The console's player search (T-704, FR-1774): one field that takes the start of a username, or a mobile number or an
 * email in full. The text goes in the request body, never the address; the API audits every search with the ids shown
 * and never the text. A player looked for in the menu's search is found here at once (`lib/asked-player.ts`). Contacts
 * are masked here; the record shows them in full only after a reason. Before a search the page is its field, with the
 * cursor in it.
 */
export function ConsolePlayers({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const refuse = useRefusal(language);
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [short, setShort] = useState(false);
  const [found, setFound] = useState<Found>({ kind: "idle" });

  const find = async (question: PlayerQuestion) => {
    setFound({ kind: "asking" });
    const result = await requestJson("POST", PLAYERS_SEARCH_API, question);
    const rows = result.ok ? readSearch(result.body) : undefined;
    if (rows === undefined) {
      setFound({ kind: "idle" });
      refuse({ ...result, ok: false });
      return;
    }
    setFound({ kind: "found", rows });
  };
  useAskedPlayer((question) => {
    setTyped(question.q);
    void find(question);
  });
  const clear = () => {
    setTyped("");
    setFound({ kind: "idle" });
    field.current?.focus();
  };
  const asking = found.kind === "asking";
  const ask = () => {
    if (asking) {
      return;
    }
    const question = playerQuestion(typed);
    if (question.by === "username" && question.q.length < USERNAME_LEAST) {
      setShort(true);
      field.current?.focus();
      return;
    }
    void find(question);
  };

  return (
    <>
      <PageHeader title={t("console.players.title")} info={infoTip(t, "console.players.intro")} />
      <search>
        <form
          className={styles.ask}
          onSubmit={(sent) => {
            sent.preventDefault();
            ask();
          }}
        >
          <Field label={t("hq.players.search")} error={short ? t("hq.players.short") : undefined}>
            <Input
              ref={field}
              type="search"
              dir="auto"
              autoComplete="off"
              autoFocus
              maxLength={254}
              value={typed}
              onChange={(changed) => {
                setTyped(changed.target.value);
                setShort(false);
              }}
            />
          </Field>
          <Button type="submit" variant="primary" aria-busy={asking}>
            {t("console.players.find")}
          </Button>
        </form>
      </search>
      <Results language={language} found={found} clear={clear} />
    </>
  );
}
