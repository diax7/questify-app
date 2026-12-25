import { toWesternDigits } from "@questify/shared";
import { router, type Href } from "expo-router";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

const to = (page: Href) => () => router.push(page);

/** A number or an address of the account, as the server masks it; without one, that it can be added. */
function ContactRow({ me, channel }: Readonly<{ me: Me; channel: Channel }>) {
  const { t } = useI18n();
  const value = me.identifiers[channel];
  const phone = channel === "phone";
  return (
    <Row
      icon={phone ? "phone-portrait-outline" : "mail-outline"}
      title={t(phone ? "signIn.phone" : "signIn.email")}
      note={value === null ? t("account.notAdded") : isolatedLtr(toWesternDigits(value))}
      onPress={to({ pathname: "/account", params: { channel } })}
    />
  );
}

/** The profile is on its way, or it could not be read: then a retry stands in the place of the phone and the email. */
function NoContacts({ waiting }: Readonly<{ waiting: boolean }>) {
  const { reload } = usePlayer();
  return waiting ? <ListSkeleton rows={2} /> : <Failed size="section" onRetry={reload} />;
}

/** What does not need the profile stays in reach when it could not be read. */
function Own({ me, waiting }: Readonly<{ me: Me | undefined; waiting: boolean }>) {
  const { t } = useI18n();
  return (
    <>
      <Section title={t("me.signInSection")}>
        {me === undefined ? <NoContacts waiting={waiting} /> : null}
        <Rows>
          {me === undefined ? null : <ContactRow me={me} channel="phone" />}
          {me === undefined ? null : <ContactRow me={me} channel="email" />}
          <Row icon="laptop-outline" title={t("myDevices.title")} onPress={to("/devices")} />
        </Rows>
      </Section>
      <Section title={t("me.privacySection")}>
        <Rows>
          <Row icon="heart-outline" title={t("interests.title")} onPress={to("/interests")} />
          <Row
            icon="pricetag-outline"
            title={t("marketing.settingsTitle")}
            onPress={to("/settings/notifications")}
          />
          <Row icon="ban-outline" title={t("block.list")} onPress={to("/settings/blocked")} />
          <Row icon="download-outline" title={t("dataExport.title")} onPress={to("/data-export")} />
        </Rows>
      </Section>
      <Rows>
        <Row
          icon="trash-outline"
          danger
          title={t("deletion.title")}
          onPress={to("/delete-account")}
        />
      </Rows>
    </>
  );
}

/**
 * My account (FR-125, FR-139, FR-140): how a player signs in, what is told to whom, and, last and alone, the end of the
 * account.
 */
export function AccountScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  return (
    <Screen title={t("account.title")} back="/profile" scroll>
      {state.status === "signed_in" ? (
        <Own me={state.me} waiting={state.waiting === true} />
      ) : (
        <ProfileGate />
      )}
    </Screen>
  );
}
