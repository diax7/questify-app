"use client";

import { MAP_LIMITS, type PreviewTeam, type SizedImage, type TeamMap } from "@questify/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { ImageField, useTeamImageSrc } from "#src/components/ImageField.tsx";
import { MapPhone } from "#src/components/maps/MapPhone.tsx";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import { useMapForm } from "#src/components/maps/use-map-form.ts";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { usePhoneBeside } from "#src/components/phone/usePhoneBeside.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { mapNameless } from "#src/lib/map-form.ts";
import { withMap } from "#src/lib/map-preview.ts";
import { mapName } from "#src/lib/maps.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What a map without a name is called on the phone. */
const nameless = () => ({
  ar: translatorFor("ar")("nav.map"),
  en: translatorFor("en")("nav.map"),
});

/** The picture with its size, which the phone lays the map out by: known for a saved one, measured for one just sent. */
function useSized(id: string | null, saved: SizedImage | null): SizedImage | null {
  const known = id !== null && saved?.id === id ? saved : null;
  const src = useTeamImageSrc(known === null ? id : null);
  const [measured, setMeasured] = useState<SizedImage | null>(null);
  useEffect(() => {
    if (src === null || id === null) {
      return undefined;
    }
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.addEventListener("load", () =>
      setMeasured({ id, width: image.naturalWidth, height: image.naturalHeight }),
    );
    image.src = src;
    return () => image.removeAttribute("src");
  }, [src, id]);
  return known ?? (measured?.id === id ? measured : null);
}

/** One map, new or saved (OD-36): its name and its picture, beside the player's own map. */
export function MapDrawer({
  here: { api, maps, naming },
  map,
  menu,
  close,
  done,
  ...place
}: Place &
  Readonly<{
    here: EventMaps;
    /** Null for a new one. */
    map: TeamMap | null;
    menu: MenuItems;
    close: () => void;
    /** Hears which map it is, so the page can show it. */
    done: (says: string, id: string) => void;
  }>) {
  const { language } = place;
  const { t } = naming;
  const live = useStage().stage === "live";
  const form = useMapForm(language, map);
  const { typed, set, problem, checked } = form;
  const saved = useRef(form.id);
  useEffect(() => {
    saved.current = form.id;
  });
  const { busy, taken, save } = useSteps(
    language,
    api,
    (says) => done(says, saved.current ?? ""),
    form.refuse,
  );
  // The phone knows a new map by an id of its own until the server gives it one.
  const [id] = useState(() => map?.id ?? crypto.randomUUID());
  const size = useSized(typed.image, map?.image ?? null);
  const laid = useCallback(
    (event: PreviewTeam) => withMap(event, { maps, id, size }, typed, nameless()),
    [maps, id, size, typed],
  );
  const phone = usePhoneBeside(language, <MapPhone {...place} mapId={id} laid={laid} />);
  const steps = async (step: SendStep) =>
    (await form.send(step)) ? t("studio.toast.saved") : null;
  const send = async (sheet: HTMLFormElement) => {
    checked.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  const add = t("studio.empty.maps.action");
  return (
    <FormDrawer
      language={language}
      title={map === null ? add : mapName(map, language)}
      menu={menu}
      action={live ? t("studio.save.forPlayers") : map === null ? add : t("studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      beside={phone.beside}
      second={phone.second}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <TwoLanguages
        language={language}
        labels={{ ar: t("maps.page.nameAr"), en: t("maps.page.nameEn") }}
        texts={{ ar: typed.nameAr, en: typed.nameEn }}
        error={problem("name", mapNameless(typed))}
        limit={MAP_LIMITS.name}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
        leave={checked.leave("name")}
      />
      <ImageField
        language={language}
        purpose="map"
        label={t("image.map")}
        value={typed.image}
        error={problem("image")}
        disabled={busy}
        onChange={(image) => set({ image })}
      />
      {phone.sheet}
    </FormDrawer>
  );
}
