"use client";

import { formatNumber, type Language } from "@questify/shared";
import { HoldsScope } from "#src/components/HeldNotice.tsx";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import { DeskDrawer } from "#src/components/rewards/DeskDrawer.tsx";
import { DeskRow } from "#src/components/rewards/DeskRow.tsx";
import { RewardDrawer } from "#src/components/rewards/RewardDrawer.tsx";
import { RewardRow } from "#src/components/rewards/RewardRow.tsx";
import { ShopDrawer } from "#src/components/rewards/ShopDrawer.tsx";
import { StockDrawer } from "#src/components/rewards/StockDrawer.tsx";
import { SponsorBadgesScope } from "#src/components/SponsorBadge.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readEconomy } from "#src/lib/analytics-reads.ts";
import { dateTime } from "#src/lib/clock.ts";
import { findsText } from "#src/lib/find-text.ts";
import { countedRewards } from "#src/lib/reward-form.ts";
import {
  readShelf,
  shelfParts,
  standingIn,
  takenByReward,
  type Shelf,
  type Taken,
} from "#src/lib/reward-shelf.ts";
import { deskIsSet, rewardNameIn, type RewardView, type ShopSettings } from "#src/lib/rewards.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** What is left of a reward moves with every player who redeems one, and with every one the desk hands over. */
const EVERY_MS = 30_000;

/** The drawers that are not about one reward, by their name in the address. */
const DESK = "desk";
const STOCK = "stock";
const SHOP = "shop";

/** When the shop closes, or since when it is closed. */
function useClosing(language: Language, shop: ShopSettings | undefined): string | undefined {
  const t = useTranslator(language);
  const zone = useEventZone();
  if (shop === undefined || shop.closesAt === null) {
    return undefined;
  }
  return t(shop.state === "closed" ? "office.shopClosed" : "office.shopCloses", {
    date: dateTime(new Date(shop.closesAt), zone, language),
  });
}

/** The page's name, when the shop closes, and what can be done with it. */
function Head({
  place,
  shop,
  closed,
  drawers: { add, edit },
}: Readonly<{
  place: Place;
  shop: ShopSettings | undefined;
  closed: boolean;
  drawers: Drawers;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const closing = useClosing(language, shop);
  return (
    <PageHeader
      title={t("rewards.title")}
      // The line keeps its place until the shop has been read.
      meta={shop === undefined ? <>&nbsp;</> : closing}
      actions={
        closed ? undefined : (
          <Button onClick={() => edit(SHOP)}>
            <Icon name="sliders" />
            {t("rewards.shop")}
          </Button>
        )
      }
      primary={
        closed ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("rewards.add")}
          </Button>
        )
      }
      menu={
        closed ? undefined : (
          <RowMenu
            language={language}
            title={t("rewards.title")}
            items={[explainItem(place, "rewards", t)]}
          />
        )
      }
    />
  );
}

type Drawers = ReturnType<typeof useDrawerAddress>;

type Shown = Readonly<{
  language: Language;
  shelf: Shelf;
  /** What became of the pieces players took, by reward. */
  taken: ReadonlyMap<string, Taken>;
  closed: boolean;
  drawers: Drawers;
  menuOf: (reward: RewardView) => MenuItems;
}>;

/** One part of the shelf; it has a name where there are two of them. */
function Part({
  title,
  count,
  under = false,
  rewards,
  language,
  shelf: { shop },
  taken,
  closed,
  drawers: { edit, editHref },
  menuOf,
}: Shown &
  Readonly<{
    title?: string;
    count?: string;
    /** It stands under a part whose rows all have a button. */
    under?: boolean;
    rewards: readonly RewardView[];
  }>) {
  const t = useTranslator(language);
  if (rewards.length === 0) {
    return null;
  }
  const room = under && rewards.every((reward) => standingIn(shop.state, reward) === "fine");
  const rows = rewards.map((reward) => (
    <RewardRow
      key={reward.id}
      language={language}
      reward={reward}
      standing={standingIn(shop.state, reward)}
      taken={taken.get(reward.id)}
      room={room}
      href={closed ? undefined : editHref(reward.id)}
      refill={closed ? undefined : () => edit(reward.kind === "digital" ? reward.id : STOCK)}
      menu={menuOf(reward)}
    />
  ));
  return title === undefined ? (
    <List label={t("rewards.title")}>{rows}</List>
  ) : (
    <PagePart title={title} count={count}>
      <List>{rows}</List>
    </PagePart>
  );
}

/** The rewards themselves: what runs out first, then the others in the order players see them. */
function Rewards(shown: Shown) {
  const {
    language,
    shelf: { shop, rewards },
    closed,
    drawers,
  } = shown;
  const t = useTranslator(language);
  const list = useListFilter();
  const found = rewards.filter(({ name }) => findsText(list.query, [name.ar, name.en]));
  const { short, others } = shelfParts(shop.state, found);
  return (
    <>
      <ListToolbar
        language={language}
        list={list}
        total={rewards.length}
        action={
          closed || countedRewards(rewards).length === 0 ? undefined : (
            <Button onClick={() => drawers.edit(STOCK)}>
              <Icon name="edit" />
              {t("studio.do.stock")}
            </Button>
          )
        }
      />
      {found.length === 0 ? <NoMatch language={language} list={list} /> : null}
      <Part
        {...shown}
        title={t("office.runningOut")}
        count={formatNumber(short.length, language)}
        rewards={short}
      />
      <Part
        {...shown}
        {...(short.length === 0 ? {} : { title: t("office.otherRewards"), under: true })}
        rewards={others}
      />
    </>
  );
}

/** The prize desk's line and the shelf under it; with nothing on the shelf, the way to the first reward. */
function ShelfView(shown: Shown) {
  const { language, shelf, closed, drawers } = shown;
  const t = useTranslator(language);
  const now = useNow();
  const empty = shelf.rewards.length === 0;
  return (
    <>
      {empty && closed ? null : (
        <DeskRow
          language={language}
          shelf={shelf}
          now={now}
          href={closed ? undefined : drawers.editHref(DESK)}
          open={closed ? undefined : () => drawers.edit(DESK)}
        />
      )}
      {empty ? (
        <StateView
          art="guide-chest"
          title={t("studio.empty.rewards")}
          action={
            closed ? undefined : (
              <Button onClick={drawers.add}>{t("studio.empty.rewards.action")}</Button>
            )
          }
        />
      ) : (
        <Rewards {...shown} />
      )}
    </>
  );
}

/** The one drawer the address names: the desk, the stock table, the shop's settings, or a reward. */
function OpenDrawer({
  place,
  shelf,
  opened,
  editing,
  menu,
  reread,
  close,
  done,
}: Readonly<{
  place: Place;
  shelf: Shelf;
  opened: RewardView | null;
  editing: string | null;
  menu: MenuItems;
  reread: () => void;
  close: () => void;
  done: (says: string) => void;
}>) {
  const { language } = place;
  const api = eventApi(place);
  const one = { language, api, close, done };
  switch (editing) {
    case DESK:
      return <DeskDrawer {...one} shop={shelf.shop} />;
    case STOCK:
      return <StockDrawer {...one} rewards={shelf.rewards} />;
    case SHOP:
      return <ShopDrawer {...one} place={place} shop={shelf.shop} reread={reread} />;
    default:
      return (
        <RewardDrawer
          key={String(editing)}
          {...place}
          reward={opened}
          deskSet={deskIsSet(shelf.shop.desk)}
          menu={menu}
          close={close}
          done={done}
        />
      );
  }
}

const NONE: readonly RewardView[] = [];

/** The drawers that are not about one reward; the stock table is one of them once something on the shelf is counted. */
const opensOther = (editing: string | null, rewards: readonly RewardView[]): boolean =>
  editing === DESK || editing === SHOP || (editing === STOCK && countedRewards(rewards).length > 0);

/** Whether the event is over for good: its shop can be read and no longer changed. */
const useArchived = (): boolean => useEventInfo()?.facts?.statusNow === "archived";

/** Which drawer the address opens over the shelf, and what follows its answer. A link to a reward that is gone closes. */
function useOpenDrawer(shelf: Shelf | undefined, closed: boolean) {
  const drawers = useDrawerAddress();
  const { editing, adding, close } = drawers;
  const { say } = useToast();
  const rewards = shelf === undefined ? NONE : shelf.rewards;
  const opened = useOpened(rewards, editing);
  const known = adding || opened !== null || opensOther(editing, rewards);
  const open = shelf !== undefined && !closed && known;
  const answered = useAnswered(open, close);
  useDropDeadLink(shelf !== undefined && editing !== null && !known, close);
  const done = (says: string) => (open ? answered({ says }) : say(says));
  return { drawers, opened, open, done };
}

/** The shelf as it was last read, its drawers, and what the menu of a reward holds. */
function useShelf(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const read = useEventRead(`${api}/rewards`, readShelf, api, EVERY_MS);
  const economy = useEventRead(`${api}/analytics/economy`, readEconomy, api, EVERY_MS);
  const shelf = read.state.kind === "ready" ? read.state.value : undefined;
  // Before the shop opens nobody has taken anything.
  const sells = shelf !== undefined && shelf.shop.state !== "not_open";
  const taken = takenByReward(
    sells && economy.state.kind === "ready" ? economy.state.value : undefined,
  );
  const closed = useArchived();
  const drawer = useOpenDrawer(shelf, closed);
  const { remove, dialog } = useRemoval(language, api, drawer.done);
  const menuOf = (reward: RewardView): MenuItems =>
    closed
      ? []
      : [
          {
            label: t("rewards.remove"),
            icon: "trash",
            danger: true,
            select: () =>
              remove({
                name: rewardNameIn(reward, language),
                title: t("office.removeReward"),
                body: t("rewards.removeConfirm"),
                action: t("rewards.remove"),
                path: `/rewards/${reward.id}`,
                says: t("office.rewardRemoved"),
              }),
          },
        ];
  return { read, shelf, taken, closed, ...drawer, dialog, menuOf };
}

function Shop(place: Place) {
  const { language } = place;
  const { read, shelf, taken, closed, drawers, opened, open, done, dialog, menuOf } =
    useShelf(place);
  return (
    <Stack>
      <Head place={place} shop={shelf?.shop} closed={closed} drawers={drawers} />
      <Awaited language={language} read={read}>
        {shelf === undefined ? null : (
          <ShelfView
            language={language}
            shelf={shelf}
            taken={taken}
            closed={closed}
            drawers={drawers}
            menuOf={menuOf}
          />
        )}
      </Awaited>
      {open && shelf !== undefined ? (
        <OpenDrawer
          place={place}
          shelf={shelf}
          opened={opened}
          editing={drawers.editing}
          menu={opened === null ? [] : menuOf(opened)}
          reread={() => void read.refresh()}
          close={drawers.close}
          done={done}
        />
      ) : null}
      {dialog}
    </Stack>
  );
}

/**
 * The rewards shop (T-201: FR-504, FR-505, FR-514, FR-516): the shelf with the pictures players see, what each costs, what
 * sells and what is left. The prize desk stands in one row over it. A reward, the stock of all of them, the desk and the
 * shop's settings each open in a drawer.
 */
export function RewardsPage(place: Place) {
  return (
    <SponsorBadgesScope {...place}>
      <HoldsScope {...place}>
        <Shop {...place} />
      </HoldsScope>
    </SponsorBadgesScope>
  );
}
