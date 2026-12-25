import { calendarLink } from "@questify/shared";
import { Linking } from "react-native";
import { Row } from "#src/components/Row.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";
import { RemindRows } from "#src/push/RemindRows.tsx";

/** The event's join code, from the player's own list of events. */
export function useJoinCode(): string | undefined {
  const { eventId, events } = useEvent();
  return events?.find((event) => event.id === eventId)?.joinCode;
}

/** What a player can do while the gate is still closed: put the event in the phone's calendar, and be told when it opens. */
export function BeforeStart() {
  const { t, language } = useI18n();
  const code = useJoinCode();
  const save = (from: string) =>
    void Linking.openURL(calendarLink(from, language)).catch(() =>
      showAlert(t("home.link.failed")),
    );
  return (
    <RemindRows>
      {code === undefined ? null : (
        <Row icon="calendar-outline" title={t("town.calendar")} onPress={() => save(code)} />
      )}
    </RemindRows>
  );
}
