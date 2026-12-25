import { MESSAGES, type MessageKey } from "@questify/shared";
import { Linking } from "react-native";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import type { BanNotice } from "#src/auth/sign-in-flow.ts";
import { Moment } from "#src/components/Moment.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The words for a ban's reason code, or null for a code this app does not know (a newer API) or none. */
export function banReasonKey(reason: string | null): MessageKey | null {
  if (reason === null) {
    return null;
  }
  const key = `ban.reason.${reason.replace(/_([a-z])/g, (_m, letter: string) => letter.toUpperCase())}`;
  return Object.hasOwn(MESSAGES, key) ? (key as MessageKey) : null;
}

/**
 * What a banned account sees after the right code (FR-1417, FR-1606): that the account is suspended, the reason in
 * fixed words, and the address to write to as a mail link. Nothing is sent by email (ADR-423). `onLeave` goes on
 * without the account.
 */
export function BannedNotice({
  notice,
  onLeave,
}: Readonly<{ notice: BanNotice; onLeave: () => void }>) {
  const { t } = useI18n();
  const reason = banReasonKey(notice.reason);
  const { appealEmail } = notice;
  const leave = { label: t("common.close"), onPress: onLeave };
  const write = {
    label: t("ban.appealLabel", { email: isolatedLtr(appealEmail) }),
    onPress: () => void Linking.openURL(`mailto:${appealEmail}`).catch(() => undefined),
  };
  return (
    <Moment tone="paper" onBack={onLeave}>
      <StateView
        alert
        pose="guard"
        title={t("ban.title")}
        fact={reason === null ? undefined : t("ban.reason", { reason: t(reason) })}
        action={appealEmail === "" ? leave : write}
        second={appealEmail === "" ? undefined : leave}
      />
    </Moment>
  );
}
