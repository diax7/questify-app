"use client";

import { formatEventTime, formatNumber, type Language } from "@questify/shared";
import { DevicePicture } from "#src/components/onsite/DevicePicture.tsx";
import styles from "#src/components/onsite/onsite.module.css";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { agoText, minutesSince } from "#src/lib/ago.ts";
import { dayTime } from "#src/lib/clock.ts";
import { deviceKindKey } from "#src/lib/device.ts";
import { isSilent, statusOf, type DeviceLine } from "#src/lib/devices.ts";
import { textFor } from "#src/lib/quests.ts";
import { staffShown } from "#src/lib/support-label.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { BulletList } from "#src/ui/Section.tsx";

const CHIP = {
  waiting: { tone: "info", word: "devices.status.waiting" },
  paused: { tone: "warning", word: "devices.status.paused" },
  ended: { tone: "neutral", word: "devices.status.ended" },
  revoked: { tone: "neutral", word: "devices.status.revoked" },
} as const;

type About = Readonly<{ language: Language; line: DeviceLine }>;

/** Where a device stands. One that works gets no chip: that is as usual. */
export function Standing({ language, line }: About) {
  const t = useTranslator(language);
  const status = statusOf(line);
  return status === "active" ? null : (
    <Badge tone={CHIP[status].tone}>{t(CHIP[status].word)}</Badge>
  );
}

/**
 * How long ago the device was last heard from; the moment itself is its tooltip. While the event is live, a paired one
 * that went silent warns.
 */
export function LastSeen({ language, line }: About) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const now = useNow() ?? Date.now();
  const silent = useStage().stage === "live" && isSilent(line, now);
  const at = new Date(line.lastSeenAt);
  const seen = (
    <time dateTime={line.lastSeenAt} title={formatEventTime(at, zone, language)}>
      {silent
        ? t("liveOps.silentSince", { time: dayTime(at, now, zone, language) })
        : t("devices.lastSeen", { time: agoText(minutesSince(line.lastSeenAt, now), language) })}
    </time>
  );
  return silent ? (
    <Badge tone="warning">{seen}</Badge>
  ) : (
    <span className={styles.seen}>{seen}</span>
  );
}

/** What stands on a device: its kind, its quest, and what a kiosk scanned today. */
function useOnIt({ language, line }: About) {
  const t = useTranslator(language);
  return {
    kind: t(deviceKindKey(line.kind)),
    quest: line.quest === null ? null : textFor(line.quest, language),
    scans:
      line.scans === null
        ? null
        : t("devices.scans", { count: formatNumber(line.scans, language) }),
  };
}

/**
 * One device: its name, beside it how it stands and when it was last heard from, and what is on it. Those that are not
 * paired any more stand under a line that says so, so they need no chip.
 */
export function DeviceRow({
  language,
  line,
  href,
  menu,
}: About & Readonly<{ href: string; menu: MenuItems }>) {
  const { kind, quest, scans } = useOnIt({ language, line });
  return (
    <ListRow
      language={language}
      picture={<DevicePicture kind={line.kind} />}
      title={line.label}
      href={href}
      state={
        <>
          {line.status === "revoked" ? null : <Standing language={language} line={line} />}
          <LastSeen language={language} line={line} />
        </>
      }
      facts={[kind, quest, scans]}
      menu={menu}
    />
  );
}

/** One device with the rest that is known of it: what it says it is, who paired it and when. */
export function DeviceDrawer({
  language,
  line,
  menu,
  busy,
  close,
}: About & Readonly<{ menu: MenuItems; busy: boolean; close: () => void }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const { kind, quest, scans } = useOnIt({ language, line });
  const { client, pairedBy, pairedAt } = line;
  const by = pairedBy?.name ?? null;
  const known = [
    ["quest", quest],
    ["scans", scans],
    ["client", client === "" ? null : t("devices.client", { client })],
    ["by", by === null ? null : t("devices.pairedBy", { name: staffShown(by, language) })],
    ["at", t("devices.pairedAt", { time: formatEventTime(new Date(pairedAt), zone, language) })],
    ["seen", <LastSeen key="seen" language={language} line={line} />],
  ] as const;
  return (
    <Drawer
      language={language}
      title={line.label}
      state={<Standing language={language} line={line} />}
      menu={menu}
      busy={busy}
      close={close}
    >
      <figure className={styles.portrait}>
        <DevicePicture kind={line.kind} />
        <figcaption>{kind}</figcaption>
      </figure>
      <BulletList>
        {known.map(([key, fact]) =>
          fact === null ? null : (
            <li key={key}>
              <bdi>{fact}</bdi>
            </li>
          ),
        )}
      </BulletList>
    </Drawer>
  );
}
