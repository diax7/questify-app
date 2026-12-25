import { formatNumber, type PublicPrize } from "@questify/shared";
import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import { IDEA_ART, rankArt } from "#src/art/meaning.ts";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchWinnings } from "#src/event/what-you-win.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useRead } from "#src/questify/use-read.ts";

const NONE: readonly PublicPrize[] = [];

/** The medal of one of the first three places; a cup for a prize that several places win. */
const artOf = ({ rankFrom, rankTo }: PublicPrize) =>
  (rankFrom === rankTo ? rankArt(rankFrom) : null) ?? IDEA_ART.rankPrize;

/** What the places of this event win, from its public card; none until that is read, and none when it has none. */
function usePrizes(): readonly PublicPrize[] {
  const { eventId, events } = useEvent();
  const code = events?.find((event) => event.id === eventId)?.joinCode;
  const read = async () => (code === undefined ? null : fetchWinnings(api.session, code));
  return useRead(read, [code]).data?.prizes ?? NONE;
}

/** The gift in the ranking's header, only where a place wins something: a tap shows what each of them wins. */
export function PrizesButton() {
  const { t, language } = useI18n();
  const prizes = usePrizes();
  const [open, setOpen] = useState(false);
  if (prizes.length === 0) return null;
  const number = (value: number) => formatNumber(value, language);
  const placesOf = ({ rankFrom, rankTo }: PublicPrize) =>
    rankFrom === rankTo
      ? t("passport.rank", { rank: number(rankFrom) })
      : t("town.ranks", { from: number(rankFrom), to: number(rankTo) });
  return (
    <>
      <RoundButton icon="gift-outline" label={t("town.canWin")} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={t("town.canWin")} onClose={() => setOpen(false)}>
        <Rows>
          {prizes.map((prize) => (
            <Row
              key={prize.rankFrom}
              art={artOf(prize)}
              title={textIn(prize.name, language)}
              note={placesOf(prize)}
            />
          ))}
        </Rows>
      </Sheet>
    </>
  );
}
