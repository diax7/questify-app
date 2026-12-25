"use client";

import type { TeamMap, TeamSponsor } from "@questify/shared";
import { useRef } from "react";
import { MapSheet, standsAt } from "#src/components/maps/MapSheet.tsx";
import styles from "#src/components/maps/maps.module.css";
import { PinSign } from "#src/components/maps/PinSign.tsx";
import { useGrip } from "#src/components/maps/use-grip.ts";
import { stepOf, type Spot } from "#src/lib/map-board.ts";
import { signOf } from "#src/lib/map-signs.ts";
import { mapName } from "#src/lib/maps.ts";
import { pinName, pinTyped, type Naming, type PinTyped } from "#src/lib/pin-form.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { FieldGroup } from "#src/ui/Field.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";

/** The four ways a pin goes one step, for whoever cannot carry it. */
const WAYS = [
  { key: "ArrowLeft", icon: "arrowUp", turn: "left", label: "program.map.left" },
  { key: "ArrowUp", icon: "arrowUp", turn: undefined, label: "design.up" },
  { key: "ArrowDown", icon: "arrowDown", turn: undefined, label: "design.down" },
  { key: "ArrowRight", icon: "arrowUp", turn: "right", label: "program.map.right" },
] as const;

/** Nothing follows a press on the pin itself, and nothing has to be put back. */
const nothing = () => undefined;

/**
 * Where the pin stands, on the map itself: it is carried, put by a press on another place, or goes by the arrows. The
 * other pins stand there faintly, so nothing is put on top of them.
 */
export function PinPlace({
  naming,
  map,
  id,
  typed,
  sponsors,
  busy,
  put,
}: Readonly<{
  naming: Naming;
  map: TeamMap;
  /** Null for a new one. */
  id: string | null;
  typed: PinTyped;
  sponsors: readonly TeamSponsor[];
  busy: boolean;
  put: (at: Spot) => void;
}>) {
  const { language, t } = naming;
  const sheet = useRef<HTMLDivElement>(null);
  const at = { x: typed.x, y: typed.y };
  const grip = useGrip(sheet, {
    move: (_, to) => put(to),
    drop: nothing,
    back: nothing,
    press: nothing,
  });
  const name = pinName(typed, naming) || t(`maps.pin.kind.${typed.kind}`);
  return (
    <FieldGroup legend={t("program.map.where")}>
      <div className={styles.small}>
        <MapSheet
          map={map}
          label={t("maps.page.board", { name: mapName(map, language) })}
          sheet={sheet}
          press={busy ? undefined : put}
        >
          <ul className={styles.pins}>
            {map.pins
              .filter((pin) => pin.id !== id)
              .map((pin) => (
                <li
                  key={pin.id}
                  className={styles.place}
                  style={standsAt(pin)}
                  data-faint=""
                  aria-hidden="true"
                >
                  <span className={styles.pin} data-quest={pin.kind === "quest" ? "" : undefined}>
                    <PinSign language={language} sign={signOf(pinTyped(pin), sponsors)} />
                  </span>
                </li>
              ))}
            <li className={styles.place} style={standsAt(at)} data-current="">
              <button
                type="button"
                className={styles.pin}
                data-quest={typed.kind === "quest" ? "" : undefined}
                aria-label={t("program.map.pin", { name, kind: t(`maps.pin.kind.${typed.kind}`) })}
                aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
                disabled={busy}
                {...grip("pin", at)}
              >
                <PinSign language={language} sign={signOf(typed, sponsors)} />
              </button>
            </li>
          </ul>
        </MapSheet>
        <div className={styles.steps} dir="ltr">
          {WAYS.map(({ key, icon, turn, label }) => (
            <IconButton
              key={key}
              icon={icon}
              label={t(label)}
              data-turn={turn}
              disabled={busy}
              onClick={() => put(stepOf(at, key, false) ?? at)}
            />
          ))}
        </div>
      </div>
      <ScreenReaderOnly>
        <span role="status">
          {t("program.map.at", { name, x: Math.round(at.x / 10), y: Math.round(at.y / 10) })}
        </span>
      </ScreenReaderOnly>
    </FieldGroup>
  );
}
