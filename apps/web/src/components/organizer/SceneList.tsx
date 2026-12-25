"use client";

import type { Language } from "@questify/shared";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Scene } from "#src/lib/big-screen.ts";
import {
  SCENE_LEAD,
  moveRow,
  placeOf,
  sceneNameKey,
  toggleRow,
  type MissingScene,
  type SceneRow,
} from "#src/lib/scene-plan.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Switch } from "#src/ui/Field.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItem } from "#src/ui/Menu.tsx";

/** The scenes in the order the big screen shows them, each with its switch and, in its menu, the way to another place. */
export function SceneList({
  language,
  rows,
  change,
}: Readonly<{
  language: Language;
  rows: readonly SceneRow[];
  change: (rows: readonly SceneRow[], says?: string) => void;
}>) {
  const t = useTranslator(language);
  const nameOf = (scene: Scene) => t(sceneNameKey(scene));
  /** Moves the scene and says its new place; nothing in the menu when there is nowhere to go. */
  const move = (scene: Scene, by: -1 | 1): MenuItem | null => {
    const moved = moveRow(rows, scene, by);
    return moved === null
      ? null
      : {
          label: t(by === -1 ? "venue.scene.up" : "venue.scene.down"),
          icon: by === -1 ? "arrowUp" : "arrowDown",
          select: () =>
            change(
              moved,
              t("venue.scene.place", { scene: nameOf(scene), ...placeOf(moved, scene) }),
            ),
        };
  };
  return (
    <List ordered flat label={t("bigScreen.scenes")}>
      {rows.map(({ scene, on }) => (
        <ListRow
          key={scene}
          language={language}
          title={nameOf(scene)}
          {...SCENE_LEAD[scene]}
          action={
            <Switch
              checked={on}
              onChange={() => change(toggleRow(rows, scene))}
              label={<ScreenReaderOnly>{nameOf(scene)}</ScreenReaderOnly>}
            />
          }
          menu={[move(scene, -1), move(scene, 1)]}
          tight
        />
      ))}
    </List>
  );
}

/**
 * The scenes this event cannot show now, each with its reason and the way to the page that mends it. They have no place
 * in the order, so they are a list of their own.
 */
export function MissingScenes({
  language,
  missing,
  pages,
  owner,
}: Readonly<{
  language: Language;
  missing: readonly MissingScene[];
  /** The address of the event's pages. */
  pages: string;
  /** Only the owner has the Features page. */
  owner: boolean;
}>) {
  const t = useTranslator(language);
  return missing.length === 0 ? null : (
    <List flat label={t("venue.scene.missing")}>
      {missing.map(({ scene, why, page, act }) => (
        <ListRow
          key={scene}
          language={language}
          title={t(sceneNameKey(scene))}
          {...SCENE_LEAD[scene]}
          facts={[t(why)]}
          action={
            page === "features" && !owner ? null : (
              <ButtonLink size="sm" href={`${pages}/${page}`}>
                {t(act)}
              </ButtonLink>
            )
          }
        />
      ))}
    </List>
  );
}
