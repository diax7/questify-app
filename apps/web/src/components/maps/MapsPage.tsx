"use client";

import { MapDrawer } from "#src/components/maps/MapDrawer.tsx";
import { MapView } from "#src/components/maps/MapView.tsx";
import { PinDrawer } from "#src/components/maps/PinDrawer.tsx";
import { useEventMaps, type EventMaps } from "#src/components/maps/use-event-maps.ts";
import { useMapActions, type MapActions } from "#src/components/maps/use-map-actions.tsx";
import { useOpenMap, type OpenMap } from "#src/components/maps/use-open-map.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { mapName } from "#src/lib/maps.ts";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Shown = Readonly<{ place: Place; here: EventMaps; ways: OpenMap; actions: MapActions }>;

/** The page's name, one more map, and what the page is for behind its menu. */
function Head({ place, add }: Readonly<{ place: Place; add: (() => void) | undefined }>) {
  const { language } = place;
  const t = useTranslator(language);
  const title = t("maps.page.title");
  return (
    <PageHeader
      title={title}
      info={infoTip(t, "maps.page.intro")}
      primary={
        add && (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("studio.empty.maps.action")}
          </Button>
        )
      }
      menu={
        add && <RowMenu language={language} title={title} items={[explainItem(place, "maps", t)]} />
      }
    />
  );
}

/** The event has none yet: a picture, and the way to the first one. */
function NoMaps({
  language,
  add,
}: Readonly<{ language: Place["language"]; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="tab-map"
      title={t("studio.empty.maps")}
      action={<FirstAction onClick={add}>{t("studio.empty.maps.action")}</FirstAction>}
    />
  );
}

/** The floors and areas as tabs, once there is more than one, and the one that is looked at. */
function Maps({ place: { language }, here, ways, actions }: Shown) {
  const t = useTranslator(language);
  const { shown, show, add } = ways;
  if (shown === null) {
    return <NoMaps language={language} add={here.changes ? add : undefined} />;
  }
  return (
    <>
      {here.maps.length < 2 ? null : (
        <Tabs
          label={t("maps.page.title")}
          items={here.maps.map((map) => ({
            key: map.id,
            label: <bdi>{mapName(map, language)}</bdi>,
            current: map.id === shown.id,
            select: () => show(map.id),
          }))}
        />
      )}
      <MapView key={shown.id} here={here} map={shown} ways={ways} actions={actions} />
    </>
  );
}

/** What stands over the maps: the form of one of them, or of a pin. */
function OpenDrawer({ place, here, ways: { open, close }, actions }: Shown) {
  if (open === null) {
    return null;
  }
  const parts = { ...place, here, close };
  return open.kind === "map" ? (
    <MapDrawer
      key={open.map?.id}
      {...parts}
      map={open.map}
      menu={actions.drawerMenuOf(open.map)}
      done={actions.saved}
    />
  ) : (
    <PinDrawer
      key={open.pin?.id}
      {...parts}
      map={open.map}
      pin={open.pin}
      at={open.at}
      menu={actions.pinMenuOf(open.map, open.pin)}
      done={actions.done}
    />
  );
}

/**
 * An event's maps (T-506, OD-36): the picture is the page. A pin is put by a press on the map, carried to its place by
 * hand or moved by the arrow keys, and opens in a drawer beside the player's own map; what has no pin yet stands beside
 * the map and is put on it from there.
 */
export function MapsPage(place: Place) {
  const { language } = place;
  const here = useEventMaps(place);
  const ways = useOpenMap(here);
  const actions = useMapActions(here, ways);
  const parts = { place, here, ways, actions };
  return (
    <Stack>
      <Head place={place} add={here.changes ? ways.add : undefined} />
      <Awaited language={language} read={here.needs}>
        <Maps {...parts} />
        <OpenDrawer {...parts} />
      </Awaited>
      {actions.dialogs}
    </Stack>
  );
}
