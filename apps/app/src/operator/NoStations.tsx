import { questArt } from "#src/art/meaning.ts";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";

/** There is nothing this operator can scan for yet: who can change that, and a way to look again. */
export function NoStations({ size }: Readonly<{ size?: "page" | "section" }>) {
  const { t } = useI18n();
  const { stations } = useOperator();
  return (
    <StateView
      size={size ?? "page"}
      art={questArt("scan_qr").icon}
      title={t("crew.noStations")}
      fact={t("crew.askOrganizer")}
      action={{
        label: t("common.retry"),
        onPress: stations.retry,
        busy: stations.retrying,
      }}
    />
  );
}
