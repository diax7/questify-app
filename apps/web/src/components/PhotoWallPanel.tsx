"use client";

import type { Language } from "@questify/shared";
import styles from "#src/components/onsite/onsite.module.css";
import { useWall, type Wall } from "#src/components/onsite/use-wall.ts";
import { WallDrawer } from "#src/components/onsite/WallDrawer.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { movePick, removePick } from "#src/lib/photo-wall.ts";
import { textFor } from "#src/lib/quests.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { RemotePhoto } from "#src/ui/RemotePhoto.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Section } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Props = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** What the address names while photos are being chosen. */
const PHOTOS = "photos";

/** The wall's photos in the order the big screen shows them, each with its number and, in its menu, the way to another place. */
function Shots({
  language,
  wall,
  change,
}: Readonly<{ language: Language; wall: Wall; change: (wall: Wall) => void }>) {
  const t = useTranslator(language);
  return (
    <ol className={styles.shots} aria-label={t("bigScreen.scene.photo")}>
      {wall.map(({ submissionId, url, questTitle }, index) => {
        const number = String(index + 1);
        return (
          <li key={submissionId} className={styles.shot}>
            <RemotePhoto
              src={url}
              photoId={submissionId}
              alt={t("liveOps.photoOf", { quest: textFor(questTitle, language) })}
              expired={t("photo.expired")}
            />
            <span className={styles.shotPlace} aria-hidden="true">
              {number}
            </span>
            <span className={styles.shotMenu}>
              <RowMenu
                language={language}
                title={t("liveOps.photoPlace", { number })}
                items={[
                  index > 0 && {
                    label: t("liveOps.earlier"),
                    icon: "arrowUp",
                    select: () => change(movePick(wall, index, -1)),
                  },
                  index < wall.length - 1 && {
                    label: t("liveOps.later"),
                    icon: "arrowDown",
                    select: () => change(movePick(wall, index, 1)),
                  },
                  {
                    label: t("photoWall.remove"),
                    icon: "trash",
                    danger: true,
                    select: () => change(removePick(wall, submissionId)),
                  },
                ]}
              />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The photo wall on the Big screen page (T-504b, FR-636), there while the photo scene is offered (a server with a photo
 * bucket). Every change is saved at once, and a photo that is withdrawn, rejected or held leaves the wall by itself.
 */
export function PhotoWallPanel(place: Props) {
  const { language } = place;
  const t = useTranslator(language);
  const wall = useWall(language, eventApi(place));
  const { editing, edit, close } = useDrawerAddress();
  const choose = (
    <Button changes size="sm" onClick={() => edit(PHOTOS)}>
      {t("liveOps.addPhotos")}
    </Button>
  );
  const none = wall.wall.length === 0;
  return (
    <Section
      title={t("bigScreen.scene.photo")}
      actions={none || wall.read.state.kind !== "ready" ? undefined : choose}
    >
      <Awaited language={language} read={wall.read}>
        {none ? (
          <StateView art="photo" title={t("photoWall.none")} action={choose} />
        ) : (
          <Shots language={language} wall={wall.wall} change={wall.change} />
        )}
      </Awaited>
      {editing === PHOTOS ? <WallDrawer language={language} wall={wall} close={close} /> : null}
    </Section>
  );
}
