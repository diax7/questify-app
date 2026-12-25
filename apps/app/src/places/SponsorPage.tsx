import { formatNumber, tierKey, type MemberSponsor } from "@questify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { TAB_ART } from "#src/art/meaning.ts";
import { Painted } from "#src/art/Painted.tsx";
import { Amount } from "#src/components/Amount.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row } from "#src/components/Row.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { SponsorBanner, SponsorSign } from "#src/event/PresentedBy.tsx";
import type { ShopReward } from "#src/event/shop-api.ts";
import { leaveFor } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { BoardOutline, BoardPage, Hung, Lines, Notice } from "#src/places/Board.tsx";
import { QuestCard, QuestLine } from "#src/places/SpotCard.tsx";
import type { SpotQuest } from "#src/places/spots.ts";
import { useSponsor, type SponsorPageData } from "#src/places/use-sponsor.ts";
import { ReportButton } from "#src/questify/ReportButton.tsx";
import { PrizePicture } from "#src/souk/PrizePicture.tsx";
import { Strip } from "#src/souk/Strip.tsx";

const CLOTH = 40;
const COUNTER = 30;

/** The sponsor's stall in the souk: the cloth over it, its sign in the light, and the counter. */
function Stall({ sponsor }: Readonly<{ sponsor: MemberSponsor }>) {
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  return (
    <Enter>
      <View
        onLayout={({ nativeEvent }) => setWidth(Math.ceil(nativeEvent.layout.width))}
        style={s.stall}
      >
        <Painted name="light-lantern" style={s.light} />
        <View style={s.sign}>
          <SponsorSign sponsor={sponsor} />
          <View style={s.tier}>
            <View style={s.paper}>
              <Tag raised tone="hot" label={t(tierKey(sponsor.tier))} />
            </View>
          </View>
        </View>
        <Strip art="souk-shelf" width={width} height={COUNTER} />
        <Strip whole art="souk-awning" width={width} height={CLOTH} style={s.cloth} />
      </View>
    </Enter>
  );
}

/** Where its booth stands; a tap shows it on the event's map when a pin says so. */
function BoothLine({
  sponsor,
  place,
  eventId,
}: Readonly<{
  sponsor: MemberSponsor;
  place: ReturnType<SponsorPageData["boothOf"]>;
  eventId: string;
}>) {
  const { t } = useI18n();
  const { booth } = sponsor;
  const title = booth === null ? t("nav.map") : t("sponsors.boothLine", { booth });
  return (
    <Row
      whole
      icon="storefront-outline"
      title={title}
      onPress={
        place === null
          ? undefined
          : () =>
              router.push({
                pathname: "/event/[eventId]/maps",
                params: { eventId, ...place },
              })
      }
    />
  );
}

/** What it presents: one quest with its button, several as lines. */
function Quests({ quests, eventId }: Readonly<{ quests: readonly SpotQuest[]; eventId: string }>) {
  const { t } = useI18n();
  const [only, ...more] = quests;
  if (only === undefined) return null;
  if (more.length === 0)
    return (
      <Notice at={2}>
        <View style={s.one}>
          <QuestCard quest={only} eventId={eventId} open={leaveFor} />
        </View>
      </Notice>
    );
  return (
    <Notice at={2} title={t("nav.quests")}>
      <Lines>
        {quests.map((quest) => (
          <QuestLine key={quest.id} quest={quest} eventId={eventId} open={leaveFor} />
        ))}
      </Lines>
    </Notice>
  );
}

/** The rewards it gives, each with its price; they are taken in the shop. */
function Rewards({
  rewards,
  eventId,
}: Readonly<{ rewards: readonly ShopReward[]; eventId: string }>) {
  const { t, language } = useI18n();
  if (rewards.length === 0) return null;
  return (
    <Notice at={3} title={t("nav.rewards")}>
      <Lines>
        {rewards.map((reward) => (
          <Row
            key={reward.id}
            lead={
              <View style={s.prize}>
                <PrizePicture eventId={eventId} prize={reward} width={44} height={44} />
              </View>
            }
            title={textIn(reward.name, language)}
            facts={
              <Amount
                amount={formatNumber(reward.price, language)}
                form="compact"
                variant="label"
              />
            }
            onPress={() => leaveFor("rewards", eventId, reward.id)}
          />
        ))}
      </Lines>
    </Notice>
  );
}

/** A sponsor that presents nothing yet. */
function Nothing({ eventId }: Readonly<{ eventId: string }>) {
  const { t } = useI18n();
  return (
    <StateView
      size="section"
      art={TAB_ART.quests}
      title={t("sponsors.screen.empty")}
      action={{ label: t("nav.quests"), onPress: () => leaveFor("quests", eventId) }}
    />
  );
}

function Present({
  sponsor,
  data: { quests, rewards, boothOf },
  eventId,
}: Readonly<{ sponsor: MemberSponsor; data: SponsorPageData; eventId: string }>) {
  const place = boothOf(sponsor);
  const { banner, booth } = sponsor;
  return (
    <>
      <Stall sponsor={sponsor} />
      {banner === undefined || banner === null ? null : (
        <Hung at={1} style={s.print}>
          <SponsorBanner sponsor={sponsor} />
        </Hung>
      )}
      {booth === null && place === null ? null : (
        <Notice at={1}>
          <BoothLine sponsor={sponsor} place={place} eventId={eventId} />
        </Notice>
      )}
      <Loaded read={quests} size="section" outline={<BoardOutline heights={[150]} />}>
        {(all) =>
          all.length > 0 ? (
            <Quests quests={all} eventId={eventId} />
          ) : (
            <Loaded read={rewards} size="section" outline={<BoardOutline heights={[150]} />}>
              {(given) => (given.length === 0 ? <Nothing eventId={eventId} /> : null)}
            </Loaded>
          )
        }
      </Loaded>
      <Rewards rewards={rewards.data ?? []} eventId={eventId} />
      <ReportButton subject={{ kind: "sponsor", targetId: sponsor.id }} />
    </>
  );
}

/** A sponsor's own page (FR-1307), opened from Home: its stall, where to find it, and what it presents. */
export function SponsorPage() {
  const { t, language } = useI18n();
  const { eventId } = useEvent();
  const { sponsor: sponsorId = "" } = useLocalSearchParams<{ sponsor: string }>();
  const data = useSponsor(eventId, sponsorId);
  const { sponsor, pull } = data;
  const known = sponsor.data?.is ?? null;
  return (
    <BoardPage title={known === null ? "" : textIn(known.name, language)} pull={pull}>
      <Loaded read={sponsor} outline={<BoardOutline heights={[210, 76, 190]} />}>
        {({ is }) =>
          is === null ? (
            <StateView
              pose="lost"
              title={t("places.sponsorGone")}
              action={{
                label: t("nav.quests"),
                onPress: () => leaveFor("quests", eventId),
              }}
            />
          ) : (
            <Present sponsor={is} data={data} eventId={eventId} />
          )
        }
      </Loaded>
    </BoardPage>
  );
}

const s = StyleSheet.create({
  stall: {
    overflow: "hidden",
    borderRadius: 8,
    backgroundColor: "#24160C",
    boxShadow: "0 12px 26px #1A0D058C, 0 2px 5px #1A0D0566",
  },
  light: {
    position: "absolute",
    top: -60,
    start: "-10%",
    width: "120%",
    height: 380,
    opacity: 0.55,
  },
  sign: {
    width: "76%",
    maxWidth: 320,
    alignSelf: "center",
    marginTop: CLOTH + 20,
    marginBottom: 26,
  },
  // On the middle of the frame's lower edge, which is 4 wide, however high the letters make it.
  tier: {
    position: "absolute",
    bottom: 2,
    start: 0,
    end: 0,
    height: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  // Paper that nothing shines through: the frame ends at it.
  paper: { flexShrink: 0, borderRadius: 13, backgroundColor: "#FFF9EF" },
  cloth: { position: "absolute", top: 0, start: 0 },
  print: {
    padding: 6,
    borderRadius: 3,
    backgroundColor: "#FFFBF1",
    boxShadow: "0 10px 22px #1A0D0573, 0 2px 4px #1A0D0559",
  },
  one: { gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  prize: { borderRadius: 10, overflow: "hidden" },
});
