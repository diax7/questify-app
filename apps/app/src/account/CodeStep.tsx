import { toWesternDigits, type LocalizedText } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import type { Code } from "#src/account/use-code.ts";
import { CodeBoxes } from "#src/auth/CodeBoxes.tsx";
import { LastTry } from "#src/auth/LastTry.tsx";
import { STEP_GAP } from "#src/auth/Said.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Fold } from "#src/motion/Fold.tsx";

/** The code that proves the account is yours: where it went, its six boxes, and what came of the last try. */
export function CodeStep({
  code,
  sentTo,
  attemptsLeft,
  problem,
}: Readonly<{
  code: Code;
  sentTo: string;
  attemptsLeft: number | null;
  problem: LocalizedText | null;
}>) {
  const { t } = useI18n();
  return (
    <View style={s.step}>
      <AppText style={s.centre}>
        {t("signIn.codeSentTo", { contact: isolatedLtr(toWesternDigits(sentTo)) })}
      </AppText>
      <CodeBoxes
        label={t("signIn.code")}
        digits={code.digits}
        onType={code.type}
        onSubmit={() => (code.complete ? code.confirm() : undefined)}
        tone={code.busy ? "checking" : code.stands ? "wrong" : "typing"}
      />
      <LastTry count={attemptsLeft} problem={problem} over={code.over} />
      <AppText muted style={s.centre}>
        {t("signIn.codeNeverShare")}
      </AppText>
    </View>
  );
}

/** Under it: "Confirm" for digits whose answer got lost, and a new code when its minute is over. */
export function CodeAnswer({ code }: Readonly<{ code: Code }>) {
  const { t } = useI18n();
  const waits = code.resendIn > 0;
  return (
    <>
      <Fold open={code.lost}>
        <Button
          label={t("signIn.verify")}
          disabled={!code.complete}
          busy={code.busy}
          onPress={code.confirm}
        />
      </Fold>
      <Button
        kind="text"
        label={waits ? t("signIn.resendIn", { seconds: code.resendIn }) : t("signIn.resend")}
        disabled={waits || code.busy}
        busy={code.resending}
        onPress={code.resend}
      />
    </>
  );
}

const s = StyleSheet.create({
  step: { gap: STEP_GAP },
  centre: { textAlign: "center" },
});
