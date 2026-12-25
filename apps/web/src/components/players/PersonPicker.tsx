"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "#src/components/players/players.module.css";
import { readPatiently } from "#src/components/players/use-person.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  meantBy,
  nameTyped,
  playersPath,
  readPlayers,
  stillFitting,
  type EventPlayer,
} from "#src/lib/event-players.ts";
import type { Person } from "#src/lib/give.ts";
import { handleOf } from "#src/lib/players.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Field, Input } from "#src/ui/Field.tsx";

/** Typing goes on for a moment before anything is looked up. */
const PAUSE_MS = 250;
const SHOWN = 6;

/** What one lookup brought. */
type Found = Readonly<{
  /** The name it was made for: an answer says nothing about a name that was typed since. */
  of: string;
  /** Null when it could not be read. */
  rows: readonly EventPlayer[] | null;
}>;

/**
 * The people whose username starts with `name`. `settled` are those found for exactly this name, null until they are
 * there; `shown` stand in the list meanwhile.
 */
function useFound(api: string, name: string) {
  const [found, setFound] = useState<Found | null>(null);
  /** Counts the presses of "Try again". */
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (name === "") {
      setFound(null);
      return undefined;
    }
    let left = false;
    const timer = setTimeout(() => {
      // Whoever is called exactly that comes first, however late they joined.
      const path = `${playersPath(api, name)}&limit=${SHOWN}`;
      void readPatiently(path, false, () => left).then((result) => {
        if (!left) {
          const rows = result.ok ? readPlayers(result.body)?.rows : undefined;
          setFound({ of: name, rows: rows ?? null });
        }
      });
    }, PAUSE_MS);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [api, name, round]);
  const own = found?.of === name;
  const settled = own ? found.rows : null;
  return {
    settled,
    shown: settled ?? stillFitting(found?.rows ?? [], name),
    failed: own && found.rows === null,
    again: () => {
      setFound(null);
      setRound((count) => count + 1);
    },
  };
}

const personOf = ({ id, username, avatar }: EventPlayer): Person => ({
  enrollmentId: id,
  username,
  avatar,
});

/** What the lookup says when it has nobody to show: that there is no such name, or that it could not look. */
function FoundNobody({
  language,
  found: { settled, failed },
  again,
}: Readonly<{ language: Language; found: ReturnType<typeof useFound>; again: () => void }>) {
  const t = useTranslator(language);
  return (
    <div role="status">
      {settled?.length === 0 ? <Muted>{t("players.noMatch")}</Muted> : null}
      {failed ? (
        <span className={styles.failed}>
          {t("state.failed")}
          <Button size="sm" onClick={again}>
            {t("common.retry")}
          </Button>
        </span>
      ) : null}
    </div>
  );
}

/**
 * Finds one person of the event by the start of their username. Once somebody is picked they stand there instead, with a
 * way to choose somebody else; the focus goes along both ways.
 */
export function PersonPicker({
  language,
  api,
  person,
  problem,
  disabled,
  pick,
}: Readonly<{
  language: Language;
  api: string;
  person: Person | null;
  problem: string | undefined;
  disabled: boolean;
  pick: (person: Person | null) => void;
}>) {
  const t = useTranslator(language);
  const [typed, setTyped] = useState("");
  /** Somebody was picked or given up here: what takes the place of the control that is gone gets its focus. */
  const [moved, setMoved] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const name = person === null ? nameTyped(typed) : "";
  const found = useFound(api, name);
  const put = (next: Person | null) => {
    setMoved(true);
    setTyped("");
    pick(next);
  };
  if (person !== null) {
    return (
      <PickedPerson
        language={language}
        person={person}
        disabled={disabled}
        arrives={moved}
        change={() => put(null)}
      />
    );
  }
  /** Enter takes the one who is meant, and only from the answer for what stands in the field now. */
  const enter = (pressed: KeyboardEvent) => {
    if (pressed.key !== "Enter") {
      return;
    }
    pressed.preventDefault();
    const meant = meantBy(found.settled ?? [], name);
    if (meant !== undefined) {
      put(personOf(meant));
    }
  };
  return (
    <>
      <Field label={t("players.search")} error={problem}>
        <Input
          ref={field}
          type="search"
          dir="auto"
          maxLength={30}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={moved}
          value={typed}
          disabled={disabled}
          onKeyDown={enter}
          onChange={(changed) => setTyped(changed.target.value)}
        />
      </Field>
      <FoundNobody
        language={language}
        found={found}
        again={() => {
          field.current?.focus();
          found.again();
        }}
      />
      {found.shown.length === 0 ? null : (
        <ul className={styles.found}>
          {found.shown.slice(0, SHOWN).map((player) => (
            <li key={player.id}>
              <button
                type="button"
                className={styles.person}
                disabled={disabled}
                onClick={() => put(personOf(player))}
              >
                <Avatar name={player.avatar} username={player.username ?? ""} size={36} />
                <strong>
                  <bdi>{handleOf(player.username, language)}</bdi>
                </strong>
                <span className={styles.score}>{formatNumber(player.score, language)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Who was picked. */
function PickedPerson({
  language,
  person,
  disabled,
  arrives,
  change,
}: Readonly<{
  language: Language;
  person: Person;
  disabled: boolean;
  /** They were just picked here, so the button takes the focus and is read with their name. */
  arrives: boolean;
  change: () => void;
}>) {
  const t = useTranslator(language);
  const name = useId();
  return (
    <div className={styles.person}>
      <Avatar name={person.avatar ?? ""} username={person.username ?? ""} size={36} />
      <strong id={name}>
        <bdi>{handleOf(person.username, language)}</bdi>
      </strong>
      <Button
        size="sm"
        disabled={disabled}
        autoFocus={arrives}
        aria-describedby={name}
        onClick={change}
      >
        {t("audience.change")}
      </Button>
    </div>
  );
}
