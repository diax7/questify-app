import type { LocalizedText } from "@questify/shared";
import { useEffect, useState } from "react";
import { IDEA_ART } from "#src/art/meaning.ts";
import { endDevices, otherDeviceCount } from "#src/account/devices-api.ts";
import { api } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { useBusy } from "#src/auth/use-sign-in.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";

const deps = { session: api.session, newKey: randomUuid };

/**
 * After a phone or email change (V7.4.3, ADR-120 amended): when other devices are signed in, the offer to sign them out.
 * The contact's code made this phone fresh, so no second code is asked.
 */
export function OtherDevices() {
  const { t } = useI18n();
  const { busy, run } = useBusy();
  const [others, setOthers] = useState(0);
  const [answer, setAnswer] = useState<"kept" | "ended">();
  const [problem, setProblem] = useState<LocalizedText | null>(null);
  useEffect(() => {
    void otherDeviceCount(deps).then(setOthers);
  }, []);
  if (others === 0 || answer === "kept") return null;
  if (answer === "ended")
    return <Note alert art={IDEA_ART.done} text={t("myDevices.doneOthers")} />;
  const end = async () => {
    const result = await endDevices(deps, { kind: "others" });
    if (result.type === "ended") setAnswer("ended");
    else setProblem(result.type === "refused" ? result.problem : null);
  };
  return (
    <Enter>
      <Card>
        <AppText variant="label">{t("myDevices.confirmOthers")}</AppText>
        <Problem problem={problem} />
        <Button label={t("myDevices.afterYes")} busy={busy} onPress={() => void run(end)} />
        <Button
          kind="quiet"
          label={t("myDevices.afterNo")}
          disabled={busy}
          onPress={() => setAnswer("kept")}
        />
      </Card>
    </Enter>
  );
}
