import {
  formatNumber,
  type CountdownCard,
  type CustomPage,
  type FeaturedTarget,
  type TextCard,
} from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { Amount } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import {
  countdownRefreshMs,
  countdownView,
  featuredView,
  localIn,
  type FeaturedView,
  type TapOutcome,
} from "#src/event/home-content.ts";
import { partViews } from "#src/event/info-page.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { prizeArt } from "#src/event/prize-art.ts";
import { useQuestList } from "#src/event/quest-list.ts";
import { fetchShop, type ShopView } from "#src/event/shop-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { showAlert } from "#src/platform/alert.ts";

/** Opens a web link after the player agrees to leave the app, which says the host first (T-610). */
export function useOpenLink(): (link: Readonly<{ url: string; host: string }>) => void {
  const { t } = useI18n();
  return useCallback(
    (link) =>
      showAlert(t("home.link.title"), t("home.link.body", { host: isolatedLtr(link.host) }), [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("home.link.open"),
          onPress: () =>
            void Linking.openURL(link.url).catch(() => showAlert(t("home.link.failed"))),
        },
      ]),
    [t],
  );
}

/** Opens where a tap leads: a screen, one quest, or a web link after the player agrees to leave the app. */
export function useOpen(): (outcome: TapOutcome) => void {
  const { eventId } = useEvent();
  const openLink = useOpenLink();
  return useCallback(
    (outcome) => {
      switch (outcome.kind) {
        case "agenda":
        case "maps":
          router.push(`/event/${eventId}/${outcome.kind}`);
          break;
        case "shop":
          router.navigate({ pathname: "/event/[eventId]/rewards", params: { eventId } });
          break;
        case "quest":
          router.navigate({
            pathname: "/event/[eventId]/quests",
            params: { eventId, quest: outcome.questId },
          });
          break;
        case "link":
          openLink(outcome);
          break;
      }
    },
    [eventId, openLink],
  );
}

/** The picture an organizer put on a card, over its whole width; nothing when there is none or it cannot be read. */
function CardPicture({ image, label }: Readonly<{ image: string | undefined; label: string }>) {
  const { eventId } = useEvent();
  return <OrganizerImage eventId={eventId} imageId={image} label={label} style={s.picture} />;
}

/** The picture of the quest's kind, or of such a reward. */
const featuredArt = (view: FeaturedView): ArtName =>
  view.kind === "quest" ? questArt(view.type).icon : prizeArt(view.title);

/** The rewards, read only for a reward the organizer put forward while the shop is there. */
function useShop(eventId: string, wanted: boolean): ShopView | undefined {
  const [shop, setShop] = useState<ShopView | undefined>(undefined);
  useFresh(
    useCallback(async () => {
      if (!wanted) return;
      const answer = await fetchShop(api.session, eventId);
      if (answer.kind === "shop") setShop(answer.view);
    }, [eventId, wanted]),
  );
  return wanted ? shop : undefined;
}

/** What the organizer put forward, as the player's own lists have it; null when it is not among them. */
function useFeatured(target: FeaturedTarget): FeaturedView | null {
  const { eventId, featureOn } = useEvent();
  const quests = useQuestList(eventId) ?? undefined;
  const shop = useShop(eventId, target.kind === "reward" && featureOn("shop"));
  return featuredView(target, quests, shop);
}

/** Its name, why it is not open now, and what it is worth or costs. */
function FeaturedWords({ view, early }: Readonly<{ view: FeaturedView; early: boolean }>) {
  const { t, language } = useI18n();
  const note = view.kind === "quest" && !early ? view.note : null;
  return (
    <View style={s.words}>
      <AppText variant="title" style={s.title}>
        {textIn(view.title, language)}
      </AppText>
      {note === null ? null : (
        <AppText muted style={s.small}>
          {t(note)}
        </AppText>
      )}
      {view.points > 0 ? (
        <Amount amount={formatNumber(view.points, language)} form="compact" variant="label" />
      ) : null}
    </View>
  );
}

/**
 * The quest or reward the organizer put forward, read from the player's own lists (FR-1828). Nothing when it is not among
 * them, and nothing while it is the quest the top of the page already names.
 */
export function FeaturedBlock({
  target,
  except,
  early,
}: Readonly<{
  target: FeaturedTarget;
  except: string | undefined;
  /** The event has not begun, so nothing in it is open and none of it says so. */
  early: boolean;
}>) {
  const { t, language } = useI18n();
  const open = useOpen();
  const view = useFeatured(target);
  if (view === null || view.id === except) return null;
  const to: TapOutcome =
    view.kind === "quest" ? { kind: "quest", questId: view.id } : { kind: "shop" };
  return (
    <Section title={t("home.featured.title")}>
      <Card bare onPress={() => open(to)}>
        <CardPicture image={target.image} label={textIn(view.title, language)} />
        <View style={s.featured}>
          <Art name={featuredArt(view)} size={64} />
          <FeaturedWords view={view} early={early} />
        </View>
      </Card>
    </Section>
  );
}

/** The organizer's text card (FR-1828): plain text in the player's language; nothing in it is tappable. */
export function TextCardBlock({ card }: Readonly<{ card: TextCard }>) {
  const { language } = useI18n();
  const title = localIn(card.title, language);
  const body = localIn(card.body, language);
  return (
    <Card bare>
      <CardPicture image={card.image} label={title === "" ? body : title} />
      <View style={s.text}>
        {title === "" ? null : (
          <AppText own variant="title" accessibilityRole="header" style={s.title}>
            {title}
          </AppText>
        )}
        {body === "" ? null : <AppText own>{body}</AppText>}
      </View>
    </Card>
  );
}

/**
 * The way to the organizer's one extra page (T-613, FR-1835). Nothing while the page has no title or nothing to show in the
 * player's language, so it never leads to an empty screen.
 */
export function PageBlock({ page }: Readonly<{ page: CustomPage }>): ReactNode {
  const { language } = useI18n();
  const { eventId } = useEvent();
  const title = localIn(page.title, language);
  if (title === "" || partViews(page, language).length === 0) return null;
  return (
    <Rows>
      <Row
        icon="document-text-outline"
        title={title}
        onPress={() => router.push(`/event/${eventId}/page`)}
      />
    </Rows>
  );
}

/** A countdown card (FR-1830): the time left, then at zero its message or nothing. */
export function CountdownBlock({ card }: Readonly<{ card: CountdownCard }>) {
  const { t, language } = useI18n();
  const { clockOffsetMs } = useLive();
  const [phoneNow, setPhoneNow] = useState(() => Date.now());
  const now = phoneNow + clockOffsetMs;
  const wait = countdownRefreshMs(card, now);
  useEffect(() => {
    if (wait === null) return undefined;
    const timer = setTimeout(() => setPhoneNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [wait, phoneNow]);
  const view = countdownView(card, now, language);
  if (view.kind === "hidden") return null;
  return (
    <Card>
      <View
        style={s.countdown}
        accessibilityLiveRegion={view.kind === "message" ? "polite" : "none"}
      >
        <Art name={IDEA_ART.time} size={56} />
        <View style={s.words}>
          <AppText variant="label">{view.label}</AppText>
          {view.kind === "message" ? (
            <AppText own>{view.message}</AppText>
          ) : (
            <AppText variant="title">{view.span ?? t("home.countdown.soon")}</AppText>
          )}
        </View>
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  picture: { width: "100%", aspectRatio: 2, maxHeight: 280 },
  text: { gap: 6, padding: 16 },
  title: { fontSize: 18, lineHeight: 27 },
  small: { fontSize: 14, lineHeight: 21 },
  featured: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  countdown: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1, gap: 2 },
});
