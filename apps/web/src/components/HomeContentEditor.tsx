"use client";

import {
  CONTENT_LIMITS,
  QUICK_LINKS_MAX,
  QUICK_LINK_ICONS,
  cardKey,
  toInstant,
  toLocalInput,
  type CountdownCard,
  type HomeCard,
  type HomeContent,
  type HomeKey,
  type QuickLink,
  type TextCard,
} from "@questify/shared";
import { BannerSlidesEditor } from "#src/components/BannerSlidesEditor.tsx";
import { EntryList, type EntryNames } from "#src/components/EntryList.tsx";
import { FaultScope, useFault, type FieldFault } from "#src/components/FieldFault.tsx";
import {
  ActionPicker,
  PickField,
  TextPair,
  type EditorContext,
} from "#src/components/HomeContentFields.tsx";
import { ImageField } from "#src/components/ImageField.tsx";
import { PageEditor } from "#src/components/PageEditor.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { emptyLink, withImage } from "#src/lib/home-content-editor.ts";
import { Button } from "#src/ui/Button.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, Select } from "#src/ui/Field.tsx";

type EditorProps<T> = Readonly<{ value: T; onChange: (next: T) => void; context: EditorContext }>;

function LinkEditor({ value, onChange, context }: EditorProps<QuickLink>) {
  const t = useTranslator(context.language);
  return (
    <>
      <TextPair
        language={context.language}
        field="layout.field.label"
        value={value.label}
        max={CONTENT_LIMITS.linkLabel}
        onChange={(label) => onChange({ ...value, label })}
      />
      <Field label={t("layout.field.icon")}>
        <Select
          value={value.icon}
          onChange={(event) =>
            onChange({ ...value, icon: event.target.value as QuickLink["icon"] })
          }
        >
          {QUICK_LINK_ICONS.map((icon) => (
            <option key={icon} value={icon}>
              {t(`layout.icon.${icon}`)}
            </option>
          ))}
        </Select>
      </Field>
      <ActionPicker
        language={context.language}
        action={value.action}
        allowNone={false}
        quests={context.quests}
        onChange={(action) => onChange({ ...value, action })}
      />
    </>
  );
}

const LINK_NAMES: EntryNames = {
  earlier: "layout.link.earlier",
  later: "layout.link.later",
  remove: "layout.link.remove",
};

function LinksEditor({ value, onChange, context }: EditorProps<HomeContent["quickLinks"]>) {
  const t = useTranslator(context.language);
  return (
    <EntryList
      language={context.language}
      entries={value}
      limit={QUICK_LINKS_MAX}
      heading={(_link, n) => t("layout.link", { n })}
      names={LINK_NAMES}
      footer={
        <Button onClick={() => onChange([...value, emptyLink()])}>{t("layout.link.add")}</Button>
      }
      onChange={onChange}
    >
      {(link, replace) => <LinkEditor value={link} onChange={replace} context={context} />}
    </EntryList>
  );
}

function FeaturedEditor({ value, onChange, context }: EditorProps<HomeContent["featured"]>) {
  const t = useTranslator(context.language);
  return (
    <>
      <Field label={t("layout.field.kind")}>
        <Select
          value={value?.kind ?? ""}
          onChange={(event) => {
            const kind = event.target.value;
            onChange(kind === "quest" || kind === "reward" ? { kind, id: "" } : null);
          }}
        >
          <option value="">{t("layout.featured.none")}</option>
          <option value="quest">{t("layout.featured.quest")}</option>
          <option value="reward">{t("layout.featured.reward")}</option>
        </Select>
      </Field>
      {value === null ? null : (
        <>
          <PickField
            language={context.language}
            label={t("layout.field.item")}
            field="id"
            value={value.id}
            options={value.kind === "quest" ? context.quests : context.rewards}
            onChange={(id) => onChange({ ...value, id })}
          />
          <ImageField
            language={context.language}
            purpose="picture"
            label={t("image.card")}
            value={value.image ?? null}
            onChange={(image) => onChange(withImage(value, image))}
          />
        </>
      )}
    </>
  );
}

function TextCardEditor({ value, onChange, context }: EditorProps<TextCard>) {
  const t = useTranslator(context.language);
  return (
    <>
      <TextPair
        language={context.language}
        field="layout.field.title"
        value={value.title}
        max={CONTENT_LIMITS.cardTitle}
        onChange={(title) => onChange({ ...value, title })}
      />
      <TextPair
        language={context.language}
        field="layout.field.body"
        value={value.body}
        max={CONTENT_LIMITS.cardBody}
        multiline
        onChange={(body) => onChange({ ...value, body })}
      />
      <ImageField
        language={context.language}
        purpose="picture"
        label={t("image.card")}
        value={value.image ?? null}
        onChange={(image) => onChange(withImage(value, image))}
      />
    </>
  );
}

/** The moment as the zone's wall clock for a date-time field; empty while the card has none. */
const localOf = (card: CountdownCard, zone: string): string =>
  card.at === "" ? "" : toLocalInput(new Date(card.at), zone);

function CountdownEditor({ value, onChange, context }: EditorProps<CountdownCard>) {
  const t = useTranslator(context.language);
  const changeTime = (typed: string) => {
    try {
      onChange({ ...value, at: typed === "" ? "" : toInstant(typed, context.zone).toISOString() });
    } catch {
      // A half-typed date is not a moment yet; the field keeps what the last whole one was.
    }
  };
  return (
    <>
      <TextPair
        language={context.language}
        field="layout.field.label"
        value={value.label}
        max={CONTENT_LIMITS.countdownLabel}
        onChange={(label) => onChange({ ...value, label })}
      />
      <Field label={t("layout.field.at", { zone: context.zone })} error={useFault("at")}>
        <DateTimeInput
          language={context.language}
          value={localOf(value, context.zone)}
          onChange={(event) => changeTime(event.target.value)}
        />
      </Field>
      <Field label={t("layout.field.atZero")}>
        <Select
          value={value.atZero}
          onChange={(event) =>
            onChange({ ...value, atZero: event.target.value === "message" ? "message" : "hide" })
          }
        >
          <option value="hide">{t("layout.atZero.hide")}</option>
          <option value="message">{t("layout.atZero.message")}</option>
        </Select>
      </Field>
      {value.atZero === "message" ? (
        <TextPair
          language={context.language}
          field="layout.field.message"
          value={value.message}
          max={CONTENT_LIMITS.countdownMessage}
          onChange={(message) => onChange({ ...value, message })}
        />
      ) : null}
    </>
  );
}

function CardEditor({ value, onChange, context }: EditorProps<HomeCard>) {
  return value.kind === "text" ? (
    <TextCardEditor value={value} onChange={onChange} context={context} />
  ) : (
    <CountdownEditor value={value} onChange={onChange} context={context} />
  );
}

type Props = Readonly<{
  blockKey: HomeKey;
  content: HomeContent;
  context: EditorContext;
  onChange: (next: HomeContent) => void;
}>;

function BlockEditor({ blockKey, content, context, onChange }: Props) {
  const { language } = context;
  switch (blockKey) {
    case "banner":
      return (
        <BannerSlidesEditor
          language={language}
          slides={content.banner}
          quests={context.quests}
          onChange={(banner) => onChange({ ...content, banner })}
        />
      );
    case "quickLinks":
      return (
        <LinksEditor
          value={content.quickLinks}
          onChange={(quickLinks) => onChange({ ...content, quickLinks })}
          context={context}
        />
      );
    case "featured":
      return (
        <FeaturedEditor
          value={content.featured}
          onChange={(featured) => onChange({ ...content, featured })}
          context={context}
        />
      );
    case "page":
      return (
        <PageEditor
          language={language}
          page={content.page}
          onChange={(page) => onChange({ ...content, page })}
        />
      );
    default: {
      const card = content.cards.find((entry) => cardKey(entry.id) === blockKey);
      const replace = (next: HomeCard) =>
        onChange({
          ...content,
          cards: content.cards.map((entry) => (entry.id === next.id ? next : entry)),
        });
      return card === undefined ? null : (
        <CardEditor value={card} onChange={replace} context={context} />
      );
    }
  }
}

/** The blocks that hold words or links the organizer writes. A card is one of them by itself. */
export const HOME_WRITTEN = [
  "banner",
  "quickLinks",
  "featured",
  "page",
] as const satisfies readonly HomeKey[];

/**
 * The words of one Home block (FR-1828 to FR-1830, FR-1835): the banner's slides, the quick links, the featured item, one
 * card, or the extra page. It edits the page's draft, so the phone redraws as the organizer types. `fault` is what the last
 * press on Save found wrong in it, said under the field it is about.
 */
export function HomeContentEditor({
  fault,
  ...props
}: Props & Readonly<{ fault: FieldFault | null }>) {
  return (
    <FaultScope fault={fault}>
      <BlockEditor {...props} />
    </FaultScope>
  );
}
