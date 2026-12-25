"use client";

import { formatNumber, type TeamMap, type TeamMapPin } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import type { OpenMap } from "#src/components/maps/use-open-map.ts";
import type { Change } from "#src/components/organizer/use-change.ts";
import { useLiveChange } from "#src/components/organizer/use-live-change.tsx";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import type { Translate } from "#src/lib/language.ts";
import { mapBody, mapTyped } from "#src/lib/map-form.ts";
import { mapName } from "#src/lib/maps.ts";
import { pinName, pinTyped } from "#src/lib/pin-form.ts";
import type { MenuItem, MenuItems } from "#src/ui/Menu.tsx";

/** The maps' ids with one of them carried `by` places. */
function moved(maps: readonly TeamMap[], id: string, by: 1 | -1): readonly string[] {
  const ids = maps.map((map) => map.id);
  const from = ids.indexOf(id);
  const rest = ids.filter((other) => other !== id);
  return [...rest.slice(0, from + by), id, ...rest.slice(from + by)];
}

const inOrder = (ids: readonly string[]): Change => ({
  method: "PUT",
  path: "/maps/order",
  payload: { ids },
});

const withPicture = (map: TeamMap, image: string | null): Change => ({
  method: "PUT",
  path: `/maps/${map.id}`,
  payload: { ...mapBody(mapTyped(map)), image },
});

const deletion = (t: Translate, select: () => void): MenuItem => ({
  label: t("studio.row.delete"),
  icon: "trash",
  danger: true,
  select,
});

/** What can be done with the picture of a map that has one. */
const pictureItems = (
  t: Translate,
  { image }: TeamMap,
  replace: (() => void) | undefined,
  remove: () => void,
): MenuItems =>
  (image ?? null) === null
    ? []
    : [
        replace && { label: t("image.replace"), icon: "map", select: replace },
        { label: t("image.remove"), icon: "close", select: remove },
      ];

/** What takes something away: a map with everything on it, or one pin. Each is asked about by its name. */
function useMapRemoval({ api, naming }: EventMaps, done: (says: string) => void) {
  const { language, t } = naming;
  const { remove, dialog } = useRemoval(language, api, done);
  const gone = { action: t("studio.row.delete"), says: t("studio.toast.deleted") };
  return {
    map: (map: TeamMap) =>
      remove({
        ...gone,
        name: mapName(map, language),
        title: t("maps.page.deleteTitle"),
        body: t("maps.page.deleteBody", { count: formatNumber(map.pins.length, language) }),
        path: `/maps/${map.id}`,
      }),
    pin: (map: TeamMap, pin: TeamMapPin) =>
      remove({
        ...gone,
        name: pinName(pinTyped(pin), naming),
        title: t("maps.pin.deleteTitle"),
        body: t("maps.pin.deleteBody"),
        path: `/maps/${map.id}/pins/${pin.id}`,
      }),
    dialog,
  };
}

/** What can be done with a map and with a pin beside changing them, and what follows once something was saved. */
export function useMapActions(here: EventMaps, { open, close, show, hrefOf }: OpenMap) {
  const { api, maps, naming, changes } = here;
  const { language, t } = naming;
  const answered = useAnswered(open !== null, close);
  const done = (says: string) => answered({ says });
  const removal = useMapRemoval(here, done);
  const { apply, dialog } = useLiveChange(language, api);
  const order = maps.map(({ id }) => id);
  const carry = (id: string, by: 1 | -1) =>
    apply({ asked: inOrder(moved(maps, id, by)), back: () => inOrder(order) });
  /** Puts another picture under a map's pins, or takes its picture away. */
  const picture = (map: TeamMap, image: string | null) =>
    apply({
      asked: withPicture(map, image),
      back: () => withPicture(map, map.image?.id ?? null),
    });
  const itemsOf = (map: TeamMap, replace: (() => void) | undefined): MenuItems => {
    const { id } = map;
    return [
      { label: t("maps.page.rename"), icon: "edit", href: hrefOf(map) },
      id !== order.at(0) && {
        label: t("liveOps.earlier"),
        icon: "arrowUp",
        select: () => carry(id, -1),
      },
      id !== order.at(-1) && {
        label: t("liveOps.later"),
        icon: "arrowDown",
        select: () => carry(id, 1),
      },
      ...pictureItems(t, map, replace, () => picture(map, null)),
      deletion(t, () => removal.map(map)),
    ];
  };
  return {
    done,
    /** Hears which map was saved, so the page shows it. */
    saved: (says: string, id: string) => answered({ says, after: () => show(id) }),
    picture,
    /** Nothing for a new one, and nothing in an archived event. `replace` asks for another picture, where one can be sent. */
    menuOf: (map: TeamMap | null, replace?: () => void): MenuItems =>
      map === null || !changes ? [] : itemsOf(map, replace),
    pinMenuOf: (map: TeamMap, pin: TeamMapPin | null): MenuItems =>
      pin === null ? [] : [deletion(t, () => removal.pin(map, pin))],
    dialogs: (
      <>
        {dialog}
        {removal.dialog}
      </>
    ),
  };
}

export type MapActions = ReturnType<typeof useMapActions>;
