"use client";

import {
  ACCENTS,
  asWritten,
  termsInBoth,
  type EventTextKey,
  type Language,
  type LayoutList,
  type MessageKey,
} from "@questify/shared";
import type { ReactNode } from "react";
import { Dock } from "#src/components/design/BarOrder.tsx";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { accentHex } from "#src/components/design/StylePicture.tsx";
import { WORD_NAMES } from "#src/components/design/WordPair.tsx";
import { useNames } from "#src/components/design/WordsPanel.tsx";
import { useTeamImageSrc } from "#src/components/ImageField.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { CURRENCY_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { nameInBar } from "#src/lib/design-draft.ts";
import { homeLabel, isUnwritten } from "#src/lib/home-content-editor.ts";
import { directionOf } from "#src/lib/language.ts";
import { listedHome } from "#src/lib/layout-editor.ts";
import { FORMS, WORDS } from "#src/lib/terms.ts";
import { Swatch } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { FactList, Section } from "#src/ui/Section.tsx";

const LANGUAGES: readonly Language[] = ["ar", "en"];

/** A picture of the event, or nothing where it has none. */
function Picture({ id, label }: Readonly<{ id: string | undefined; label: string }>) {
  const src = useTeamImageSrc(id);
  return src === null ? null : <img className={styles.fixedPicture} src={src} alt={label} />;
}

const Fact = ({ name, children }: Readonly<{ name: string; children: ReactNode }>) => (
  <>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </>
);

/** How an archived event looked. */
export function LookFixed() {
  const { language, draft } = useDesign();
  const t = useTranslator(language);
  const { branding, terms, layout } = draft;
  const { ranking, quests, shop, celebration } = layout.looks;
  const colour =
    branding.accent === null ? "branding.accent.default" : ACCENTS[branding.accent].label;
  const views: readonly (readonly [MessageKey, MessageKey])[] = [
    ["design.ranking", `design.${ranking.layout}`],
    ["design.quests", `design.${quests}`],
    ["design.shop", `design.${shop}`],
    ["design.celebration", `design.celebration.${celebration}`],
  ];
  return (
    <FactList label={t("design.look")}>
      <Fact name={t("design.colour")}>
        <Swatch color={accentHex(branding.accent)} />
        {t(colour)}
      </Fact>
      <Fact name={t("design.currency")}>
        <img
          className={styles.fixedCoin}
          src={WEB_ART[CURRENCY_ART[terms.currency.icon]]}
          alt=""
          width={28}
          height={28}
        />
        <bdi>{termsInBoth(terms).currency[language].many}</bdi>
      </Fact>
      {views.map(([name, look]) => (
        <Fact key={name} name={t(name)}>
          {t(look)}
        </Fact>
      ))}
      <Fact name={t("design.pictures")}>
        <Picture id={branding.logo} label={t("image.logo")} />
        <Picture id={branding.banner} label={t("design.cover")} />
      </Fact>
    </FactList>
  );
}

/** What players saw of a list, in its order. */
function Shown<Key extends string>({
  title,
  list: { order, hidden },
  nameOf,
}: Readonly<{ title: string; list: LayoutList<Key>; nameOf: (key: Key) => string }>) {
  const { language, draft } = useDesign();
  const { content } = draft.layout;
  return (
    <Section title={title}>
      <List ordered label={title}>
        {order
          .filter((key) => !hidden.includes(key) && !isUnwritten(key, content))
          .map((key) => (
            <ListRow key={key} language={language} title={nameOf(key)} />
          ))}
      </List>
    </Section>
  );
}

/** What stood where in an archived event's app. */
export function LayoutFixed() {
  const { language, draft } = useDesign();
  const t = useTranslator(language);
  const { home, info, content } = draft.layout;
  return (
    <>
      <Section title={t("layout.bar")}>
        <Dock />
      </Section>
      <Shown
        title={t("layout.home")}
        list={{ ...home, order: listedHome(home) }}
        nameOf={(key) => homeLabel(key, content, language, t)}
      />
      <Shown
        title={t("layout.info")}
        list={info}
        nameOf={(section) => t(`layout.info.${section}.title`)}
      />
    </>
  );
}

/** The same words in both languages, each in its own direction; once where only one of them is written. */
const both = (textIn: (language: Language) => string): ReactNode => {
  const texts = asWritten({ ar: textIn("ar"), en: textIn("en") });
  return LANGUAGES.filter((language) => texts[language] !== "").map((language) => (
    <bdi key={language} lang={language} dir={directionOf(language)}>
      {texts[language]}
    </bdi>
  ));
};

/** What an archived event called things. */
export function WordsFixed() {
  const { language, draft } = useDesign();
  const t = useTranslator(language);
  const { bar, pages } = useNames();
  const words = termsInBoth(draft.terms);
  const said = (title: MessageKey, names: readonly EventTextKey[]) => (
    <Section title={t(title)}>
      <FactList label={t(title)}>
        {names.map((name) => (
          <Fact key={name} name={t(name)}>
            <span className={styles.fixed}>{both((spoken) => nameInBar(draft, spoken, name))}</span>
          </Fact>
        ))}
      </FactList>
    </Section>
  );
  return (
    <>
      {said("design.barNames", bar)}
      {said("design.pages", pages)}
      <Section title={t("terms.title")}>
        <FactList label={t("terms.title")}>
          {WORDS.map((word) => (
            <Fact key={word} name={t(WORD_NAMES[word])}>
              <span className={styles.fixed}>
                {both((spoken) => FORMS.map((form) => words[word][spoken][form]).join(" · "))}
              </span>
            </Fact>
          ))}
        </FactList>
      </Section>
    </>
  );
}
