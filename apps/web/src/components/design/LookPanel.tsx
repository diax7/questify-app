"use client";

import {
  ACCENTS,
  ACCENT_KEYS,
  CARD_LAYOUTS,
  CELEBRATIONS,
  RANKING_LAYOUTS,
  type AccentKey,
  type EventLooks,
} from "@questify/shared";
import { useId } from "react";
import { Chosen } from "#src/components/design/Chosen.tsx";
import { CurrencyPicker } from "#src/components/design/CurrencyPicker.tsx";
import { useDesign, useDesignFrame } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { OffChip, featureOnIn } from "#src/components/design/OffChip.tsx";
import { Segments, Setting } from "#src/components/design/Segments.tsx";
import { accentHex } from "#src/components/design/StylePicture.tsx";
import { StyleRow } from "#src/components/design/StyleRow.tsx";
import { ImageField, useImagesOn } from "#src/components/ImageField.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLayout, type DesignChange } from "#src/lib/design-draft.ts";
import { useRoomForPhone } from "#src/lib/use-wide.ts";
import { Button } from "#src/ui/Button.tsx";
import { Swatch } from "#src/ui/Feedback.tsx";
import { Checkbox, FieldGroup } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

const HOME = { screen: "home" } as const;

/** The colour of the event's buttons: Questify's own, or one of the few that stay readable (FR-1023). */
function ColourRow() {
  const { language, draft, change } = useDesign();
  const t = useTranslator(language);
  const name = useId();
  const choices: readonly (AccentKey | null)[] = [null, ...ACCENT_KEYS];
  return (
    <FieldGroup legend={t("design.colour")}>
      <div className={styles.colours}>
        {choices.map((accent) => (
          <label key={accent ?? "own"} className={`${styles.choice} ${styles.colour}`}>
            <input
              type="radio"
              name={name}
              checked={draft.branding.accent === accent}
              onChange={() =>
                change(({ branding }) => ({ branding: { ...branding, accent } }), HOME)
              }
            />
            <Swatch color={accentHex(accent)} />
            {t(accent === null ? "branding.accent.default" : ACCENTS[accent].label)}
            <Chosen />
          </label>
        ))}
      </div>
    </FieldGroup>
  );
}

/** The event's own pictures; only where this server stores any (ADR-829). */
function Pictures() {
  const { language, draft, change } = useDesign();
  const t = useTranslator(language);
  const put = (part: "logo" | "banner", id: string | null) =>
    change(({ branding }) => {
      const { [part]: _old, ...rest } = branding;
      return { branding: id === null ? rest : { ...rest, [part]: id } };
    }, HOME);
  return useImagesOn() ? (
    <FieldGroup legend={t("design.pictures")} layout="columns">
      <ImageField
        language={language}
        purpose="logo"
        label={t("image.logo")}
        value={draft.branding.logo ?? null}
        onChange={(id) => put("logo", id)}
      />
      <ImageField
        language={language}
        purpose="banner"
        label={t("design.cover")}
        value={draft.branding.banner ?? null}
        onChange={(id) => put("banner", id)}
      />
    </FieldGroup>
  ) : null;
}

/** How the ranking, the list of quests and the shop are drawn (FR-1832, FR-1833). */
function Views() {
  const { language, source, draft, change } = useDesign();
  const t = useTranslator(language);
  const on = featureOnIn(source);
  const { looks } = draft.layout;
  const named = <Value extends "list" | "grid" | "podium">(values: readonly Value[]) =>
    values.map((value) => ({ value, label: t(`design.${value}`) }));
  const rank = (ranking: Partial<EventLooks["ranking"]>) =>
    change(
      withLooks((now) => ({ ranking: { ...now.ranking, ...ranking } })),
      RANKING,
    );
  return (
    <FieldGroup legend={t("design.views")}>
      <Setting name={t("design.ranking")} note={<OffChip off={!on("ranking")} />}>
        <Segments
          label={t("design.ranking")}
          choices={named(RANKING_LAYOUTS)}
          value={looks.ranking.layout}
          pick={(layout) => rank({ layout })}
        />
        <Checkbox
          label={t("design.placesOnly")}
          checked={looks.ranking.scores === "rank_only"}
          onChange={({ target }) => rank({ scores: target.checked ? "rank_only" : "shown" })}
        />
      </Setting>
      <Setting name={t("design.quests")}>
        <Segments
          label={t("design.quests")}
          choices={named(CARD_LAYOUTS)}
          value={looks.quests}
          pick={(quests) =>
            change(
              withLooks(() => ({ quests })),
              { screen: "quests", view: "list" },
            )
          }
        />
      </Setting>
      <Setting name={t("design.shop")} note={<OffChip off={!on("shop")} />}>
        <Segments
          label={t("design.shop")}
          choices={named(CARD_LAYOUTS)}
          value={looks.shop}
          pick={(shop) =>
            change(
              withLooks(() => ({ shop })),
              { screen: "rewards" },
            )
          }
        />
      </Setting>
    </FieldGroup>
  );
}

const RANKING = { screen: "ranking" } as const;

/** The draft with some of its looks changed. */
const withLooks = (next: (looks: EventLooks) => Partial<EventLooks>): DesignChange =>
  inLayout((layout) => ({ ...layout, looks: { ...layout.looks, ...next(layout.looks) } }));

/** How much of the one celebration plays, and a press that plays it on the phone, which comes over the page if it must. */
function CelebrationRow() {
  const { language, draft, change, phone } = useDesign();
  const { showSheet } = useDesignFrame();
  const t = useTranslator(language);
  const room = useRoomForPhone();
  const play = () => {
    if (!room) showSheet(true);
    phone.celebrate();
  };
  return (
    <FieldGroup legend={t("design.celebration")}>
      <div className={styles.setting}>
        <Segments
          label={t("design.celebration")}
          choices={CELEBRATIONS.map((value) => ({
            value,
            label: t(`design.celebration.${value}`),
          }))}
          value={draft.layout.looks.celebration}
          pick={(celebration) => change(withLooks(() => ({ celebration })))}
        />
        <Button onClick={play}>
          <Icon name="play" />
          {t("design.play")}
        </Button>
      </div>
    </FieldGroup>
  );
}

/** What people choose first: a style for everything at once, the colour and the event's own pictures. */
export function FirstChoices() {
  return (
    <>
      <StyleRow />
      <ColourRow />
      <Pictures />
    </>
  );
}

/** How the event looks: a style for everything at once, then each part on its own. */
export function LookPanel() {
  return (
    <>
      <FirstChoices />
      <CurrencyPicker />
      <Views />
      <CelebrationRow />
    </>
  );
}
