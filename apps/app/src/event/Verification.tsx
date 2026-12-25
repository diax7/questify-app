import { router } from "expo-router";
import { Button } from "#src/components/Controls.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { proofsOf, type Proof } from "#src/event/quest-page.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useNfcSupported } from "#src/nfc/NfcTap.tsx";

/** Opens the scanner, or the player's own code, for one quest: there it is finished, and its seal falls there too. */
export function openProof(way: Proof["way"], eventId: string, quest: string): void {
  if (way === "tap" || way === "scan") {
    router.push({
      pathname: "/event/[eventId]/scan-quest",
      params: { eventId, quest, ...(way === "tap" ? { nfc: "1" } : {}) },
    });
    return;
  }
  router.push({
    pathname: "/my-qr",
    params: { event: eventId, quest, ...(way === "kiosk" ? { tab: "kiosk" } : {}) },
  });
}

/** A quest that is proven at its place or by a person (FR-1742): one button for each way that works here. */
export function Verification({ quest }: Pick<EntryProps, "quest">) {
  const { t } = useI18n();
  const { eventId, nfcOn } = useEvent();
  const nfc = useNfcSupported() === true && nfcOn;
  return proofsOf(quest, nfc).map(({ way, label }, at) => (
    <Button
      key={way}
      kind={at === 0 ? "primary" : "quiet"}
      label={t(label)}
      onPress={() => openProof(way, eventId, quest.id)}
    />
  ));
}
