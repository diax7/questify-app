import { zoneLabel, type Language } from "@questify/shared";
import { useState } from "react";
import { Linking, Platform, StyleSheet } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Row, type LineIcon } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Failed } from "#src/components/StateView.tsx";
import type { Home } from "#src/event/home-api.ts";
import { useOpenLink } from "#src/event/HomeBlocks.tsx";
import type { ContactRow } from "#src/event/info-page.ts";
import { RulesSection } from "#src/event/RulesSection.tsx";
import { mapsOf, venueLink } from "#src/event/venue-link.ts";
import { openWay } from "#src/event/ways.ts";
import { deviceZone } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { whenLines } from "#src/places/notices.ts";
import type { Info } from "#src/places/use-info.ts";
import { showAlert } from "#src/platform/alert.ts";

/** Where it is; a tap opens the maps of this phone there. */
export function VenueLine({ venue }: Readonly<{ venue: string }>) {
  const { t } = useI18n();
  return (
    <Row
      icon="location-outline"
      whole
      title={venue}
      label={`${venue}. ${t("eventInfo.openMaps")}`}
      onPress={() =>
        void Linking.openURL(venueLink(venue, mapsOf(Platform.OS))).catch(() =>
          showAlert(t("eventInfo.mapsFailed")),
        )
      }
    />
  );
}

/** Whose hours these are, for somebody whose own clock says something else. */
const zoneOf = (zone: string, language: Language): string | null =>
  zone === deviceZone() ? null : zoneLabel(zone, language);

/** When it begins and until when it runs, by the event's own clock. */
export function WhenLine({ event }: Readonly<{ event: Home["event"] }>) {
  const { t, language } = useI18n();
  const { start, end } = whenLines(event, language);
  const until = end === null ? undefined : t("town.until", { time: end });
  const zone = zoneOf(event.timezone, language);
  return (
    <Row
      art={IDEA_ART.time}
      title={start ?? until ?? ""}
      note={start === null ? undefined : until}
      facts={
        zone === null ? undefined : (
          <AppText muted style={s.small}>
            {zone}
          </AppText>
        )
      }
    />
  );
}

export function AgendaLine({ eventId }: Readonly<{ eventId: string }>) {
  const { t } = useI18n();
  return (
    <Row
      art={IDEA_ART.agenda}
      title={t("agenda.title")}
      onPress={() => openWay("agenda", eventId)}
    />
  );
}

/** The official rules, which no organizer can hide: also when they could not be read there is a way to them. */
export function RulesLine({ rules }: Pick<Info, "rules">) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const { data } = rules;
  const title = t("rules.title");
  return (
    <>
      <Row icon="document-text-outline" title={title} onPress={() => setOpen(true)} />
      <Sheet title={title} compact={data !== null} visible={open} onClose={() => setOpen(false)}>
        {data?.kind === "rules" ? <RulesSection rules={data.rules} language={language} /> : null}
        {data === null ? (
          <Failed size="section" onRetry={rules.retry} busy={rules.retrying} />
        ) : null}
      </Sheet>
    </>
  );
}

const SIGNS: Readonly<Record<ContactRow["target"]["kind"], LineIcon>> = {
  mailto: "mail-outline",
  tel: "call-outline",
  link: "globe-outline",
};

/** One way to reach the organizer: the phone's mail or phone app, or a web page after a question. */
export function ContactLine({ row }: Readonly<{ row: ContactRow }>) {
  const { t } = useI18n();
  const openLink = useOpenLink();
  const { target } = row;
  const shown = target.kind === "link" ? target.host : row.value;
  const open = () => {
    if (target.kind === "link") openLink(target);
    else Linking.openURL(target.url).catch(() => showAlert(t("eventInfo.contactFailed")));
  };
  return (
    <Row
      whole
      icon={SIGNS[target.kind]}
      title={row.label}
      note={isolatedLtr(shown)}
      onPress={open}
    />
  );
}

const s = StyleSheet.create({
  small: { fontSize: 13, lineHeight: 20 },
});
