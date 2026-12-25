import { formatNumber } from "@questify/shared";
import { questArt } from "#src/art/meaning.ts";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Station } from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { StationHours } from "#src/operator/StationHours.tsx";
import { useHalfMinutes } from "#src/operator/use-station-today.ts";

/** The stations to stand at (FR-921), each with its hours and what this operator has scanned there today. */
export function StationRows({
  stations,
  onPicked,
}: Readonly<{ stations: readonly Station[]; onPicked?: () => void }>) {
  const { t, language } = useI18n();
  const { station, pickStation } = useOperator();
  // The hours are told anew while someone looks at them.
  useHalfMinutes();
  return (
    <Rows>
      {stations.map((one) => (
        <Row
          key={one.questId}
          art={questArt(one.challenge ? "challenge" : "scan_qr").icon}
          title={textIn(one.title, language)}
          note={t("operator.today", { count: formatNumber(one.doneToday, language) })}
          facts={<StationHours station={one} />}
          selected={one.questId === station?.questId}
          onPress={() => {
            pickStation({ questId: one.questId, title: one.title });
            onPicked?.();
          }}
        />
      ))}
    </Rows>
  );
}
