"use client";

import { formatNumber, type TeamMap, type TeamMapPin } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import type { OpenMap } from "#src/components/maps/use-open-map.ts";
import type { Change } from "#src/components/organizer/use-change.ts";
import { useLiveChange } from "#src/components/organizer/use-live-change.tsx";
import { useReadNow } from "#src/components/organizer/use-read-now.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import type { Translate } from "#src/lib/language.ts";
import { mapBody, mapTyped } from "#src/lib/map-form.ts";
import { mapName, readMaps } from "#src/lib/maps.ts";
import { pinName, pinTyped } from "#src/lib/pin-form.ts";
import type { PostResult } from "#src/lib/post-json.ts";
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

/** The order of the maps and the picture under each: saved with one press, and with the way back from it. */
function useMapChanges({ api, maps, naming: { language }, refresh }: EventMaps) {
  const { apply, dialog } = useLiveChange(language, api);
  const mapsNow = useReadNow(language, `${api}/maps`, readMaps);
  const order = maps.map(({ id }) => id);
  /** What was refused may be about what somebody else has changed: the maps are read again. */
  const settled = (answer: PostResult | null): void => {
    if (answer === null) {
      void refresh();
    }
  };
  /** Puts another picture under a map's pins, or takes its picture away. `before` is the one it had. */
  const picture = (map: TeamMap, image: string | null, before = map.image?.id ?? null): void =>
    apply({
      asked: async () => {
        const now = await mapsNow();
        return now && withPicture(now.find(({ id }) => id === map.id) ?? map, image);
      },
      back: () => void picture(map, before, image),
      settled,
    });
  return {
    order,
    carry: (id: string, by: 1 | -1) =>
      apply({ asked: inOrder(moved(maps, id, by)), back: () => inOrder(order), settled }),
    picture,
    dialog,
  };
}

/** What can be done with a map and with a pin beside changing them, and what follows once something was saved. */
export function useMapActions(here: EventMaps, { open, close, show, hrefOf }: OpenMap) {
  const { t } = here.naming;
  const answered = useAnswered(open !== null, close);
  const done = (says: string, after?: () => void) => {
    // Whoever opens it again at once finds what was just saved.
    void here.refresh();
    answered({ says, settled: true, ...(after && { after }) });
  };
  const removal = useMapRemoval(here, done);
  const { order, carry, picture, dialog } = useMapChanges(here);
  const orderItems = ({ id }: TeamMap): MenuItems => [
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
  ];
  return {
    done,
    /** Hears which map was saved, so the page shows it. */
    saved: (says: string, id: string) => done(says, () => show(id)),
    picture,
    /** Behind the "⋯" over a map. `replace` asks for another picture, where one can be sent. */
    menuOf: (map: TeamMap, replace: (() => void) | undefined): MenuItems => [
      { label: t("maps.page.rename"), icon: "edit", href: hrefOf(map) },
      ...orderItems(map),
      ...pictureItems(t, map, replace, () => picture(map, null)),
      deletion(t, () => removal.map(map)),
    ],
    /** In its own drawer, whose form has the name and the picture; nothing for a new one. */
    drawerMenuOf: (map: TeamMap | null): MenuItems =>
      map === null ? [] : [...orderItems(map), deletion(t, () => removal.map(map))],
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
