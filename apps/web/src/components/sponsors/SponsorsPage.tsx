"use client";

import {
  SPONSOR_TIERS,
  formatNumber,
  joinList,
  type SponsorTier,
  type TeamSponsor,
} from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { SponsorDrawer } from "#src/components/sponsors/SponsorDrawer.tsx";
import { TierList } from "#src/components/sponsors/TierList.tsx";
import {
  useEventSponsors,
  type EventSponsors,
} from "#src/components/sponsors/use-event-sponsors.ts";
import { useTierMoves } from "#src/components/sponsors/use-tier-moves.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { LISTED_NAMES, sponsorName, taggedLabels } from "#src/lib/sponsors.ts";
import { useOpening } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** The tier of a new sponsor when nobody chose one by its band. */
const USUAL: SponsorTier = "gold";

const tierOf = (asked: string | null): SponsorTier =>
  SPONSOR_TIERS.find((tier) => tier === asked) ?? USUAL;

/** The page's name, one more sponsor, and what the page is for behind its menu. */
function Head({ place, add }: Readonly<{ place: Place; add: (() => void) | undefined }>) {
  const { language } = place;
  const t = useTranslator(language);
  const title = t("sponsors.page.title");
  return (
    <PageHeader
      title={title}
      info={infoTip(t, "sponsors.page.intro")}
      primary={
        add === undefined ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("studio.empty.sponsors.action")}
          </Button>
        )
      }
      menu={
        add === undefined ? undefined : (
          <RowMenu language={language} title={title} items={[explainItem(place, "sponsors", t)]} />
        )
      }
    />
  );
}

/** What goes with a sponsor, by its names: whoever deletes one reads what loses its "Presented by". */
function useLosses(place: Place, { choices, unnamed }: Pick<EventSponsors, "choices" | "unnamed">) {
  const { language } = place;
  const t = useTranslator(language);
  return (sponsor: TeamSponsor): string => {
    const nameless = unnamed(sponsor);
    const names = [
      ...(nameless === 0
        ? []
        : [`${t("sponsors.tags.souvenirs")} (${formatNumber(nameless, language)})`]),
      ...taggedLabels(sponsor, choices),
    ];
    const items = joinList(names.slice(0, LISTED_NAMES), language);
    const rest = names.length - LISTED_NAMES;
    if (names.length === 0) {
      return t("sponsors.page.deleteBodyNone");
    }
    return t("sponsors.page.deleteBody", {
      items:
        rest <= 0
          ? items
          : t("sponsors.page.deleteMore", { items, count: formatNumber(rest, language) }),
    });
  };
}

/** Which sponsor the address opens, or a new one and the tier whose band was pressed. Nothing of an archived event. */
function useOpenSponsor({ needs, sponsors, changes }: EventSponsors) {
  const address = useOpening(["edit", "new"]);
  const asked = address.read("new");
  const named = address.read("edit");
  const opened = useOpened(changes ? sponsors : [], named);
  const open = changes && (asked ?? opened) !== null;
  const dead = !open && (asked ?? named) !== null;
  useDropDeadLink(needs.state.kind === "ready" && dead, address.close);
  const ways = {
    add: (tier: SponsorTier) => address.open({ new: tier }),
    hrefOf: ({ id }: TeamSponsor): string | undefined => address.href({ edit: id }),
  };
  return {
    open,
    opened,
    tier: tierOf(asked),
    close: address.close,
    ...(changes ? ways : { add: undefined, hrefOf: () => undefined }),
  };
}

/** What follows the answer of an open sponsor, and what can be done with each. */
function useSponsorActions(
  place: Place,
  { api, choices, unnamed, changes, refresh }: EventSponsors,
  { open, close }: ReturnType<typeof useOpenSponsor>,
) {
  const { language } = place;
  const t = useTranslator(language);
  const { say } = useToast();
  const answered = useAnswered(open, close);
  const done = (says: string) => {
    // Whoever opens it again at once finds what was just saved.
    void refresh();
    if (open) {
      answered({ says, settled: true });
    } else {
      say(says);
    }
  };
  const { remove, dialog } = useRemoval(language, api, done);
  const losses = useLosses(place, { choices, unnamed });
  const menuOf = (sponsor: TeamSponsor): MenuItems => [
    changes && {
      label: t("studio.row.delete"),
      icon: "trash",
      danger: true,
      select: () =>
        remove({
          name: sponsorName(sponsor, language),
          title: t("sponsors.page.deleteTitle"),
          body: losses(sponsor),
          action: t("studio.row.delete"),
          path: `/sponsors/${sponsor.id}`,
          says: t("studio.toast.deleted"),
        }),
    },
  ];
  return { done, menuOf, dialog };
}

/** The event has none yet: a picture, and the way to the first one. */
function NoSponsors({
  language,
  add,
}: Readonly<{ language: Place["language"]; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="guide-point"
      title={t("studio.empty.sponsors")}
      action={<FirstAction onClick={add}>{t("studio.empty.sponsors.action")}</FirstAction>}
    />
  );
}

/**
 * The event's sponsors (T-507, OD-37): under their tiers, each with its logo and what it presents. One opens in a drawer
 * with its page in the app beside it, and is carried to another tier by hand.
 */
export function SponsorsPage(place: Place) {
  const { language } = place;
  const here = useEventSponsors(place);
  const { api, needs, sponsors, choices, refresh } = here;
  const shown = useOpenSponsor(here);
  const { add, opened } = shown;
  const { done, menuOf, dialog } = useSponsorActions(place, here, shown);
  const moves = useTierMoves({ language, api, sponsors, refresh });
  const addUsual = add && (() => add(USUAL));
  const parts = { here, current: opened && opened.id, hrefOf: shown.hrefOf, menuOf, add };
  return (
    <Stack>
      <Head place={place} add={addUsual} />
      <Awaited language={language} read={needs}>
        {sponsors.length === 0 ? (
          <NoSponsors language={language} add={addUsual} />
        ) : (
          <TierList language={language} sponsors={sponsors} moves={moves} parts={parts} />
        )}
        {shown.open ? (
          <SponsorDrawer
            key={opened?.id ?? "new"}
            {...place}
            sponsor={opened}
            tier={shown.tier}
            sponsors={sponsors}
            choices={choices}
            menu={opened === null ? [] : menuOf(opened)}
            close={shown.close}
            done={done}
          />
        ) : null}
      </Awaited>
      {dialog}
      {moves.dialog}
    </Stack>
  );
}
