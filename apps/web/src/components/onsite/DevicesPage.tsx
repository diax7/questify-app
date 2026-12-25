"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useId, useState } from "react";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { DevicePages } from "#src/components/onsite/DevicePages.tsx";
import { DeviceDrawer, DeviceRow } from "#src/components/onsite/DeviceRow.tsx";
import styles from "#src/components/onsite/onsite.module.css";
import { PairDrawer } from "#src/components/onsite/PairDrawer.tsx";
import { useUnpair } from "#src/components/onsite/use-unpair.tsx";
import { Awaited, type Needed } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { deviceKindKey, type DeviceKind } from "#src/lib/device.ts";
import { devicesOf, type DeviceLine } from "#src/lib/devices.ts";
import { findsText } from "#src/lib/find-text.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, SEARCH_FROM, useListFilter } from "#src/ui/ListToolbar.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** So a screen that was just paired, and one that went silent, show by themselves. */
const EVERY_MS = 15_000;

const KINDS: readonly DeviceKind[] = ["station", "kiosk", "screen"];

type MenuOf = (line: DeviceLine) => MenuItems;

/** What pairs one more; left out once the event is over, when nothing can be paired any more. */
type Pair = (() => void) | undefined;

type Lines = Readonly<{ language: Language; lines: readonly DeviceLine[]; menuOf: MenuOf }>;

/** The page's name, its one action, and what ends many devices at once. */
function Head({
  language,
  lines,
  pair,
  unpair,
}: Readonly<{
  language: Language;
  lines: readonly DeviceLine[];
  pair: Pair;
  unpair: ReturnType<typeof useUnpair>;
}>) {
  const t = useTranslator(language);
  const active = lines.filter(({ status }) => status === "active");
  const items: MenuItems = [
    active.some(({ kind }) => kind === "screen") && {
      label: t("devices.revokeScreens"),
      icon: "screen",
      danger: true,
      select: () => unpair.many("screens"),
    },
    active.length > 0 && {
      label: t("devices.revokeAll"),
      icon: "blocked",
      danger: true,
      select: () => unpair.many("all"),
    },
  ];
  return (
    <PageHeader
      title={t("devices.title")}
      info={infoTip(t, "devices.intro")}
      primary={
        pair === undefined ? undefined : (
          <Button variant="primary" onClick={pair}>
            <Icon name="plus" />
            {t("devices.pair")}
          </Button>
        )
      }
      menu={<RowMenu language={language} items={items} />}
    />
  );
}

/** The rows of these devices; each opens its drawer. */
function Rows({ language, lines, menuOf }: Lines) {
  const { editHref } = useDrawerAddress();
  return lines.map((line) => (
    <DeviceRow
      key={line.id}
      language={language}
      line={line}
      href={editHref(line.id)}
      menu={menuOf(line)}
    />
  ));
}

/** The devices the event has, with a search and their kinds once there are many. */
function Paired({ language, lines, menuOf }: Lines) {
  const t = useTranslator(language);
  const filter = useListFilter();
  const found = lines.filter(({ label, quest }) =>
    findsText(filter.query, [label, quest?.ar ?? "", quest?.en ?? ""]),
  );
  const shown = found.filter(({ kind }) => filter.show === "all" || kind === filter.show);
  const chips = [
    { key: "all", label: t("studio.list.all"), count: found.length },
    ...KINDS.map((kind) => ({
      key: kind,
      label: t(deviceKindKey(kind)),
      count: found.filter((line) => line.kind === kind).length,
    })),
  ];
  return (
    <PagePart title={t("liveOps.paired")} count={formatNumber(lines.length, language)}>
      <ListToolbar
        language={language}
        list={filter}
        total={lines.length}
        filters={lines.length >= SEARCH_FROM || filter.active ? chips : []}
      />
      {shown.length === 0 ? (
        <NoMatch language={language} list={filter} />
      ) : (
        <List>
          <Rows language={language} lines={shown} menuOf={menuOf} />
        </List>
      )}
    </PagePart>
  );
}

/** Those that are not paired any more: one line, which opens to them. */
function Unpaired({ language, lines, menuOf }: Lines) {
  const t = useTranslator(language);
  const id = useId();
  const [opened, setOpened] = useState(false);
  const name = t("liveOps.unpaired");
  return (
    <List>
      <ListRow
        language={language}
        icon="blocked"
        title={`${name} ${formatNumber(lines.length, language)}`}
        opens={{ id, opened, toggle: () => setOpened(!opened) }}
        tight
      />
      {opened ? (
        <li id={id} className={styles.unfolded}>
          <List flat label={name}>
            <Rows language={language} lines={lines} menuOf={menuOf} />
          </List>
        </li>
      ) : null}
    </List>
  );
}

/** Nothing is paired: not yet, or, when there were some `earlier`, not any more. */
function NoDevices({
  language,
  earlier,
  pair,
}: Readonly<{ language: Language; earlier: boolean; pair: Pair }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="op-dial"
      title={t(earlier ? "liveOps.nonePaired" : "studio.empty.devices")}
      action={
        pair === undefined ? undefined : (
          <Button onClick={pair}>{t("studio.empty.devices.action")}</Button>
        )
      }
    />
  );
}

/**
 * What the evening needs first: the paired devices, those that are gone as one line, then the pages a further one opens.
 * While nothing is paired those pages are what there is to do, so they stand first, and large.
 */
function Devices({ read, pair, lines, ...rest }: Lines & Readonly<{ read: Needed; pair: Pair }>) {
  const { language } = rest;
  const paired = lines.filter(({ status }) => status !== "revoked");
  const gone = lines.filter(({ status }) => status === "revoked");
  const none = read.state.kind === "ready" && paired.length === 0;
  const pages =
    pair === undefined || read.state.kind === "loading" ? null : (
      <DevicePages language={language} short={!none} />
    );
  return (
    <>
      {none ? pages : null}
      <Awaited language={language} read={read}>
        {none ? (
          <NoDevices language={language} earlier={gone.length > 0} pair={pair} />
        ) : (
          <Paired lines={paired} {...rest} />
        )}
        {gone.length === 0 ? null : <Unpaired lines={gone} {...rest} />}
      </Awaited>
      {none ? null : pages}
    </>
  );
}

/** The devices as they stand, the one the address opens, and whether one more can be paired. */
function useDevices(api: string) {
  const over = useStage().stage === "over";
  const { editing, adding, add, close } = useDrawerAddress();
  const read = useEventRead(`${api}/devices`, devicesOf, api, EVERY_MS);
  const lines = read.state.kind === "ready" ? read.state.value : null;
  const opened = useOpened(lines ?? [], editing);
  useDropDeadLink(lines !== null && editing !== null && opened === null, close);
  return {
    read,
    lines: lines ?? [],
    opened,
    pairing: adding && !over,
    pair: over ? undefined : add,
    close,
  };
}

/**
 * The event's stations, kiosks and big screens (T-309, FR-1713): those that are paired and whether they are still there,
 * the page each kind of them opens, and pairing one more by the code it shows. Editors can do all of it too.
 */
export function DevicesPage(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const { read, lines, opened, pairing, pair, close } = useDevices(api);
  const answered = useAnswered(opened !== null || pairing, close);
  const done = (says: string) => answered({ says });
  const unpair = useUnpair({ language, api, done });
  const menuOf: MenuOf = (line) => [
    line.status !== "revoked" && {
      label: t("devices.revoke"),
      icon: "blocked",
      danger: true,
      select: () => unpair.one(line),
    },
  ];
  return (
    <Stack>
      <Head language={language} lines={lines} pair={pair} unpair={unpair} />
      <Devices language={language} read={read} lines={lines} menuOf={menuOf} pair={pair} />
      {opened === null ? null : (
        <DeviceDrawer
          key={opened.id}
          language={language}
          line={opened}
          menu={menuOf(opened)}
          busy={unpair.busy}
          close={close}
        />
      )}
      {pairing ? (
        <PairDrawer
          language={language}
          api={api}
          questsPage={`${eventPages(place)}/quests`}
          close={close}
          done={done}
        />
      ) : null}
      {unpair.dialog}
    </Stack>
  );
}
