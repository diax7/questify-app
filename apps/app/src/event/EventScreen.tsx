import { EXPEDITION as c } from "@questify/shared";
import type { ComponentProps, ReactNode } from "react";
import { KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PageBody, useBottomEdge, type BodyProps } from "#src/components/PageBody.tsx";
import { PageHeader } from "#src/components/PageHeader.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { SignalFrame, SignalStrip } from "#src/components/SignalStrip.tsx";
import { EventBar, PausedNote } from "#src/event/EventBar.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { PAGE, WIDEST } from "#src/event/stage.ts";

/**
 * A tab of an event (ADR-844): the event bar, which stands in the same place on every tab, then the tab's title and what
 * it lets you do, then the page. `scroll`, `pull` and `footer` are those of `Screen`; a page with a list of its own leaves
 * them out. `flush` leaves the sides to a page that draws to the edge, such as the map.
 */
export function EventScreen({
  title,
  action,
  flush = false,
  ...body
}: BodyProps & Readonly<{ title?: string; action?: ReactNode; flush?: boolean }>) {
  const { top } = useSafeAreaInsets();
  const edge = useBottomEdge();
  return (
    <View style={[s.page, { paddingTop: top }]}>
      <TextureLayer name="paper" />
      <KeyboardAvoidingView behavior="padding" style={s.fill}>
        <View style={s.widest}>
          <EventBar />
        </View>
        <View style={[s.body, flush ? null : s.sides]}>
          <SignalFrame>
            <View style={flush ? s.sides : null}>
              {title === undefined ? null : <PageHeader title={title} large action={action} />}
              <SignalStrip />
              <PausedNote />
            </View>
            <PageBody {...body} sides={flush ? 0 : PAGE} edge={edge} />
          </SignalFrame>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** A page inside an event that is not a tab. Opened from a push, its Back leads to the event, not to the app's start. */
export function EventPage({ children, ...page }: Omit<ComponentProps<typeof Screen>, "header">) {
  const { eventId } = useEvent();
  return (
    <Screen back={`/event/${eventId}`} {...page}>
      <PausedNote />
      {children}
    </Screen>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  fill: { flex: 1 },
  widest: { width: "100%", maxWidth: WIDEST, alignSelf: "center" },
  body: { flex: 1, width: "100%", maxWidth: 820, alignSelf: "center", gap: 8 },
  sides: { paddingHorizontal: PAGE },
});
