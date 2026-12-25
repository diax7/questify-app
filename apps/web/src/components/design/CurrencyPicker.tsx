"use client";

import { CURRENCY_ICONS, termsInBoth, type CurrencyIcon } from "@questify/shared";
import { useId } from "react";
import { Chosen } from "#src/components/design/Chosen.tsx";
import { useDesign, useDesignFrame } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { POINTS } from "#src/components/design/WordsPanel.tsx";
import { eventPages } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { CURRENCY_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { withCurrencyIcon } from "#src/lib/terms.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { FieldGroup } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

/** What the points are called now, and the way to where that is written. */
function PointsName() {
  const { language, draft } = useDesign();
  const t = useTranslator(language);
  return (
    <p className={styles.coinName}>
      <bdi>{termsInBoth(draft.terms).currency[language].many}</bdi>
      <ButtonLink href={`${eventPages(useDesignFrame())}/texts#${POINTS}`}>
        <Icon name="edit" />
        {t("design.editName")}
      </ButtonLink>
    </p>
  );
}

/** The coin players collect, as the app draws it, and what it is called. */
export function CurrencyPicker() {
  const { language, draft, change } = useDesign();
  const t = useTranslator(language);
  const name = useId();
  const pick = (icon: CurrencyIcon) =>
    change(({ terms }) => ({ terms: withCurrencyIcon(terms, icon) }), { screen: "home" });
  return (
    <FieldGroup legend={t("design.currency")}>
      <div role="radiogroup" aria-label={t("terms.icon")} className={styles.coins}>
        {CURRENCY_ICONS.map((icon) => (
          <label
            key={icon}
            className={`${styles.choice} ${styles.coinChoice}`}
            title={t(`terms.icon.${icon}`)}
          >
            <input
              type="radio"
              name={name}
              aria-label={t(`terms.icon.${icon}`)}
              checked={draft.terms.currency.icon === icon}
              onChange={() => pick(icon)}
            />
            <img src={WEB_ART[CURRENCY_ART[icon]]} alt="" width={56} height={56} />
            <Chosen />
          </label>
        ))}
      </div>
      <PointsName />
    </FieldGroup>
  );
}
