import { formatNumber } from "@questify/shared";
import { questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Button, Field } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { SwitchRow } from "#src/components/SwitchRow.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { WritePage } from "#src/nfc/nfc-api.ts";
import { useNfcSupported } from "#src/nfc/NfcTap.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { Tool } from "#src/operator/Tool.tsx";
import { Answered, useAnswer } from "#src/operator/use-answer.tsx";
import { useNfcWrite, type NfcWrite } from "#src/operator/use-nfc-write.ts";

const LABEL_MAX = 40;

/** For which quest, under which name, and locked or not. */
function TagForm({ quests, flow }: Readonly<{ quests: WritePage["quests"]; flow: NfcWrite }>) {
  const { t, language } = useI18n();
  const { form, change, quest, step } = flow;
  const busy = step.kind === "asking";
  return (
    <>
      <Section title={t("operator.nfc.pickQuest")}>
        <Rows>
          {quests.map(({ id, title, tags }) => (
            <Row
              key={id}
              art={questArt("scan_qr").icon}
              title={textIn(title, language)}
              note={t("operator.nfc.tagCount", { count: formatNumber(tags, language) })}
              selected={id === quest?.id}
              onPress={() => change({ questId: id })}
            />
          ))}
        </Rows>
      </Section>
      <Field
        label={t("operator.nfc.label")}
        value={form.label}
        editable={!busy}
        maxLength={LABEL_MAX}
        onChangeText={(label) => change({ label })}
      />
      <SwitchRow
        title="operator.nfc.lock"
        about="operator.nfc.lockHint"
        on={form.lock}
        disabled={busy}
        onChange={(lock) => change({ lock })}
      />
    </>
  );
}

/** What this operator wrote lately, and before it the one the server does not know yet. */
function LatestTags({ tags, step }: Readonly<{ tags: WritePage["tags"]; step: NfcWrite["step"] }>) {
  const { t, language } = useI18n();
  const nameOf = (label: string) => (label === "" ? t("tags.unnamed") : label);
  const pending = step.kind === "unconfirmed" ? step.pending : null;
  if (tags.length === 0 && pending === null) return null;
  return (
    <Section title={t("operator.nfc.recent")}>
      <Rows>
        {pending === null ? null : (
          <Row
            icon="pricetag-outline"
            title={nameOf(pending.label)}
            note={textIn(pending.quest, language)}
            end={<Tag tone="bad" icon="cloud-offline" label={t("crew.notSaved")} />}
          />
        )}
        {tags.map(({ id, label, quest }) => (
          <Row
            key={id}
            icon="pricetag-outline"
            title={nameOf(label)}
            note={textIn(quest, language)}
          />
        ))}
      </Rows>
    </Section>
  );
}

/** The phone waits for a tag, or asks before it writes over a link of ours. */
function TagSheet({ flow }: Readonly<{ flow: NfcWrite }>) {
  const { t } = useI18n();
  const { step, stop, write } = flow;
  const taken = step.kind === "taken";
  return (
    <Sheet
      visible={taken || step.kind === "holding"}
      title={t(taken ? "operator.nfc.rewrite" : "operator.nfc.write")}
      closeLabel={t("common.cancel")}
      onClose={stop}
      footer={
        taken ? (
          <Button tall={56} label={t("operator.nfc.rewrite")} onPress={() => void write(true)} />
        ) : undefined
      }
    >
      {taken ? (
        <AppText>{t("operator.nfc.taken")}</AppText>
      ) : (
        <StateView size="section" art="phone" title={t("operator.nfc.hold")} />
      )}
    </Sheet>
  );
}

/** The one thing to do next: write, or send again what the server has not heard of. */
function NextStep({ flow }: Readonly<{ flow: NfcWrite }>) {
  const { t } = useI18n();
  const { confirm, quest, step, write } = flow;
  if (step.kind === "unconfirmed")
    return (
      <Button tall={56} label={t("common.retry")} onPress={() => void confirm(step.pending)} />
    );
  return (
    <Button
      tall={56}
      label={t("operator.nfc.start")}
      busy={step.kind !== "idle"}
      disabled={quest === undefined}
      onPress={() => void write()}
    />
  );
}

/**
 * Staff mode's Write NFC tag (FR-312, FR-922): the quest, a name, the lock (on by default, permanent), and a tag held to
 * the phone. Nothing is stored before the server's answer.
 */
function WriteTags() {
  const { t } = useI18n();
  const { eventId } = useOperator();
  const { say, over } = useAnswer();
  const flow = useNfcWrite(say);
  const supported = useNfcSupported();
  const { page } = flow;
  const any = page.data?.kind === "page" && page.data.page.quests.length > 0;
  return (
    <Answered over={over}>
      <Screen
        title={t("operator.nfc.write")}
        back={`/operator/${eventId}/tools`}
        scroll
        pull={page}
        footer={any && supported === true ? <NextStep flow={flow} /> : undefined}
      >
        {supported === false ? (
          <StateView art="phone" title={t("operator.nfc.unsupported")} />
        ) : (
          <Tool read={page} art="phone">
            {({ quests, tags }) =>
              quests.length === 0 ? (
                <StateView art={questArt("scan_qr").icon} title={t("operator.nfc.noQuests")} />
              ) : (
                <>
                  <TagForm quests={quests} flow={flow} />
                  <LatestTags tags={tags} step={flow.step} />
                </>
              )
            }
          </Tool>
        )}
        <TagSheet flow={flow} />
      </Screen>
    </Answered>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function NfcWriteScreen() {
  const { eventId } = useOperator();
  return (
    <PracticeLocked title="operator.nfc.write" back={`/operator/${eventId}/tools`}>
      <WriteTags />
    </PracticeLocked>
  );
}
