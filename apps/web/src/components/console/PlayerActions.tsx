"use client";

import {
  PLAYER_ACTION_REASONS,
  formatNumber,
  type Language,
  type MessageKey,
  type PlayerActionKind,
  type PlayerRecord,
  type RevealedContacts,
} from "@questify/shared";
import { useRef, useState } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import { useOnce } from "#src/components/console/use-once.ts";
import { useRefused } from "#src/components/console/use-refused.ts";
import { useWhy } from "#src/components/console/use-why.tsx";
import { Chips } from "#src/components/event/Choices.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import {
  banPath,
  codeLabel,
  contactPath,
  liftBanPath,
  playerPath,
  readResetAnswer,
  readRevealed,
  renamePath,
  resetPath,
  tierKey,
  tierPath,
} from "#src/lib/console-players.ts";
import { playerIn } from "#src/lib/console-search.ts";
import { LANGUAGE_NAMES, isolate, translatorFor } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { Field, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** What every action's dialog gets: whom it is about, and what follows it. */
export type ActionProps = Readonly<{
  language: Language;
  record: PlayerRecord;
  close: () => void;
  /** It was done: closes the dialog, says so, and reads the record again. */
  done: (says: string) => void;
}>;

/** The player's name as every question about them says it. */
const nameOf = ({ player }: PlayerRecord): string => isolate(`@${player.username}`);

/** Why an admin does something with an account: a reason of that action, and a note for the team. */
function usePlayerWhy(language: Language, kind: PlayerActionKind, busy: boolean) {
  const t = translatorFor(language);
  return useWhy({
    language,
    reasons: PLAYER_ACTION_REASONS[kind].map((code) => ({
      code,
      label: codeLabel(t, "console.player.reason", code),
    })),
    noteLabel: t("console.player.noteField"),
    busy,
  });
}

/** An action that needs a reason and nothing else: what it says, what it sends, and what is said after it. */
function PlainAction({
  language,
  record,
  close,
  done,
  kind,
  words,
  path,
  danger = false,
  after,
}: ActionProps &
  Readonly<{
    kind: PlayerActionKind;
    words: Readonly<{ title: MessageKey; body: MessageKey; action: MessageKey }>;
    path: string;
    danger?: boolean;
    after: (answer: unknown) => string;
  }>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const why = usePlayerWhy(language, kind, busy);
  const act = async (form: HTMLFormElement) => {
    const payload = why.take();
    if (payload === null) {
      focusFirst(form);
      return;
    }
    const answer = await send({ method: "POST", path, payload });
    if (answer !== null) {
      done(after(answer.body));
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t(words.title, { name: nameOf(record) })}
      body={t(words.body)}
      action={t(words.action)}
      danger={danger}
      busy={busy}
      first={why.first}
      cancel={close}
      send={(form) => void act(form)}
    >
      {why.fields}
    </ActionDialog>
  );
}

/** Signs the player out everywhere; the way back in is a fresh code to a contact already on the account (ADR-421). */
export function ResetDialog(props: ActionProps) {
  const { language, record } = props;
  return (
    <PlainAction
      {...props}
      kind="reset_sign_in"
      words={{
        title: "console.player.reset.confirm",
        body: "console.player.reset.intro",
        action: "console.player.reset",
      }}
      path={resetPath(record.player.id)}
      danger
      after={(answer) =>
        translatorFor(language)("console.player.reset.done", {
          count: formatNumber(readResetAnswer(answer) ?? 0, language),
        })
      }
    />
  );
}

/** Bans the account (FR-1416, ADR-429). The reason chosen is what the player is shown; the note stays with the team. */
export function BanDialog(props: ActionProps) {
  return (
    <PlainAction
      {...props}
      kind="ban"
      words={{
        title: "console.player.ban.confirm",
        body: "console.player.ban.intro",
        action: "console.player.ban",
      }}
      path={banPath(props.record.player.id)}
      danger
      after={() => translatorFor(props.language)("console.player.ban.done")}
    />
  );
}

export function LiftDialog(props: ActionProps) {
  return (
    <PlainAction
      {...props}
      kind="lift_ban"
      words={{
        title: "console.player.lift.confirm",
        body: "console.player.lift.intro",
        action: "console.player.lift",
      }}
      path={liftBanPath(props.record.player.id)}
      after={() => translatorFor(props.language)("console.player.lift.done")}
    />
  );
}

/** The full contacts after a reason, handed to the page and kept nowhere (ADR-422). */
export function RevealDialog({
  language,
  record,
  close,
  reveal,
}: Omit<ActionProps, "done"> & Readonly<{ reveal: (contacts: RevealedContacts) => void }>) {
  const t = translatorFor(language);
  const { failed } = useToast();
  const { busy, send } = useOnce(language);
  const why = usePlayerWhy(language, "contact_reveal", busy);
  const act = async (form: HTMLFormElement) => {
    const reason = why.take();
    if (reason === null) {
      focusFirst(form);
      return;
    }
    const answer = await send(contactPath(record.player.id), reason);
    if (answer === null) {
      return;
    }
    const contacts = readRevealed(answer.body);
    if (contacts === undefined) {
      failed();
    } else {
      reveal(contacts);
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.player.reveal.title", { name: nameOf(record) })}
      body={t("console.player.reveal.intro")}
      action={t("console.player.reveal")}
      busy={busy}
      first={why.first}
      cancel={close}
      send={(form) => void act(form)}
    >
      {why.fields}
    </ActionDialog>
  );
}

const NAME_REFUSED = [
  "invalid_username",
  "username_taken",
  "username_blocked",
  "username_unchanged",
];

/** A new username for a player, by the players' own rules; the old one is retired and the player told. */
export function RenameDialog({ language, record, close, done }: ActionProps) {
  const t = translatorFor(language);
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const { refused, own, forget } = useRefused(language, NAME_REFUSED);
  const { busy, send } = useChange(language, "", own);
  const why = usePlayerWhy(language, "rename", busy);
  const act = async (form: HTMLFormElement) => {
    const reason = why.take();
    if (reason === null) {
      focusFirst(form);
      return;
    }
    const answer = await send({
      method: "POST",
      path: renamePath(record.player.id),
      payload: { ...reason, username: name.trim() },
    });
    if (answer === null) {
      focusFirst(form);
      return;
    }
    done(t("console.player.rename.done"));
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.player.rename.title", { name: nameOf(record) })}
      body={t("console.player.rename.intro")}
      action={t("console.player.rename")}
      danger
      busy={busy}
      first={field}
      cancel={close}
      send={(form) => void act(form)}
    >
      <Field label={t("console.player.rename.new")} error={refused}>
        <Input
          ref={field}
          dir="auto"
          autoComplete="off"
          maxLength={30}
          value={name}
          readOnly={busy}
          onChange={(changed) => {
            setName(changed.target.value);
            forget();
          }}
        />
      </Field>
      {why.fields}
    </ActionDialog>
  );
}

const TIER_WORDS = {
  revoke: {
    kind: "revoke_tiers",
    title: "hq.player.revoke.title",
    action: "console.player.tiers.revoke",
    body: "console.player.tiers.revoke.intro",
    done: "console.player.tiers.revoke.done",
  },
  restore: {
    kind: "restore_tiers",
    title: "hq.player.restore.title",
    action: "console.player.tiers.restore",
    body: "console.player.tiers.restore.intro",
    done: "console.player.tiers.restore.done",
  },
} as const;

/**
 * Takes earned achievement tiers from a banned player, or gives revoked ones back (T-709c, ADR-439). What the player
 * already got stays; a tier that is given back pays its item at their next sync.
 */
export function TiersDialog({
  language,
  record,
  close,
  done,
  action,
}: ActionProps & Readonly<{ action: "revoke" | "restore" }>) {
  const t = translatorFor(language);
  const words = TIER_WORDS[action];
  const tiers = record.achievements.filter((tier) => tier.revoked === (action === "restore"));
  // With one tier there is nothing to choose.
  const [picked, setPicked] = useState<readonly string[]>(
    tiers.length === 1 ? tiers.map(tierKey) : [],
  );
  const [sent, setSent] = useState(false);
  const { busy, send } = useChange(language, "");
  const why = usePlayerWhy(language, words.kind, busy);
  const chosen = tiers.filter((tier) => picked.includes(tierKey(tier)));
  const act = async (form: HTMLFormElement) => {
    setSent(true);
    const reason = why.take();
    if (reason === null || chosen.length === 0) {
      focusFirst(form);
      return;
    }
    const payload = {
      ...reason,
      tiers: chosen.map((tier) => ({ achievementId: tier.id, tier: tier.tier })),
    };
    const answer = await send({
      method: "POST",
      path: tierPath(record.player.id, action),
      payload,
    });
    if (answer !== null) {
      done(t(words.done));
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t(words.title, { name: nameOf(record) })}
      body={t(words.body)}
      action={t(words.action)}
      danger={action === "revoke"}
      busy={busy}
      cancel={close}
      send={(form) => void act(form)}
    >
      <Chips
        legend={t("console.player.tiers.pick")}
        options={tiers.map((tier) => ({
          value: tierKey(tier),
          label: `${tier.name[language]} · ${t(`console.catalog.achievements.${tier.tier}`)}`,
        }))}
        chosen={picked}
        error={sent && chosen.length === 0 ? t("hq.pickOne") : undefined}
        disabled={busy}
        change={(key, on) =>
          setPicked((before) => (on ? [...before, key] : before.filter((one) => one !== key)))
        }
      />
      {why.fields}
    </ActionDialog>
  );
}

/**
 * Opens the way back for a phone number or email the player had before (ADR-859): that contact gets a link, and the
 * account changes only when the person confirms on its page. Nobody here sees the link.
 */
export function GiveBackDialog({ language, record, close, done }: ActionProps) {
  const t = translatorFor(language);
  const field = useRef<HTMLInputElement>(null);
  const [contact, setContact] = useState("");
  const [spoken, setSpoken] = useState<Language>("ar");
  const [sent, setSent] = useState(false);
  const { busy, send } = useChange(language, "");
  const why = usePlayerWhy(language, "give_back_contact", busy);
  const asked = playerIn(contact);
  const whole = asked !== null && asked.by !== "username";
  const act = async (form: HTMLFormElement) => {
    setSent(true);
    const reason = why.take();
    if (reason === null || !whole) {
      focusFirst(form);
      return;
    }
    const answer: PostResult | null = await send({
      method: "POST",
      path: `${playerPath(record.player.id)}/give-back-contact`,
      payload: { ...reason, contact: contact.trim(), lang: spoken },
    });
    if (answer !== null) {
      done(t("hq.player.giveBack.done"));
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.player.giveBack.title", { name: nameOf(record) })}
      body={t("hq.player.giveBack.body")}
      action={t("hq.player.giveBack.send")}
      busy={busy}
      first={field}
      cancel={close}
      send={(form) => void act(form)}
    >
      <Field
        label={t("hq.player.giveBack.contact")}
        error={sent && !whole ? t("hq.player.wholeContact") : undefined}
      >
        <Input
          ref={field}
          dir="ltr"
          autoComplete="off"
          maxLength={254}
          value={contact}
          readOnly={busy}
          onChange={(changed) => setContact(changed.target.value)}
        />
      </Field>
      <Field label={t("hq.player.giveBack.language")}>
        <Select
          value={spoken}
          disabled={busy}
          onChange={(chosen) => setSpoken(chosen.target.value === "en" ? "en" : "ar")}
        >
          <option value="ar">{LANGUAGE_NAMES.ar}</option>
          <option value="en">{LANGUAGE_NAMES.en}</option>
        </Select>
      </Field>
      {why.fields}
    </ActionDialog>
  );
}
