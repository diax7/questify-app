"use client";

import {
  LINK_URL_MAX,
  type Language,
  type LocalText,
  type MessageKey,
  type TapAction,
} from "@questify/shared";
import { createContext, useContext, type ChangeEvent, type ReactNode } from "react";
import { useFault } from "#src/components/FieldFault.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { directionOf, otherLanguage } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, FieldGroup, Input, Select, Textarea } from "#src/ui/Field.tsx";
import { Section } from "#src/ui/Section.tsx";

/** What the quest and reward pickers offer: an id and the name the organizer knows it by. */
export type PickOption = Readonly<{ id: string; label: string }>;

export type EditorContext = Readonly<{
  language: Language;
  quests: readonly PickOption[];
  rewards: readonly PickOption[];
  /** The event's time zone, in which a countdown's moment is typed. */
  zone: string;
}>;

type TextField = Extract<
  MessageKey,
  | "layout.field.title"
  | "layout.field.subtitle"
  | "layout.field.body"
  | "layout.field.label"
  | "layout.field.message"
  | "layout.field.question"
  | "layout.field.answer"
  | "layout.field.items"
  | "layout.part.imageAlt"
>;

/** The section a block's editor sits in, under its list: the block's name and a button to close it. */
export function EditorSection({
  language,
  title,
  onClose,
  children,
}: Readonly<{ language: Language; title: string; onClose: () => void; children: ReactNode }>) {
  const t = useTranslator(language);
  return (
    <Section
      title={t("layout.editing", { item: title })}
      actions={
        <Button variant="quiet" onClick={onClose}>
          {t("layout.closeEditor")}
        </Button>
      }
    >
      {children}
    </Section>
  );
}

/** What each text is called in the content, where the check of a save names it. */
const NAMES: Readonly<Record<TextField, readonly string[]>> = {
  "layout.field.title": ["title", "text"],
  "layout.field.subtitle": ["subtitle"],
  "layout.field.body": ["body", "text", "about"],
  "layout.field.label": ["label"],
  "layout.field.message": ["message"],
  "layout.field.question": ["question"],
  "layout.field.answer": ["answer"],
  "layout.field.items": ["items"],
  "layout.part.imageAlt": ["alt"],
};

/** The one language whose boxes are drawn, where the page has a switch for it; null for both side by side. */
const WrittenContext = createContext<Language | null>(null);

/** Inside it every text has the box of this one language: the page around it has the switch for the other. */
export function WrittenIn({
  language,
  children,
}: Readonly<{ language: Language; children: ReactNode }>) {
  return <WrittenContext.Provider value={language}>{children}</WrittenContext.Provider>;
}

/**
 * The Arabic and English boxes of one text, side by side when there is room, or the one of them the page is switched to
 * (`WrittenIn`). One language is enough: an empty box shows the text that stands in for it, and a text that is missing in
 * both is asked for in the box of the page's own language, or in the only one there is.
 */
export function TextPair({
  language,
  field,
  value,
  max,
  multiline = false,
  onChange,
}: Readonly<{
  language: Language;
  field: TextField;
  value: LocalText;
  max: number;
  multiline?: boolean;
  onChange: (next: LocalText) => void;
}>) {
  const t = useTranslator(language);
  const fault = useFault(...NAMES[field]);
  const written = useContext(WrittenContext);
  const shown: readonly Language[] = written === null ? ["ar", "en"] : [written];
  return (
    <FieldGroup layout="columns">
      {shown.map((lang) => {
        const props = {
          value: value[lang],
          placeholder: value[otherLanguage(lang)],
          maxLength: max,
          dir: directionOf(lang),
          lang,
          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            onChange({ ...value, [lang]: event.target.value }),
        };
        const label = t(field, { language: t(`layout.language.${lang}`) });
        return (
          <Field
            key={lang}
            label={label}
            error={lang === (written ?? language) ? fault : undefined}
          >
            {multiline ? <Textarea {...props} rows={4} /> : <Input {...props} />}
          </Field>
        );
      })}
    </FieldGroup>
  );
}

const ACTIONS = ["none", "agenda", "maps", "shop", "quest", "link"] as const;
export type ActionKind = (typeof ACTIONS)[number];

function startOf(type: ActionKind): TapAction {
  if (type === "quest") return { type, questId: "" };
  if (type === "link") return { type, url: "" };
  return { type };
}

/** One quest or reward of the event, picked by its name. One that is gone by now stays chosen, by its id. */
export function PickField({
  language,
  label,
  field,
  value,
  options,
  onChange,
}: Readonly<{
  language: Language;
  label: string;
  /** What the choice is called in the content. */
  field: string;
  value: string;
  options: readonly PickOption[];
  onChange: (id: string) => void;
}>) {
  const t = useTranslator(language);
  const known = value === "" || options.some((option) => option.id === value);
  return (
    <Field label={label} error={useFault(field)}>
      <Select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t("layout.choose")}</option>
        {known ? null : <option value={value}>{value}</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** A web address. */
export function LinkField({
  language,
  value,
  onChange,
}: Readonly<{ language: Language; value: string; onChange: (url: string) => void }>) {
  const t = useTranslator(language);
  return (
    <Field label={t("layout.field.url")} error={useFault("url")}>
      <Input
        type="url"
        dir="ltr"
        placeholder="https://"
        maxLength={LINK_URL_MAX}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/**
 * What a tap opens: a screen, one quest, or a web link. A quick link must open something, so it has no "Nothing". `kinds`
 * narrows the choice (Questify home's banner opens nothing or a web link); every kind while it is undefined.
 */
export function ActionPicker({
  language,
  action,
  allowNone,
  quests,
  kinds,
  onChange,
}: Readonly<{
  language: Language;
  action: TapAction;
  allowNone: boolean;
  quests: readonly PickOption[];
  kinds?: readonly ActionKind[] | undefined;
  onChange: (next: TapAction) => void;
}>) {
  const t = useTranslator(language);
  return (
    <>
      <Field label={t("layout.field.action")}>
        <Select
          value={action.type}
          onChange={(event) => onChange(startOf(event.target.value as ActionKind))}
        >
          {(kinds ?? ACTIONS)
            .filter((kind) => allowNone || kind !== "none")
            .map((kind) => (
              <option key={kind} value={kind}>
                {t(`layout.action.${kind}`)}
              </option>
            ))}
        </Select>
      </Field>
      {action.type === "quest" ? (
        <PickField
          language={language}
          label={t("layout.field.quest")}
          field="questId"
          value={action.questId}
          options={quests}
          onChange={(questId) => onChange({ type: "quest", questId })}
        />
      ) : null}
      {action.type === "link" ? (
        <LinkField
          language={language}
          value={action.url}
          onChange={(url) => onChange({ type: "link", url })}
        />
      ) : null}
    </>
  );
}
