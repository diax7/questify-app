import type { BannerSlide } from "@questify/shared";
import { useCallback, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AddEmailCard } from "#src/account/AddEmailCard.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { BannerSlider } from "#src/event/BannerBlock.tsx";
import type { TapOutcome } from "#src/event/home-content.ts";
import { useOpenLink } from "#src/event/HomeBlocks.tsx";
import { CodeRow } from "#src/home/CodeRow.tsx";
import { bannerOutcome, type HomePart } from "#src/home/home-layout.ts";
import { Invitations } from "#src/home/Invitations.tsx";
import { MyEvents } from "#src/home/MyEvents.tsx";
import { NextReward } from "#src/home/NextReward.tsx";
import { PlatformNotices } from "#src/home/PlatformNotices.tsx";
import { TodayStrip } from "#src/home/TodayStrip.tsx";
import type { HomeData } from "#src/home/use-home.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { OperatorEvents } from "#src/operator/OperatorEvents.tsx";

/** The banner of Questify home: text slides whose tap opens nothing or a web link, after the player agrees. */
function QuestifyBanner({ slides }: Readonly<{ slides: readonly BannerSlide[] }>) {
  const openLink = useOpenLink();
  const open = useCallback(
    (outcome: TapOutcome) => {
      if (outcome.kind === "link") openLink(outcome);
    },
    [openLink],
  );
  return <BannerSlider slides={slides} outcomeOf={bannerOutcome} open={open} />;
}

/** The invitation to add an email knows by itself whether it is its one time: it gets its air once it is there. */
function EmailPlace() {
  const [there, setThere] = useState(false);
  return (
    <View style={there ? s.block : undefined}>
      <View onLayout={({ nativeEvent }) => setThere(nativeEvent.layout.height > 0)}>
        <AddEmailCard />
      </View>
    </View>
  );
}

type BlockProps = Readonly<{
  part: HomePart;
  banner: readonly BannerSlide[];
  home: HomeData;
}>;

/** What each block of the platform's order is here. */
const BLOCKS: Readonly<
  Record<Extract<HomePart, { kind: "block" }>["block"], (props: BlockProps) => ReactNode>
> = {
  banner: ({ banner }) => <QuestifyBanner slides={banner} />,
  notices: () => <PlatformNotices only="news" />,
  code: () => <CodeRow />,
  account: () => <EmailPlace />,
  operator: ({ home }) => <OperatorEvents events={home.operator} />,
  invitations: ({ home }) => <Invitations invitations={home.invitations} />,
  events: ({ home }) => <MyEvents events={home.others} clock={home.clock} />,
  quests: () => <NextReward />,
};

/** The blocks that bring words of their own on the ground of the page; every other one is a light card on it. */
const ON_GROUND = new Set<string>(["events", "today"]);

/**
 * One part of Questify home (T-713, FR-1838), as it arrives. The platform decides which are drawn and in what order, and
 * `shownParts` leaves out the ones with nothing to show.
 */
export function HomeBlock({ index, ...props }: BlockProps & Readonly<{ index: number }>) {
  const { part, home } = props;
  const name = part.kind === "today" ? "today" : part.block;
  const inside =
    part.kind === "today" ? (
      <TodayStrip tiles={part.tiles} daily={home.daily} />
    ) : (
      BLOCKS[part.block](props)
    );
  return (
    <Enter index={index} style={name === "account" ? undefined : s.block}>
      {ON_GROUND.has(name) ? inside : <OnTone tone="paper">{inside}</OnTone>}
    </Enter>
  );
}

const s = StyleSheet.create({
  // A part brings its own air, so one that is not there leaves none.
  block: { marginTop: 18 },
});
