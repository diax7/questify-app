import { router } from "expo-router";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventScreen } from "#src/event/EventScreen.tsx";
import type { ShopAnswer } from "#src/event/shop-api.ts";
import { useShop, useShopActions } from "#src/event/use-shop.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Lane, useLaneWay } from "#src/souk/Lane.tsx";
import { LaneBones } from "#src/souk/LaneBones.tsx";
import { SoukPage } from "#src/souk/SoukPage.tsx";
import { useNamed } from "#src/souk/use-named.ts";
import { Night } from "#src/trail/TrailPage.tsx";

const NOTHING: readonly never[] = [];

/** The lane while its first answer is on the way: the place is there, and the shelves are still coming. */
function Coming() {
  const { t } = useI18n();
  const way = useLaneWay<never>();
  return (
    <EventScreen flush title={t("nav.rewards")}>
      <Night count={null}>
        {(size) => (
          <Lane
            size={size}
            rows={NOTHING}
            way={way}
            pull={undefined}
            renderRow={() => <></>}
            head={<LaneBones width={size.width} />}
            foot={<></>}
          />
        )}
      </Night>
    </EventScreen>
  );
}

/** The tab while there is no shop to show. */
function Without({
  answer,
  again,
}: Readonly<{
  answer: Exclude<ShopAnswer, { kind: "shop" }> | undefined;
  again: () => Promise<void>;
}>) {
  const { t } = useI18n();
  if (answer === undefined) return <Coming />;
  return (
    <EventScreen title={t("nav.rewards")} scroll>
      {answer.kind === "gone" ? (
        <StateView
          alert
          pose="lost"
          title={t("shop.gone")}
          action={{ label: t("nav.home"), onPress: () => router.replace("/home") }}
        />
      ) : (
        <Failed onRetry={again} />
      )}
    </EventScreen>
  );
}

/** An event's rewards shop with this player's tickets (FR-501 to FR-519, FR-1834). */
export function Souk({ eventId }: Readonly<{ eventId: string }>) {
  const { events } = useEvent();
  const { answer, view, again, now, confirm } = useShop(eventId);
  const actions = useShopActions(eventId, view, confirm);
  useNamed(view, actions);
  if (answer?.kind !== "shop") return <Without answer={answer} again={again} />;
  const status = events?.find(({ id }) => id === eventId)?.statusNow;
  return (
    <SoukPage
      view={answer.view}
      now={now}
      ended={status === "ended" || status === "archived"}
      again={again}
      actions={actions}
    />
  );
}
