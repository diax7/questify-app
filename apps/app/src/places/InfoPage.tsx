import { infoSections, type InfoSection, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { Fragment, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { coverArt, IDEA_ART } from "#src/art/meaning.ts";
import { Painted } from "#src/art/Painted.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row } from "#src/components/Row.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Home } from "#src/event/home-api.ts";
import { localIn } from "#src/event/home-content.ts";
import { contactRows, faqRows, type ContactRow, type FaqRow } from "#src/event/info-page.ts";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { Question } from "#src/help/Faq.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { BoardOutline, BoardPage, Hung, Lines, Notice } from "#src/places/Board.tsx";
import { AgendaLine, ContactLine, RulesLine, VenueLine, WhenLine } from "#src/places/InfoLines.tsx";
import { papersOf } from "#src/places/notices.ts";
import { useEventName, useInfo, type Info } from "#src/places/use-info.ts";
import { ReportButton } from "#src/questify/ReportButton.tsx";

/** The event's own picture as a print on the board: the organizer's banner as it was made, or the place we have for it. */
function Print({ event }: Readonly<{ event: Home["event"] }>) {
  const { language } = useI18n();
  const { eventId, images } = useEvent();
  return (
    <Hung style={s.print}>
      <OrganizerImage
        eventId={eventId}
        imageId={images.banner}
        size="medium"
        label={textIn(event.name, language)}
        style={s.banner}
        fallback={
          <View style={s.cover}>
            <Painted
              name={coverArt({ id: eventId, name: event.name })}
              mode="cover"
              style={s.whole}
            />
          </View>
        }
      />
    </Hung>
  );
}

/** What each section of the page shows, or null when there is nothing to say. */
type Views = Readonly<Record<InfoSection, ReactNode>>;

const questionsOf = (rows: readonly FaqRow[]): ReactNode =>
  rows.length === 0 ? null : (
    <Lines bare>
      {rows.map((row, at) => (
        <Question key={`${at}:${row.question}`} item={row} first={rows.length === 1} />
      ))}
    </Lines>
  );

const contactsOf = (rows: readonly ContactRow[]): ReactNode =>
  rows.length === 0 ? null : (
    <Lines>
      {rows.map((row, at) => (
        <ContactLine key={`${at}:${row.value}`} row={row} />
      ))}
    </Lines>
  );

/** The lines about the event itself: where, when, what is on, and its rules. */
function useLines(
  event: Home["event"],
  { rules, hasAgenda }: Info,
): Pick<Views, "venue" | "when" | "schedule" | "rules"> {
  const { language } = useI18n();
  const { eventId } = useEvent();
  const venue = textIn(event.venue, language).trim();
  const dated = event.startsAt !== null || event.endsAt !== null;
  // Rules that could not be read are there all the same: only the server can say that there are none.
  const ruled = rules.data === null ? rules.failed : rules.data.kind === "rules";
  return {
    venue: venue === "" ? null : <VenueLine venue={venue} />,
    when: dated ? <WhenLine event={event} /> : null,
    schedule: hasAgenda ? <AgendaLine eventId={eventId} /> : null,
    rules: ruled ? <RulesLine rules={rules} /> : null,
  };
}

function useViews(event: Home["event"], info: Info): Views {
  const { language } = useI18n();
  const { content } = useEvent().layout;
  const about = localIn(content.about, language);
  return {
    ...useLines(event, info),
    about:
      about === "" ? null : (
        <AppText own style={s.text}>
          {about}
        </AppText>
      ),
    faq: questionsOf(faqRows(content.faq, language)),
    contacts: contactsOf(contactRows(content.contacts, language)),
  };
}

/** The papers that need their name over them; a line says itself what it is. */
const TITLES: Readonly<Partial<Record<InfoSection, MessageKey>>> = {
  about: "eventInfo.aboutTitle",
  faq: "eventInfo.faq",
  contacts: "eventInfo.contacts",
};

/** The board of one event: its print, what the organizer wrote in the order they chose, and the way to the help desk. */
function Papers({ event, info }: Readonly<{ event: Home["event"]; info: Info }>) {
  const { t } = useI18n();
  const { eventId, featureOn, layout } = useEvent();
  const views = useViews(event, info);
  const papers = papersOf(
    infoSections(featureOn, layout.info).filter((section) => views[section] !== null),
  );
  return (
    <>
      <Print event={event} />
      {papers.map((sections, at) => {
        const [first] = sections;
        const title = first === undefined ? undefined : TITLES[first];
        return (
          <Notice key={first} at={at + 1} {...(title === undefined ? {} : { title: t(title) })}>
            <Lines>
              {sections.map((section) => (
                <Fragment key={section}>{views[section]}</Fragment>
              ))}
            </Lines>
          </Notice>
        );
      })}
      <Notice at={papers.length + 1}>
        <Row
          art={IDEA_ART.help}
          title={t("help.open")}
          onPress={() => router.push(`/event/${eventId}/help`)}
        />
      </Notice>
      <ReportButton subject={{ kind: "event", targetId: eventId }} />
    </>
  );
}

/** About the event (FR-805, FR-1835): its own notice board. */
export function InfoPage() {
  const info = useInfo();
  const name = useEventName(info.home.data);
  return (
    <BoardPage title={name} pull={info.pull}>
      <Loaded read={info.home} outline={<BoardOutline heights={[170, 150, 200, 120]} />}>
        {({ event }) => <Papers event={event} info={info} />}
      </Loaded>
    </BoardPage>
  );
}

const s = StyleSheet.create({
  print: {
    padding: 8,
    marginHorizontal: 6,
    borderRadius: 3,
    backgroundColor: "#FFFBF1",
    boxShadow: "0 12px 24px #1A0D0580, 0 2px 4px #1A0D0559",
    transform: [{ rotate: "-1.2deg" }],
  },
  banner: { width: "100%", aspectRatio: 3 },
  cover: { width: "100%", aspectRatio: 2, overflow: "hidden" },
  whole: { width: "100%", height: "100%" },
  text: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
});
