import type { MemberSponsor } from "@questify/shared";
import { router } from "expo-router";
import { View } from "react-native";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { SponsorMark } from "#src/event/PresentedBy.tsx";
import { Tile, Tiles } from "#src/event/Tiles.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

const open = (eventId: string, sponsor: string) => () =>
  router.navigate({ pathname: "/event/[eventId]/sponsor", params: { eventId, sponsor } });

/** The event's sponsors, in the order of their tiers (FR-1307); each opens its own page. */
export function SponsorStrip({
  eventId,
  sponsors,
}: Readonly<{ eventId: string; sponsors: readonly MemberSponsor[] }>) {
  const { t, language } = useI18n();
  const [only] = sponsors;
  if (only === undefined) return null;
  return (
    <Section title={t("sponsors.strip.title")}>
      {sponsors.length === 1 ? (
        <Rows>
          <Row
            lead={
              <View style={{ width: 88 }}>
                <SponsorMark sponsor={only} plate />
              </View>
            }
            title={textIn(only.name, language)}
            onPress={open(eventId, only.id)}
          />
        </Rows>
      ) : (
        <Tiles>
          {sponsors.map((sponsor) => {
            const name = textIn(sponsor.name, language);
            return (
              <Tile
                key={sponsor.id}
                lead={<SponsorMark sponsor={sponsor} plate />}
                label={name}
                said={t("sponsors.strip.open", { name })}
                onPress={open(eventId, sponsor.id)}
              />
            );
          })}
        </Tiles>
      )}
    </Section>
  );
}
