"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { AddGuests } from "#src/components/joining/AddGuests.tsx";
import styles from "#src/components/joining/joining.module.css";
import { Awaited, type Needed } from "#src/components/organizer/Awaited.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readGuests, type Guest, type GuestList as Listed } from "#src/lib/guests.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Input } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** How many of the newest stand there before "Show more". */
const FIRST = 8;

/** Looks one guest up by the whole number or email; the server never lists more than the newest. */
function useFind(language: Language, api: string) {
  const refuse = useRefusal(language);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<readonly Guest[] | null>(null);
  const find = async (sent: FormEvent) => {
    sent.preventDefault();
    const contact = text.trim();
    if (contact === "") {
      setFound(null);
      return;
    }
    setBusy(true);
    const path = `${api}/join/guests?contact=${encodeURIComponent(contact)}`;
    const answer = await requestJson("GET", path);
    setBusy(false);
    if (answer.ok) {
      setFound(readGuests(answer.body)?.guests ?? []);
    } else {
      refuse(answer);
    }
  };
  const clear = () => {
    setText("");
    setFound(null);
  };
  return { text, setText, busy, found, find, clear };
}

type Finder = ReturnType<typeof useFind>;

/** One line: the whole number or email, and the press that looks for it. */
function Find({
  language,
  finder: { text, setText, busy, found, find, clear },
}: Readonly<{ language: Language; finder: Finder }>) {
  const t = useTranslator(language);
  return (
    <form role="search" className={styles.find} onSubmit={(sent) => void find(sent)}>
      <Input
        type="search"
        aria-label={t("guests.find")}
        placeholder={t("guests.find")}
        autoComplete="off"
        maxLength={320}
        value={text}
        onChange={({ target }) => setText(target.value)}
      />
      <Button type="submit" disabled={busy} aria-busy={busy}>
        <Icon name="search" />
        {t("guests.findButton")}
      </Button>
      {found === null ? null : <Button onClick={clear}>{t("studio.list.clear")}</Button>}
    </form>
  );
}

/** The guests that stand there: the newest, or the one that was looked for. */
function Rows({
  language,
  guests,
  total,
  remove,
}: Readonly<{
  language: Language;
  guests: readonly Guest[];
  /** How many of them there are to show in all. */
  total: number;
  /** Left out once nothing can change. */
  remove: ((guest: Guest) => void) | undefined;
}>) {
  const t = useTranslator(language);
  const [all, setAll] = useState(false);
  const shown = all ? guests : guests.slice(0, FIRST);
  return (
    <>
      <List label={t("guests.title")}>
        {shown.map((guest) => (
          <ListRow
            key={guest.id}
            tight
            language={language}
            icon={guest.kind === "phone" ? "phone" : "mail"}
            title={guest.value}
            state={
              guest.tag === null ? undefined : (
                <Badge>
                  <bdi>{guest.tag}</bdi>
                </Badge>
              )
            }
            menu={[
              remove !== undefined && {
                label: t("guests.remove"),
                icon: "trash",
                danger: true,
                select: () => remove(guest),
              },
            ]}
          />
        ))}
      </List>
      {all || total <= FIRST ? null : (
        <div>
          <Button onClick={() => setAll(true)}>{t("players.more")}</Button>
        </div>
      )}
    </>
  );
}

/** The guests under their rule: the one that was looked for, or the newest. While there are none the rule says it all. */
function Listing({
  language,
  list,
  finder,
  remove,
}: Readonly<{
  language: Language;
  list: Listed;
  finder: Finder;
  remove: ((guest: Guest) => void) | undefined;
}>) {
  const t = useTranslator(language);
  const { found } = finder;
  if (list.total === 0) {
    return null;
  }
  const guests = found ?? list.guests;
  return (
    <>
      <Find language={language} finder={finder} />
      {found?.length === 0 ? (
        <StateView art="guide-search" title={t("guests.notFound")} alert />
      ) : (
        <Rows language={language} guests={guests} total={guests.length} remove={remove} />
      )}
    </>
  );
}

/**
 * Who is invited by number or email (FR-132): the rule that lets in nobody else, the newest guests, and the way to add more
 * or to find one.
 */
export function GuestList({
  language,
  api,
  read,
  list,
  rule,
  first,
  add,
  done,
}: Readonly<{
  language: Language;
  api: string;
  read: Needed;
  list: Listed | undefined;
  /** The row of the rule that uses the list. */
  rule: ReactNode;
  /** Nobody is on it yet, and the rule itself has the way to add them. */
  first: boolean;
  /** Left out once nothing can change. */
  add: (() => void) | undefined;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const finder = useFind(language, api);
  const { remove, dialog } = useRemoval(language, api, (says) => {
    finder.clear();
    done(says);
  });
  const ask = ({ id, value }: Guest) =>
    remove({
      name: value,
      title: t("guests.removeTitle", { value }),
      body: t("guests.removeBody"),
      action: t("guests.remove"),
      path: `/join/guests/${id}`,
      says: t("office.guestRemoved"),
    });
  return (
    <PagePart
      title={t("guests.title")}
      info={infoTip(t, "guests.intro")}
      count={list === undefined ? undefined : formatNumber(list.total, language)}
      aside={add === undefined || first ? null : <AddGuests language={language} add={add} />}
    >
      <List label={t("joinRules.guestListOnly")}>{rule}</List>
      <Awaited language={language} read={read}>
        {list === undefined ? null : (
          <Listing
            language={language}
            list={list}
            finder={finder}
            remove={add === undefined ? undefined : ask}
          />
        )}
      </Awaited>
      {dialog}
    </PagePart>
  );
}
