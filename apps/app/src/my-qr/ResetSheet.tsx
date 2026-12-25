import type { LocalizedText } from "@questify/shared";
import { useState } from "react";
import { AppText } from "#src/components/AppText.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReset } from "#src/my-qr/use-fixed-code.ts";

/** Asks once before the code changes: the old one stops working everywhere at the same moment. */
export function ResetSheet({
  visible,
  onClose,
  taken,
}: Readonly<{
  visible: boolean;
  onClose: (done: boolean) => void;
  taken: (token: string) => Promise<void>;
}>) {
  const { t } = useI18n();
  const { busy, reset } = useReset(taken);
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  const close = (done: boolean) => {
    setProblem(null);
    onClose(done);
  };
  const change = async () => {
    const wrong = await reset();
    if (wrong === null) close(true);
    else setProblem(wrong);
  };
  return (
    <Sheet
      visible={visible}
      title={t("myQr.resetTitle")}
      onClose={() => close(false)}
      closeLabel={t("common.cancel")}
      busy={busy}
      footer={<Button label={t("myQr.reset")} busy={busy} onPress={() => void change()} />}
    >
      <AppText>{t("myQr.resetBody")}</AppText>
      <Problem problem={problem} />
    </Sheet>
  );
}
