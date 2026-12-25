"use client";

import { EVENT_STYLES, matchingStyle, type EventStyle } from "@questify/shared";
import { Chosen } from "#src/components/design/Chosen.tsx";
import { useDesign, useDesignFrame } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { StylePicture } from "#src/components/design/StylePicture.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inStyle, styledOf, withoutStyle } from "#src/lib/design-draft.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { FieldGroup } from "#src/ui/Field.tsx";
import { useToast } from "#src/ui/Toast.tsx";

const HOME = { screen: "home" } as const;

/**
 * The styles: one press sets the colour, the coin, the arrangement, the ranking and the celebration together. The one the
 * event has is marked; once anything of it was changed the look is the organizer's own, and the heading says so.
 */
export function StyleRow() {
  const { language, draft, change } = useDesign();
  const { atOnce } = useDesignFrame();
  const t = useTranslator(language);
  const toast = useToast();
  const now = styledOf(draft);
  const match = matchingStyle(now);
  const pick = (style: EventStyle) => {
    if (match?.id === style.id) return;
    change((draftNow) => inStyle(draftNow, style), HOME);
    // Saved at once, it says "Saved", with the same way back.
    if (atOnce) return;
    toast.say(t(`design.style.${style.id}`), () =>
      change((draftNow) => withoutStyle(draftNow, now), HOME),
    );
  };
  return (
    <FieldGroup
      legend={
        <span className={styles.heading}>
          {t("design.styles")}
          {match === null ? <Badge>{t("design.custom")}</Badge> : null}
        </span>
      }
    >
      <div className={styles.styles}>
        {EVENT_STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            className={styles.style}
            aria-pressed={match?.id === style.id}
            onClick={() => pick(style)}
          >
            <StylePicture style={style} />
            <span className={styles.styleName}>{t(`design.style.${style.id}`)}</span>
            {match?.id === style.id ? <Chosen /> : null}
          </button>
        ))}
      </div>
    </FieldGroup>
  );
}
