import { TICKET_TEXT_MAX } from "@questify/shared";
import { router } from "expo-router";
import { useContext } from "react";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm, Button, Field } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { SENDING_OFF_LINES, type SendingOff } from "#src/event/help.ts";
import type { MyEvent } from "#src/event/launch.ts";
import { LongField } from "#src/event/LongField.tsx";
import { PhotoField, PhotosOn } from "#src/event/PhotoField.tsx";
import { cardNeedsEvent, type Way } from "#src/help/center.ts";
import {
  askBodyOf,
  deviceNoteOf,
  placeholderKey,
  questLineOf,
  type AskBody,
  type CenterInitial,
  type CenterSending,
} from "#src/help/ticket-form.ts";
import { useAsk, type Ask } from "#src/help/use-ask.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import type { Read } from "#src/questify/use-read.ts";

/** One "@" and the longest name there is. */
const NAME_MAX = 31;

/** What is written: a report's name, the words, and a photo where the event's team can get one. */
function Fields({
  way,
  ask,
  questTitle,
}: Readonly<{ way: Way; ask: Ask; questTitle: string | null }>) {
  const { t } = useI18n();
  const photosOn = useContext(PhotosOn);
  const quest = questLineOf(questTitle, way.kind);
  const device = deviceNoteOf(way.kind, ask.facts);
  return (
    <>
      {quest === null ? null : <AppText muted>{t("help.aboutQuest", { quest })}</AppText>}
      {way.kind === "report_player" ? (
        <>
          <Field
            label={t("help.report.username")}
            value={ask.username}
            editable={!ask.busy}
            onChangeText={(value) => ask.setUsername(value.slice(0, NAME_MAX))}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <AppText muted>{t("help.report.anonymous")}</AppText>
        </>
      ) : null}
      <LongField
        label={t(placeholderKey(way.kind))}
        info={t(cardNeedsEvent(way.card) ? "help.private.event" : "help.private.questify")}
        value={ask.text}
        max={TICKET_TEXT_MAX}
        disabled={ask.busy}
        onChange={ask.setText}
      />
      {device === null ? null : (
        <AppText muted>{t("help.device.sentWith", { facts: device })}</AppText>
      )}
      {photosOn && way.card === "event" ? (
        <>
          <AppText variant="label">{t("photo.add")}</AppText>
          <PhotoField state={ask.photos} disabled={ask.busy} />
        </>
      ) : null}
    </>
  );
}

/** Why the last try did not get through, and the button that sends. */
function Send({ ask }: Readonly<{ ask: Ask }>) {
  const { t } = useI18n();
  const send = ask.bare ? "help.device.sendFeedback" : "help.send";
  return (
    <>
      {ask.wrong === null ? null : <Alarm text={ask.wrong} />}
      <Button
        label={t(ask.retrying && !ask.bare ? "common.retry" : send)}
        busy={ask.busy}
        disabled={!ask.ready}
        onPress={() => void ask.go()}
      />
    </>
  );
}

/** Outside an event, a request to its team asks which one: the way goes on inside that event. */
function EventPicker({
  events,
  onPick,
}: Readonly<{ events: Read<readonly MyEvent[]>; onPick: (eventId: string) => void }>) {
  const { t, language } = useI18n();
  const explore = { label: t("nav.explore"), onPress: () => router.push("/explore") };
  return (
    <Loaded read={events} size="section" outline={<ListSkeleton rows={2} tall={64} />}>
      {(all) => {
        const active = all.filter((event) => event.status === "active");
        if (active.length === 0)
          return (
            <StateView size="section" pose="search" title={t("help.needEvent")} action={explore} />
          );
        return (
          <>
            <AppText variant="label">{t("help.pickEvent")}</AppText>
            <Rows>
              {active.map(({ id, name }) => (
                <Row key={id} title={textIn(name, language)} onPress={() => onPick(id)} />
              ))}
            </Rows>
          </>
        );
      }}
    </Loaded>
  );
}

type AskProps = Readonly<{
  way: Way;
  visible: boolean;
  onClose: () => void;
  event: CenterSending | null;
  events: Read<readonly MyEvent[]> | undefined;
  initial: CenterInitial | undefined;
  onPick: (eventId: string) => void;
  onSent: () => void;
  onOff: (why: SendingOff) => void;
}>;

/** What the sheet holds: that it arrived, the form, or what stands in its place. */
function Inside({
  way,
  ask,
  body,
  events,
  onPick,
}: Pick<AskProps, "way" | "events" | "onPick"> & Readonly<{ ask: Ask; body: AskBody }>) {
  const { t } = useI18n();
  const said = { alert: true, size: "section" } as const;
  if (ask.sent) {
    const to = cardNeedsEvent(way.card) ? "help.sent" : "help.sentQuestify";
    return <StateView {...said} art={IDEA_ART.done} title={t(to)} />;
  }
  if (body.kind === "form") return <Fields way={way} ask={ask} questTitle={body.questTitle} />;
  if (body.kind === "off")
    return <StateView {...said} art={IDEA_ART.shut} title={t(SENDING_OFF_LINES[body.why])} />;
  if (body.kind === "picker" && events !== undefined)
    return <EventPicker events={events} onPick={onPick} />;
  return <ListSkeleton rows={2} tall={64} />;
}

const NOWHERE = { eventId: null, questId: null };

/**
 * One way to ask, opened: the form, or what stands in its place. What was written stays when the sheet is closed by
 * mistake; once it has arrived the sheet says so and the next one starts empty.
 */
export function AskSheet({ way, visible, onClose, event, events, initial, ...on }: AskProps) {
  const { t } = useI18n();
  const body = askBodyOf(way.card, event, initial);
  const writes = body.kind === "form";
  const ask = useAsk(way, writes ? body : NOWHERE, { sent: on.onSent, off: on.onOff });
  const close = () => {
    ask.again();
    onClose();
  };
  const send = writes ? <Send ask={ask} /> : undefined;
  return (
    <Sheet
      visible={visible}
      title={t(way.title)}
      onClose={close}
      busy={ask.busy}
      footer={ask.sent ? <Button label={t("common.close")} onPress={close} /> : send}
    >
      <Inside way={way} ask={ask} body={body} events={events} onPick={on.onPick} />
    </Sheet>
  );
}
