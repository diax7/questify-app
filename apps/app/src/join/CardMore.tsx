import { formatNumber } from "@questify/shared";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { TAB_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { RulesSection } from "#src/event/RulesSection.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { FactLink } from "#src/join/CardFacts.tsx";
import { publicQuests, publicRules, type PreviewQuest } from "#src/join/preview.ts";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";

/**
 * A line of the card that opens a sheet. What belongs in it is read when it is opened, so the card itself is there as fast
 * as it can be; `null` is a read that did not work.
 */
function Peek<Found>({
  title,
  line,
  compact = false,
  open: atOnce = false,
  read,
  children,
}: Readonly<{
  title: string;
  /** Draws the line; a tap on it opens the sheet. */
  line: (open: () => void) => ReactNode;
  /** What it shows begins with the title itself. */
  compact?: boolean;
  /** Open from the start: the person came for this. */
  open?: boolean;
  read: () => Promise<Found | null>;
  children: (found: Found) => ReactNode;
}>) {
  const [open, setOpen] = useState(atOnce);
  const [found, setFound] = useState<Found | null>();
  const load = useCallback(async () => {
    const answer = await read();
    // What was read stays when reading it once more does not get through.
    setFound((before) => answer ?? before ?? null);
  }, [read]);
  useEffect(() => {
    if (open) void load();
  }, [open, load]);
  const there = found !== undefined && found !== null;
  return (
    <>
      {line(() => setOpen(true))}
      <Sheet title={title} visible={open} onClose={() => setOpen(false)} compact={compact && there}>
        {found === undefined ? (
          <Loading>
            <Bone height={64} radius={20} />
            <Bone height={64} radius={20} />
            <Bone height={64} radius={20} />
          </Loading>
        ) : null}
        {found === null ? <Failed size="section" onRetry={load} /> : null}
        {there ? children(found) : null}
      </Sheet>
    </>
  );
}

/** One quest a person can look forward to, and what it pays. */
function QuestLine({ quest }: Readonly<{ quest: PreviewQuest }>) {
  const { t, language } = useI18n();
  const points = formatNumber(quest.points, language);
  const quiz = quest.type === "quiz";
  return (
    <Row
      art={questArt(quest.type).icon}
      title={textIn(quest.title, language)}
      note={quiz ? t("play.quiz.perAnswer", { points }) : textIn(quest.description, language)}
      end={quiz ? undefined : <AppText variant="label">{points}</AppText>}
    />
  );
}

/** What there is to do, before joining: one line of the event's facts, with pictures of what one does there. */
export function QuestsLink({ code, kinds }: Readonly<{ code: string; kinds: readonly ArtName[] }>) {
  const { t } = useI18n();
  const read = useCallback(() => publicQuests(api, code), [code]);
  const title = t("nav.quests");
  return (
    <Peek
      title={title}
      read={read}
      line={(open) => (
        <FactLink
          lead={<Art name={TAB_ART.quests} size={30} />}
          title={title}
          end={
            <View style={s.kinds}>
              {kinds.map((name) => (
                <Art key={name} name={name} size={28} />
              ))}
            </View>
          }
          onPress={open}
        />
      )}
    >
      {(quests) => (
        <Rows>
          {quests.map((quest) => (
            <QuestLine key={quest.id} quest={quest} />
          ))}
        </Rows>
      )}
    </Peek>
  );
}

/** The official rules of the event, before joining; `open` for a person who came for them (R1). */
export function RulesRow({ code, open }: Readonly<{ code: string; open: boolean }>) {
  const { t, language } = useI18n();
  const read = useCallback(() => publicRules(api, code), [code]);
  const title = t("rules.title");
  return (
    <Peek
      title={title}
      compact
      open={open}
      read={read}
      line={(show) => (
        <Rows>
          <Row icon="document-text-outline" title={title} onPress={show} />
        </Rows>
      )}
    >
      {(rules) => <RulesSection rules={rules} language={language} />}
    </Peek>
  );
}

const s = StyleSheet.create({ kinds: { flexDirection: "row", gap: 6 } });
