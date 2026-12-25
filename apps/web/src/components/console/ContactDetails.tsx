"use client";

import type { Language, SupportContactAdmin } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { useDraft } from "#src/components/console/use-draft.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import {
  CONTACT_API,
  contactDocOf,
  contactDraftOf,
  contactProblems,
  isContactDirty,
  readContact,
} from "#src/lib/console-messaging.ts";
import {
  MODERATION_ADDRESSES_API,
  readAddresses,
  type ModerationAddresses,
} from "#src/lib/console-reports.ts";
import { translatorFor } from "#src/lib/language.ts";
import { sameValue } from "#src/lib/laid-over.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import type { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { FactList, Section } from "#src/ui/Section.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;

/** Something to reach someone at, or the word for having none. */
function Reach({ name, at, none }: Readonly<{ name: string; at: string | null; none: string }>) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{at === null ? <Muted as="span">{none}</Muted> : <bdi dir="ltr">{at}</bdi>}</dd>
    </>
  );
}

/** One thing to reach someone at, typed from left to right in both languages. */
function ReachField({
  label,
  type,
  value,
  error,
  placeholder,
  busy,
  change,
}: Readonly<{
  label: string;
  type: "tel" | "email";
  value: string;
  error: string | undefined;
  placeholder?: string;
  busy: boolean;
  change: (value: string) => void;
}>) {
  return (
    <Field label={label} error={error}>
      <Input
        dir="ltr"
        type={type}
        inputMode={type}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        readOnly={busy}
        onChange={(typed) => change(typed.target.value)}
      />
    </Field>
  );
}

type Opened<T> = Speaks & Readonly<{ source: Source<T>; close: () => void; done: () => void }>;

/** Where players reach support: the contact page, the app and the legal texts show what is filled in, and nothing else. */
function ContactDrawer({ language, source, close, done }: Opened<SupportContactAdmin>) {
  const t = translatorFor(language);
  const row = source.known;
  const { draft, put } = useDraft(row, contactDraftOf);
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  const wrong = contactProblems(draft);
  const field = (name: keyof typeof draft, label: string, type: "tel" | "email") => (
    <ReachField
      label={label}
      type={type}
      value={draft[name]}
      error={
        tried && wrong.has(name)
          ? t(type === "tel" ? "hq.contact.number" : "liveOps.emailWrong")
          : undefined
      }
      busy={busy}
      change={(value) => put({ ...draft, [name]: value })}
    />
  );
  return (
    <FormDrawer
      language={language}
      title={t("hq.contact.players")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && isContactDirty(row, draft)}
      close={close}
      send={(form) => {
        setTried(true);
        if (wrong.size === 0) {
          const payload = contactDocOf(draft);
          void save(async () =>
            (await unchanged(source, contactDraftOf)) === null
              ? null
              : [{ method: "PUT", path: CONTACT_API, payload }],
          );
        } else {
          focusFirst(form);
        }
      }}
    >
      {field("whatsapp", t("contact.whatsapp"), "tel")}
      {field("phone", t("layout.field.phone"), "tel")}
      {field("email", t("contact.email"), "email")}
    </FormDrawer>
  );
}

const addressesDraftOf = ({ alertEmail, appealEmail }: ModerationAddresses) => ({
  alertEmail: alertEmail ?? "",
  appealEmail: appealEmail ?? "",
});

/** Where urgent reports and ban appeals go (T-701b, ADR-495): an empty one is the address Questify's mail comes from. */
function AddressesDrawer({ language, source, close, done }: Opened<ModerationAddresses>) {
  const t = translatorFor(language);
  const row = source.known;
  const { draft, put } = useDraft(row, addressesDraftOf);
  const [tried, setTried] = useState(false);
  const { busy, taken, save } = useSaving(language, done);
  const unchanged = useUnchanged(language);
  const wrong = (["alertEmail", "appealEmail"] as const).filter((name) =>
    contactProblems({ whatsapp: "", phone: "", email: draft[name] }).has("email"),
  );
  const field = (name: keyof typeof draft, label: string) => (
    <ReachField
      label={label}
      type="email"
      value={draft[name]}
      placeholder={row.sendingAddress}
      error={tried && wrong.includes(name) ? t("liveOps.emailWrong") : undefined}
      busy={busy}
      change={(value) => put({ ...draft, [name]: value })}
    />
  );
  return (
    <FormDrawer
      language={language}
      title={t("console.modAddresses.title")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={!taken && !sameValue(draft, addressesDraftOf(row))}
      close={close}
      send={(form) => {
        setTried(true);
        if (wrong.length > 0) {
          focusFirst(form);
          return;
        }
        const payload = {
          alertEmail: draft.alertEmail.trim() || null,
          appealEmail: draft.appealEmail.trim() || null,
        };
        void save(async () =>
          (await unchanged(source, addressesDraftOf)) === null
            ? null
            : [{ method: "PUT", path: MODERATION_ADDRESSES_API, payload }],
        );
      }}
    >
      {field("alertEmail", t("hq.contact.alerts"))}
      {field("appealEmail", t("hq.contact.appeals"))}
    </FormDrawer>
  );
}

/** One group of addresses with the button that opens it for a change. */
function Group({
  language,
  title,
  ready,
  edit,
  children,
}: Speaks & Readonly<{ title: string; ready: boolean; edit: () => void; children: ReactNode }>) {
  const t = translatorFor(language);
  const word = t("studio.row.edit");
  return (
    <Section
      title={title}
      actions={
        ready ? (
          <Button onClick={edit} aria-label={t("liveOps.rowAction", { action: word, name: title })}>
            {word}
          </Button>
        ) : undefined
      }
    >
      {children}
    </Section>
  );
}

/** Where players reach support, and where the reports on what they wrote are answered (T-706, FR-1731, ADR-495). */
export function ContactDetails({
  language,
  drawer: { editing, edit, close },
}: Speaks & Readonly<{ drawer: ReturnType<typeof useDrawerAddress> }>) {
  const t = translatorFor(language);
  const { saved } = useToast();
  const contact = useConsoleRead(CONTACT_API, readContact);
  const addresses = useConsoleRead(MODERATION_ADDRESSES_API, readAddresses);
  const none = t("hq.contact.hidden");
  const after = (read: Readonly<{ reload: () => Promise<void> }>) => () => {
    close();
    saved();
    void read.reload();
  };
  return (
    <>
      <Group
        language={language}
        title={t("hq.contact.players")}
        ready={contact.state.kind === "ready"}
        edit={() => edit("support")}
      >
        <Answer language={language} read={contact} shape="form">
          {(row) => (
            <>
              <FactList label={t("hq.contact.players")}>
                <Reach name={t("contact.whatsapp")} at={row.whatsapp} none={none} />
                <Reach name={t("layout.field.phone")} at={row.phone} none={none} />
                <Reach name={t("contact.email")} at={row.email} none={none} />
              </FactList>
              {editing === "support" ? (
                <ContactDrawer
                  language={language}
                  source={{
                    path: CONTACT_API,
                    read: readContact,
                    known: row,
                    renew: contact.refresh,
                  }}
                  close={close}
                  done={after(contact)}
                />
              ) : null}
            </>
          )}
        </Answer>
      </Group>
      <Group
        language={language}
        title={t("console.modAddresses.title")}
        ready={addresses.state.kind === "ready"}
        edit={() => edit("moderation")}
      >
        <Answer language={language} read={addresses} shape="form">
          {(row) => (
            <>
              <FactList label={t("console.modAddresses.title")}>
                <Reach
                  name={t("hq.contact.alerts")}
                  at={row.alertEmail ?? row.sendingAddress}
                  none={none}
                />
                <Reach
                  name={t("hq.contact.appeals")}
                  at={row.appealEmail ?? row.sendingAddress}
                  none={none}
                />
              </FactList>
              {editing === "moderation" ? (
                <AddressesDrawer
                  language={language}
                  source={{
                    path: MODERATION_ADDRESSES_API,
                    read: readAddresses,
                    known: row,
                    renew: addresses.refresh,
                  }}
                  close={close}
                  done={after(addresses)}
                />
              ) : null}
            </>
          )}
        </Answer>
      </Group>
    </>
  );
}
