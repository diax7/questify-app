"use client";

import type { Language } from "@questify/shared";
import styles from "#src/components/onsite/onsite.module.css";
import type { useWall } from "#src/components/onsite/use-wall.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { useGrown } from "#src/components/organizer/use-grown.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { addPick, isPicked, removePick, WALL_MAX, type PickerPhoto } from "#src/lib/photo-wall.ts";
import { textFor } from "#src/lib/quests.ts";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { RemotePhoto } from "#src/ui/RemotePhoto.tsx";
import { Toolbar } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** One photo to press: on the wall with a check mark, or not. */
function Choice({
  language,
  photo,
  on,
  press,
}: Readonly<{ language: Language; photo: PickerPhoto; on: boolean; press: () => void }>) {
  const t = useTranslator(language);
  return (
    <button type="button" className={styles.shotChoice} aria-pressed={on} onClick={press}>
      <RemotePhoto
        src={photo.url}
        photoId={photo.submissionId}
        alt={t("liveOps.photoOf", { quest: textFor(photo.questTitle, language) })}
        expired={t("photo.expired")}
      />
      <span className={styles.shotMark}>{on ? <Icon name="check" /> : null}</span>
    </button>
  );
}

/**
 * The photos that can go on the wall: approved ones whose owners allowed it, the newest first. A press puts one on the
 * wall or takes it off, at once. No name stands with them (FR-636).
 */
export function WallDrawer({
  language,
  wall: { read, wall, change, photos, more, growing },
  close,
}: Readonly<{ language: Language; wall: ReturnType<typeof useWall>; close: () => void }>) {
  const t = useTranslator(language);
  const { failed } = useToast();
  const { box, came } = useGrown(photos.length);
  const grow = async (ask: NonNullable<typeof more>) => {
    if (await ask()) {
      came(photos.length);
    }
  };
  const press = (photo: PickerPhoto, on: boolean): void => {
    if (on) {
      change(removePick(wall, photo.submissionId));
    } else if (wall.length >= WALL_MAX) {
      failed(t("liveOps.wallFull"));
    } else {
      change(addPick(wall, photo));
    }
  };
  return (
    <Drawer
      language={language}
      title={t("photoWall.candidates")}
      state={
        <Badge>{t("liveOps.onWall", { count: String(wall.length), max: String(WALL_MAX) })}</Badge>
      }
      close={close}
    >
      <Awaited language={language} read={read}>
        {photos.length === 0 ? (
          <StateView art="photo" title={t("photoWall.empty")} />
        ) : (
          <div ref={box}>
            <ul className={styles.shots}>
              {photos.map((photo) => {
                const on = isPicked(wall, photo.submissionId);
                return (
                  <li key={photo.submissionId}>
                    <Choice
                      language={language}
                      photo={photo}
                      on={on}
                      press={() => press(photo, on)}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {more === null ? null : (
          <Toolbar>
            <Button disabled={growing} aria-busy={growing} onClick={() => void grow(more)}>
              {t("photoWall.more")}
            </Button>
          </Toolbar>
        )}
      </Awaited>
    </Drawer>
  );
}
