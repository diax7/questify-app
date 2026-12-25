"use client";

import { formatNumber } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/codes/codes.module.css";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { questArt } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { devicesOf, type DeviceLine } from "#src/lib/devices.ts";
import { isolate } from "#src/lib/language.ts";
import { signId } from "#src/lib/qr-codes.ts";
import { textFor } from "#src/lib/quests.ts";
import {
  PLACE_NAMES,
  pairedFor,
  waitsForDevice,
  type ScanPlace,
  type Unprinted,
} from "#src/lib/scan-places.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { TextLink } from "#src/ui/Text.tsx";

const way = (href: string, says: string) => (
  <TextLink key={`${says} ${href}`} className={styles.way} href={href}>
    {says}
  </TextLink>
);

/** The way to where a quest is scanned: each station and kiosk that is paired for it, or the page where they are. */
function useWays(event: Place, devices: readonly DeviceLine[]) {
  const t = useTranslator(event.language);
  const pages = eventPages(event);
  const waysTo = (questId: string, place: ScanPlace): readonly ReactNode[] => {
    const name = t(PLACE_NAMES[place]);
    const paired = pairedFor(devices, questId, place);
    if (paired.length === 0) {
      return [way(`${pages}/${place === "operator" ? "operators" : "devices"}`, name)];
    }
    return paired.map(({ id, label }) =>
      way(
        `${pages}/devices?edit=${id}`,
        t("liveOps.rowAction", { action: name, name: isolate(label) }),
      ),
    );
  };
  return ({ id, places }: Unprinted) => places.flatMap((place) => waysTo(id, place));
}

/**
 * The scan quests that have no sign to print, each with where it is scanned: the way there, and the way to a device when
 * nothing else scans it and none is paired. It stays on the screen, nothing of it goes to the printer.
 */
export function UnprintedPart({
  place,
  quests,
  over,
}: Readonly<{ place: Place; quests: readonly Unprinted[]; over: boolean }>) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const pages = eventPages(place);
  const { state } = useEventRead(`${api}/devices`, devicesOf, api);
  const known = state.kind === "ready";
  const devices = known ? state.value : [];
  const ways = useWays(place, devices);
  return (
    <div className={styles.unprinted}>
      <PagePart title={t("editors.codes.unprinted")} count={formatNumber(quests.length, language)}>
        <List>
          {quests.map((quest) => {
            const waits = known && !over && waitsForDevice(quest, devices);
            return (
              <ListRow
                key={quest.id}
                language={language}
                picture={
                  <img
                    id={signId(quest)}
                    src={WEB_ART[questArt("scan_qr")]}
                    alt=""
                    width={44}
                    height={44}
                    loading="lazy"
                  />
                }
                title={textFor(quest.title, language)}
                href={over ? undefined : `${pages}/quests?edit=${quest.id}`}
                state={waits && <Badge tone="warning">{t("editors.codes.noDevice")}</Badge>}
                facts={ways(quest)}
                action={
                  waits && (
                    <ButtonLink changes size="sm" href={`${pages}/devices?new=1`}>
                      {t("devices.pair")}
                    </ButtonLink>
                  )
                }
              />
            );
          })}
        </List>
      </PagePart>
    </div>
  );
}
