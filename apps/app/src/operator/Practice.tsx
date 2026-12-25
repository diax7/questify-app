import type { MessageKey } from "@questify/shared";
import type { ReactNode } from "react";
import type { Back } from "#src/components/PageHeader.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";

/**
 * A writing tool while practice mode is on (ADR-250): Leave practice stands in the tool's place, so the strip's promise
 * stays true. The tool itself is not mounted, so none of its reads or writes start.
 */
export function PracticeLocked({
  title,
  back,
  children,
}: Readonly<{
  title: MessageKey;
  /** Where Back leads; a tab has none. */
  back?: Back;
  children: ReactNode;
}>) {
  const { practice, setPractice } = useOperator();
  const { t } = useI18n();
  if (!practice) return children;
  return (
    <Screen title={t(title)} back={back}>
      <StateView
        art="padlock"
        title={t("operator.practice.locked")}
        action={{ label: t("operator.practice.leave"), onPress: () => setPractice(false) }}
      />
    </Screen>
  );
}
