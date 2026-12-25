import { MESSAGES, joinList } from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { IDEA_ART, rewardArt } from "#src/art/meaning.ts";
import { CodeAnswer, CodeStep } from "#src/account/CodeStep.tsx";
import { canDelete, type DeletionState } from "#src/account/deletion-flow.ts";
import { codeChannels } from "#src/account/devices-flow.ts";
import { SendTo } from "#src/account/SendTo.tsx";
import { useDeletion, type Deletion } from "#src/account/use-deletion.ts";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { ChoiceList } from "#src/event/ChoiceList.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { beat } from "#src/motion/timing.ts";
import { useAndroidBack } from "#src/platform/use-android-back.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

const ACCOUNT = "/settings/account";

type Confirm = Extract<DeletionState, { step: "confirm" }>;

/** What is deleted and what is kept (store guideline 5.1.1(v), Google User Data), and where the code goes. */
function About({
  identifiers,
  channel,
  onChoose,
}: Readonly<{
  identifiers: Me["identifiers"];
  channel: Channel;
  onChoose: (channel: Channel) => void;
}>) {
  const { t } = useI18n();
  return (
    <>
      <AppText>{t("deletion.intro")}</AppText>
      <Section title={t("deletion.removedTitle")}>
        <AppText>{t("deletion.removed")}</AppText>
      </Section>
      <Section title={t("deletion.keptTitle")}>
        <AppText>{t("deletion.kept")}</AppText>
      </Section>
      <SendTo identifiers={identifiers} channel={channel} onChoose={onChoose} />
    </>
  );
}

/** The prizes still waiting (FR-128): they are cancelled with the account, so the player gives them up by name. */
function PendingPrizes({
  state,
  onGiveUp,
}: Readonly<{ state: Confirm; onGiveUp: (forfeit: boolean) => void }>) {
  const { t, language } = useI18n();
  if (state.pending.length === 0) return null;
  return (
    <>
      <Section title={t("deletion.pendingTitle")}>
        <Rows>
          {state.pending.map(({ redemptionId, item, event, rankPrize }) => {
            const facts = [textIn(event, language), rankPrize ? t("deletion.rankPrize") : ""];
            const name = { ar: item.ar ?? "", en: item.en ?? "" };
            return (
              <Row
                key={redemptionId}
                art={rankPrize ? IDEA_ART.rankPrize : rewardArt({ name, kind: "gift" })}
                title={textIn(item, language)}
                note={joinList(
                  facts.filter((fact) => fact !== ""),
                  language,
                )}
              />
            );
          })}
        </Rows>
      </Section>
      <AppText>{t("deletion.pendingBody")}</AppText>
      <ChoiceList
        several
        choices={[{ id: "forfeit", text: MESSAGES["deletion.forfeit"] }]}
        chosen={state.forfeit ? ["forfeit"] : []}
        onChoose={() => onGiveUp(!state.forfeit)}
      />
    </>
  );
}

/** The one confirmation (FR-126): what is lost, said once. Leaving it deletes nothing. */
const Last = ({ state, onGiveUp }: Parameters<typeof PendingPrizes>[0]) => {
  const { t } = useI18n();
  return (
    <>
      <AppText variant="title" accessibilityRole="header">
        {t("deletion.confirmTitle")}
      </AppText>
      <AppText>{t("deletion.intro")}</AppText>
      <Section title={t("deletion.removedTitle")}>
        <AppText>{t("deletion.removed")}</AppText>
      </Section>
      <PendingPrizes state={state} onGiveUp={onGiveUp} />
    </>
  );
};

/**
 * True a moment after the page came. The code goes out with its sixth digit and the keyboard goes away: one digit too
 * many must not land on the button that ends the account.
 */
function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 2 * beat.reveal);
    return () => clearTimeout(timer);
  }, []);
  return settled;
}

function LastAnswer({
  deletion: { state, busy, erase },
  onLeave,
}: Readonly<{ deletion: Deletion; onLeave: () => void }>) {
  const { t } = useI18n();
  const settled = useSettled();
  return (
    <>
      <Problem problem={state.step === "confirm" ? state.problem : null} />
      <Button
        kind="danger"
        label={t("deletion.confirm")}
        disabled={!settled || !canDelete(state)}
        busy={busy}
        onPress={erase}
      />
      <Button kind="quiet" label={t("common.cancel")} disabled={busy} onPress={onLeave} />
    </>
  );
}

function leave(): void {
  if (router.canGoBack()) router.back();
  else router.replace(ACCOUNT);
}

/** Back from the code goes to the page before it; from anywhere else it leaves, and nothing has happened. */
function useBack({ state, busy: asks, code, back }: Deletion) {
  const inCode = state.step === "code";
  const busy = asks || code.busy;
  const go = useCallback(() => {
    if (busy) return;
    if (inCode) back();
    else leave();
  }, [busy, inCode, back]);
  useAndroidBack(
    useCallback(() => {
      if (!busy && !inCode) return false;
      go();
      return true;
    }, [busy, inCode, go]),
  );
  return go;
}

function Own({ me, deletion }: Readonly<{ me: Me; deletion: Deletion }>) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<Channel>();
  const channel = chosen ?? codeChannels(me.identifiers)[0] ?? "phone";
  const { state, code, busy, sendCode, giveUp } = deletion;
  const back = useBack(deletion);
  const page = { title: t("deletion.title"), back, scroll: true } as const;
  switch (state.step) {
    case "about":
      return (
        <Screen
          {...page}
          footer={
            <>
              <Problem problem={state.problem} />
              <Button
                label={t("deletion.sendCode")}
                busy={busy}
                onPress={() => sendCode(channel)}
              />
            </>
          }
        >
          <About identifiers={me.identifiers} channel={channel} onChoose={setChosen} />
        </Screen>
      );
    case "code":
      return (
        <Screen key="code" {...page} footer={<CodeAnswer code={code} />}>
          <CodeStep
            code={code}
            sentTo={me.identifiers[state.channel] ?? ""}
            attemptsLeft={state.attemptsLeft}
            problem={state.problem}
          />
        </Screen>
      );
    case "confirm":
      return (
        <Screen key="confirm" {...page} footer={<LastAnswer deletion={deletion} onLeave={leave} />}>
          <Last state={state} onGiveUp={giveUp} />
        </Screen>
      );
    case "done":
      return null;
  }
}

/**
 * Delete account (FR-126, FR-128, ADR-177): what is deleted and kept, a code to the account's own phone or email, and
 * one confirmation, which names what is lost and the prizes still waiting. Once deleted, the phone forgets the session.
 */
export function DeleteAccountScreen() {
  const { t } = useI18n();
  const { state: player } = usePlayer();
  const deletion = useDeletion();
  const me = player.status === "signed_in" ? player.me : undefined;
  if (deletion.state.step === "done")
    return (
      <Screen title={t("deletion.title")} scroll>
        <StateView
          alert
          pose="wave"
          title={t("deletion.done")}
          action={{ label: t("nav.home"), onPress: () => router.replace("/home") }}
        />
      </Screen>
    );
  if (me !== undefined) return <Own me={me} deletion={deletion} />;
  return (
    <Screen title={t("deletion.title")} back={ACCOUNT} scroll>
      <ProfileGate />
    </Screen>
  );
}
