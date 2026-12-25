import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { CountingNumber } from "#src/components/motion.tsx";
import { sharesOf, type PollView } from "#src/event/polls.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useMyTurn } from "#src/seal/turn.ts";

type Counted = Pick<PollView, "options" | "mine"> &
  Readonly<{ counts: NonNullable<PollView["counts"]> }>;

/**
 * What everybody voted, as a bar for each option that grows to its share, the player's own in brass; never who voted
 * (FR-242).
 */
function Shares({ options, mine, counts }: Counted) {
  const { t, language } = useI18n();
  const grown = useMyTurn();
  const shares = sharesOf(counts);
  const shareText = (percent: number) => `${formatNumber(percent, language)}%`;
  return (
    <View style={s.results}>
      {options.map(({ id, text }) => {
        const percent = shares.find((share) => share.id === id)?.percent ?? 0;
        const own = mine.includes(id);
        const name = textIn(text, language);
        const option = own ? t("poll.yourChoice", { option: name }) : name;
        const said = t("poll.share", { option, percent: formatNumber(percent, language) });
        return (
          <View key={id} style={s.option}>
            <View aria-hidden style={s.words}>
              <AppText variant="label" style={s.name}>
                {option}
              </AppText>
              <CountingNumber variant="label" value={grown ? percent : 0} format={shareText} />
            </View>
            <Meter
              value={grown ? Math.min(100, percent) : 0}
              goal={100}
              label={said}
              tone={own ? "gold" : "pine"}
            />
          </View>
        );
      })}
      <AppText muted style={s.voters}>
        {t("poll.voters", { count: formatNumber(counts.voters, language) })}
      </AppText>
    </View>
  );
}

/** A live poll after the vote, or once it has closed: its results, or when they will show. */
export function PollResults({ view }: Readonly<{ view: PollView }>) {
  const { t } = useI18n();
  const { options, mine, counts, results, closed } = view;
  if (counts !== null) return <Shares options={options} mine={mine} counts={counts} />;
  if (results === "at_close" && !closed)
    return (
      <AppText muted style={s.voters}>
        {t("poll.resultsAtClose")}
      </AppText>
    );
  return results === "never" ? (
    <AppText muted style={s.voters}>
      {t("poll.resultsNever")}
    </AppText>
  ) : null;
}

const s = StyleSheet.create({
  results: {
    alignSelf: "stretch",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  option: { gap: 6 },
  words: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flex: 1 },
  voters: { textAlign: "center" },
});
