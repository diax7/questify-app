import type { ReactNode } from "react";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { usePhonePush } from "#src/push/use-permission.ts";

/**
 * Rows that keep a person from missing something, and as the last of them the phone's own notices. The phone asks its
 * question only after a tap here, and the row is gone once it was answered; nothing else on the page depends on the answer
 * (FR-1106).
 */
export function RemindRows({ children }: Readonly<{ children?: ReactNode }>) {
  const { t } = useI18n();
  const { state, ask } = usePhonePush();
  return (
    <Rows>
      {children}
      {state === "undetermined" ? (
        <Row icon="notifications-outline" title={t("town.remind")} onPress={ask} />
      ) : null}
    </Rows>
  );
}
