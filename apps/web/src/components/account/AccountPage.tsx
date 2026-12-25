"use client";

import type { Language } from "@questify/shared";
import { Devices } from "#src/components/account/Devices.tsx";
import { PasswordDrawer } from "#src/components/account/PasswordDrawer.tsx";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink } from "#src/components/inbox/use-opened.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** The one thing of the account that is changed here, in the address. */
const PASSWORD = "password";

/** The signed-in person's own account: who they are, their password, and the devices signed in to it. */
export function AccountPage({ language, email }: Readonly<{ language: Language; email: string }>) {
  const t = translatorFor(language);
  const { editing, editHref, close } = useDrawerAddress();
  const changing = editing === PASSWORD;
  const answered = useAnswered(changing, close);
  useDropDeadLink(editing !== null && !changing, close);
  useKeptFocus();
  return (
    <Stack>
      <PageHeader title={t("staff.account")} />
      <List label={t("staff.account")}>
        <ListRow language={language} icon="mail" title={t("staff.email")} facts={[email]} />
        <ListRow
          language={language}
          icon="lock"
          title={t("staff.password")}
          facts={[
            <span key="dots" aria-hidden="true">
              ••••••••
            </span>,
          ]}
          action={<ButtonLink href={editHref(PASSWORD)}>{t("staff.changePassword")}</ButtonLink>}
        />
      </List>
      <Devices language={language} />
      {changing ? (
        <PasswordDrawer
          language={language}
          email={email}
          close={close}
          done={(says) => answered({ says })}
        />
      ) : null}
    </Stack>
  );
}
