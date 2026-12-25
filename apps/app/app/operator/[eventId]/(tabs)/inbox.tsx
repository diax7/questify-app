import { joinList } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { HELP_ART, questArt } from "#src/art/meaning.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { kindLabel } from "#src/help/center.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ageWords } from "#src/operator/age.ts";
import type { InboxItem } from "#src/operator/inbox.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { PracticeLocked } from "#src/operator/Practice.tsx";
import { useInbox } from "#src/operator/use-inbox.ts";
import { written } from "#src/operator/written.ts";

/** The words of a row: an answer goes by its quest, a request by what the person wrote. */
function useRowWords({ kind, questTitle, username, preview, ticketKind, createdAt }: InboxItem) {
  const { t, language } = useI18n();
  const quest = questTitle === null ? "" : textIn(questTitle, language);
  const who = username === null ? t("submissions.deletedPlayer") : isolatedLtr(`@${username}`);
  const waits = ageWords(createdAt, t, language);
  if (kind === "submission")
    return { what: t("operator.inbox.submission"), title: quest, note: who, waits };
  return {
    what: t(kindLabel(ticketKind ?? "question")),
    title: preview === null ? t("submissions.erased") : written(preview),
    note: quest === "" ? who : `${who} · ${isolatedName(quest)}`,
    waits,
  };
}

/** One thing that waits: what kind it is, what it is about, who sent it and how long ago (FR-927). */
function InboxRow({ item }: Readonly<{ item: InboxItem }>) {
  const { t, language } = useI18n();
  const { eventId } = useOperator();
  const { what, title, note, waits } = useRowWords(item);
  const { id, kind, ticketKind, marked } = item;
  const photo = item.hasPhoto === true;
  const art =
    kind === "submission" ? questArt("submission").icon : HELP_ART[ticketKind ?? "question"];
  const tags = [...(photo ? [t("crew.photo")] : []), ...(marked ? [t("tickets.marked")] : [])];
  const spoken = [what, title, note, ...tags, waits].filter((word) => word !== "");
  return (
    <Row
      art={art}
      title={title}
      note={note}
      label={joinList(spoken, language)}
      facts={
        tags.length === 0 ? null : (
          <View style={s.tags}>
            {photo ? <Tag icon="image-outline" label={t("crew.photo")} /> : null}
            {marked ? <Tag tone="bad" label={t("tickets.marked")} /> : null}
          </View>
        )
      }
      end={
        <AppText variant="label" muted style={s.age}>
          {waits}
        </AppText>
      }
      onPress={() =>
        router.navigate(
          kind === "submission"
            ? `/operator/${eventId}/review?first=${id}`
            : `/operator/${eventId}/ticket/${id}`,
        )
      }
    />
  );
}

/** Staff mode's Inbox (FR-927, T-310): answers to review and requests for help as one list, oldest first. */
function Inbox() {
  const { t } = useI18n();
  const { event } = useOperator();
  const inbox = useInbox();
  return (
    <Screen
      title={t("operator.inbox")}
      strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
      scroll
      pull={inbox}
    >
      <Loaded read={inbox} rows={5}>
        {({ off, items, more }) =>
          items.length === 0 ? (
            off ? (
              <StateView art="op-inbox" title={t("operator.inbox.off")} />
            ) : (
              <StateView pose="coffee" title={t("operator.inbox.empty")} />
            )
          ) : (
            <>
              <Rows>
                {items.map((item) => (
                  <InboxRow key={`${item.kind}-${item.id}`} item={item} />
                ))}
              </Rows>
              {more ? (
                <Button
                  kind="quiet"
                  label={t("operator.inbox.more")}
                  busy={inbox.retrying}
                  onPress={inbox.readMore}
                />
              ) : null}
            </>
          )
        }
      </Loaded>
    </Screen>
  );
}

/** Locked while practice mode is on (ADR-250): this tool writes real records. */
export default function InboxTab() {
  return (
    <PracticeLocked title="operator.inbox">
      <Inbox />
    </PracticeLocked>
  );
}

const s = StyleSheet.create({
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  age: { fontSize: 14, lineHeight: 21 },
});
