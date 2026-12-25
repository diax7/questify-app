import { router } from "expo-router";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { OperatorEvent } from "#src/operator/operator-api.ts";

/** The events this person staffs (FR-907), each a way into operator mode. Most players staff nothing and see nothing. */
export function OperatorEvents({ events }: Readonly<{ events: readonly OperatorEvent[] }>) {
  const { t, language } = useI18n();
  return (
    <Rows>
      {events.map((event) => (
        <Row
          key={event.eventId}
          art="op-dial"
          title={t("operator.mode")}
          note={textIn(event.name, language)}
          onPress={() => router.push(`/operator/${event.eventId}`)}
        />
      ))}
    </Rows>
  );
}
