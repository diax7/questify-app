"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import styles from "#src/components/overview/overview.module.css";
import { translatorFor } from "#src/lib/language.ts";
import { isReadOnly } from "#src/lib/read-only.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import type { Membership } from "#src/lib/staff-api.ts";
import { useRefresh } from "#src/lib/use-refresh.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { SubHeading } from "#src/ui/Section.tsx";

/** The longest name the API takes for an organizer. */
const NAME_LIMIT = 80;

/**
 * A new name for the organizer (ADR-863). Players and the team see it at once, so the API takes five a day at most, and
 * none that reads as an address: it says so, under the field.
 */
function RenameDrawer({
  language,
  organizer: { organizerId, organizerName },
  close,
  renamed,
}: Readonly<{
  language: Language;
  organizer: Membership;
  close: () => void;
  renamed: () => void;
}>) {
  const t = translatorFor(language);
  const [name, setName] = useState(organizerName);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, change } = useChange(language, `/v1/organizers/${organizerId}`, (refused) => {
    if (errorCodeOf(refused) !== "invalid_organizer_name") {
      return undefined;
    }
    setProblem(describeProblem(refused, language, t).text);
    return null;
  });
  const send = async (form: HTMLFormElement): Promise<void> => {
    if (name.trim() === "") {
      setProblem(t("studio.organizer.nameNeeded"));
    } else if ((await change({ method: "PATCH", path: "", payload: { name } })) !== null) {
      close();
      renamed();
      return;
    }
    focusFirst(form);
  };
  return (
    <FormDrawer
      language={language}
      title={t("studio.organizer.rename")}
      action={t("studio.save.save")}
      busy={busy}
      unsaved={name !== organizerName}
      close={close}
      send={(form) => void send(form)}
    >
      <Field label={t("staff.organizerName")} error={problem ?? undefined}>
        <Input
          dir="auto"
          autoComplete="organization"
          maxLength={NAME_LIMIT}
          value={name}
          disabled={busy}
          onChange={(typed) => {
            setName(typed.currentTarget.value);
            setProblem(null);
          }}
        />
      </Field>
    </FormDrawer>
  );
}

/**
 * What the owner can do with an organizer, as the lines of a menu, and the drawer the pressed one opens. There are none
 * while the API refuses every change in it.
 */
function useOwnerMenu(language: Language) {
  const t = translatorFor(language);
  const [renaming, setRenaming] = useState<Membership | null>(null);
  const { refresh } = useRefresh();
  return {
    itemsFor: (organizer: Membership): MenuItems => [
      organizer.role === "owner" &&
        !isReadOnly(organizer) && {
          label: t("studio.organizer.rename"),
          icon: "edit",
          select: () => setRenaming(organizer),
        },
    ],
    drawer:
      renaming === null ? null : (
        <RenameDrawer
          language={language}
          organizer={renaming}
          close={() => setRenaming(null)}
          renamed={refresh}
        />
      ),
  };
}

/** The menu of somebody's only organizer, beside its name at the top of Home. */
export function OrganizerMenu({
  language,
  organizer,
}: Readonly<{ language: Language; organizer: Membership }>) {
  const { itemsFor, drawer } = useOwnerMenu(language);
  return (
    <>
      <RowMenu language={language} title={organizer.organizerName} items={itemsFor(organizer)} />
      {drawer}
    </>
  );
}

/** The organizers a person works for: a row opens its events, and its button the people in it. */
export function Organizers({
  language,
  memberships,
}: Readonly<{ language: Language; memberships: readonly Membership[] }>) {
  const t = translatorFor(language);
  const { itemsFor, drawer } = useOwnerMenu(language);
  return (
    <section className={styles.group} aria-labelledby="organizers-title">
      <SubHeading as="h2" id="organizers-title">
        {t("staff.organizers")}
      </SubHeading>
      <List>
        {memberships.map((organizer) => {
          const { organizerId, organizerName, role } = organizer;
          return (
            <ListRow
              key={organizerId}
              language={language}
              icon="users"
              title={organizerName}
              href={`/${language}/organizers/${organizerId}/events`}
              state={<Badge>{t(`staff.role.${role}`)}</Badge>}
              action={
                <ButtonLink
                  size="sm"
                  href={`/${language}/organizers/${organizerId}/team`}
                  aria-label={`${t("staff.team")}: ${organizerName}`}
                >
                  {t("staff.team")}
                </ButtonLink>
              }
              menu={itemsFor(organizer)}
            />
          );
        })}
      </List>
      {drawer}
    </section>
  );
}
