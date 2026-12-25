import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Meter } from "#src/components/Meter.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchPassport, type PassportView } from "#src/event/passport.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { useRead } from "#src/questify/use-read.ts";

const { seal: STAMP } = questArt("passport");

type StepView = PassportView["steps"][number];

/** One step in its ring: stamped, or still waiting for its stamp. */
function Step({ step, index }: Readonly<{ step: StepView; index: number }>) {
  const { t, language } = useI18n();
  const name = textIn(step.name, language);
  const state = t(step.done ? "play.passport.stamped" : "play.passport.open");
  return (
    <View accessible accessibilityLabel={`${name}: ${state}`} style={s.step}>
      <View style={[s.ring, step.done && s.stamped]}>
        {step.done ? (
          <Enter rise={0} from={0.6} index={index}>
            <Art name={STAMP} size={66} />
          </Enter>
        ) : (
          <Art name={STAMP} size={40} dim style={s.faint} />
        )}
      </View>
      <AppText numberOfLines={2} muted={!step.done} style={s.name}>
        {name}
      </AppText>
    </View>
  );
}

function Steps({ view }: Readonly<{ view: PassportView }>) {
  const { t, language } = useI18n();
  const { needed, steps } = view;
  const done = Math.min(needed, steps.filter((step) => step.done).length);
  const number = (value: number) => formatNumber(value, language);
  const progress = t("questsTab.passport", { done: number(done), needed: number(needed) });
  return (
    <>
      <InfoTip info={t("play.passport.howTo", { needed: number(needed) })} subject={progress}>
        <AppText variant="label">{progress}</AppText>
      </InfoTip>
      <Meter value={done} goal={needed} label={progress} />
      <View style={s.grid}>
        {steps.map((step, index) => (
          <Step key={step.id} step={step} index={index} />
        ))}
      </View>
    </>
  );
}

/**
 * A passport (T-304b, FR-224): a stamp card with a place for each step. Each step's code is printed at its place, and the
 * scanner stamps it, whichever step it is.
 */
export function PassportEntry({ quest }: Pick<EntryProps, "quest">) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const read = useRead(
    async () => (await fetchPassport(api.session, quest.id)) ?? null,
    [quest.id],
  );
  const scan = () => router.push({ pathname: "/event/[eventId]/scan-quest", params: { eventId } });
  return (
    <Loaded read={read} size="section" rows={2}>
      {(view) => (
        <>
          <Steps view={view} />
          {quest.state === "open" ? (
            <Button label={t("play.passport.scan")} onPress={scan} />
          ) : null}
        </>
      )}
    </Loaded>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", rowGap: 14 },
  step: { width: "33.3%", alignItems: "center", gap: 6, paddingHorizontal: 4 },
  ring: {
    width: 76,
    height: 76,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 38,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: c.rule,
    backgroundColor: "#FFF8E8AB",
  },
  stamped: { borderStyle: "solid", borderColor: c.gold, backgroundColor: c.ivory },
  faint: { opacity: 0.28 },
  name: { fontSize: 13, lineHeight: 20, textAlign: "center" },
});
