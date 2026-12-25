"use client";

import {
  INFO_LIMITS,
  LIST_ITEMS_MAX,
  PAGE_BLOCKS_MAX,
  PAGE_BLOCK_KINDS,
  type CustomPage,
  type Language,
  type PageBlock,
} from "@questify/shared";
import { useId } from "react";
import { EntryList, type EntryNames } from "#src/components/EntryList.tsx";
import { FaultText, useFault } from "#src/components/FieldFault.tsx";
import { LinkField, TextPair } from "#src/components/HomeContentFields.tsx";
import { ImageField, useImagesOn } from "#src/components/ImageField.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { focusFieldIn } from "#src/lib/focus-field.ts";
import { emptyPage, emptyPart } from "#src/lib/home-content-editor.ts";
import { Button } from "#src/ui/Button.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Toolbar } from "#src/ui/Section.tsx";

const PART_NAMES: EntryNames = {
  earlier: "layout.part.earlier",
  later: "layout.part.later",
  remove: "layout.part.remove",
};

/** A list holds up to ten lines of up to 120 characters each, and the box takes that many. */
const LIST_BOX_MAX = LIST_ITEMS_MAX * (INFO_LIMITS.listItem + 1);

function PartEditor({
  language,
  value,
  onChange,
}: Readonly<{ language: Language; value: PageBlock; onChange: (next: PageBlock) => void }>) {
  const t = useTranslator(language);
  const noPicture = useFault("image");
  switch (value.kind) {
    case "heading":
      return (
        <TextPair
          language={language}
          field="layout.field.title"
          value={value.text}
          max={INFO_LIMITS.heading}
          onChange={(text) => onChange({ ...value, text })}
        />
      );
    case "text":
      return (
        <TextPair
          language={language}
          field="layout.field.body"
          value={value.text}
          max={INFO_LIMITS.paragraph}
          multiline
          onChange={(text) => onChange({ ...value, text })}
        />
      );
    case "list":
      return (
        <TextPair
          language={language}
          field="layout.field.items"
          value={value.items}
          max={LIST_BOX_MAX}
          multiline
          onChange={(items) => onChange({ ...value, items })}
        />
      );
    case "image":
      return (
        <>
          <ImageField
            language={language}
            purpose="picture"
            label={t("layout.part.image")}
            value={value.image === "" ? null : value.image}
            error={noPicture}
            onChange={(image) => onChange({ ...value, image: image ?? "" })}
          />
          <TextPair
            language={language}
            field="layout.part.imageAlt"
            value={value.alt}
            max={INFO_LIMITS.imageAlt}
            onChange={(alt) => onChange({ ...value, alt })}
          />
        </>
      );
    default:
      return (
        <>
          <TextPair
            language={language}
            field="layout.field.label"
            value={value.label}
            max={INFO_LIMITS.linkLabel}
            onChange={(label) => onChange({ ...value, label })}
          />
          <LinkField
            language={language}
            value={value.url}
            onChange={(url) => onChange({ ...value, url })}
          />
        </>
      );
  }
}

/** A button for each kind of part. A page with none is asked for one here. */
function AddParts({
  language,
  page,
  onChange,
}: Readonly<{ language: Language; page: CustomPage; onChange: (next: CustomPage) => void }>) {
  const t = useTranslator(language);
  const id = useId();
  const nothing = useFault("blocks");
  // An image part only where this server stores images (ADR-829).
  const imagesOn = useImagesOn();
  const kinds = PAGE_BLOCK_KINDS.filter((kind) => kind !== "image" || imagesOn);
  return (
    <>
      {nothing === undefined ? null : <FaultText id={id}>{nothing}</FaultText>}
      {kinds.map((kind, index) => (
        <Button
          key={kind}
          {...(nothing !== undefined && index === 0
            ? { "aria-invalid": true, "aria-describedby": id }
            : {})}
          onClick={() => onChange({ ...page, blocks: [...page.blocks, emptyPart(kind)] })}
        >
          {t(`layout.part.add.${kind}`)}
        </Button>
      ))}
    </>
  );
}

/**
 * The editor of the one extra page (FR-1835): a title and up to twelve parts, each a heading, a paragraph, a list or a link, in
 * the order they are shown, and a picture where this server stores images (T-613b). With no page there is a button to add one.
 */
export function PageEditor({
  language,
  page,
  onChange,
}: Readonly<{
  language: Language;
  page: CustomPage | null;
  onChange: (next: CustomPage) => void;
}>) {
  const t = useTranslator(language);
  if (page === null) {
    return (
      <Toolbar>
        <Button
          onClick={({ currentTarget }) => {
            const editor = currentTarget.closest("li");
            onChange(emptyPage());
            focusFieldIn(() => editor);
          }}
        >
          {t("layout.page.add")}
        </Button>
      </Toolbar>
    );
  }
  return (
    <>
      <TextPair
        language={language}
        field="layout.field.title"
        value={page.title}
        max={INFO_LIMITS.pageTitle}
        onChange={(title) => onChange({ ...page, title })}
      />
      <EntryList
        language={language}
        entries={page.blocks}
        limit={PAGE_BLOCKS_MAX}
        heading={(part, n) => t("layout.part", { kind: t(`layout.part.${part.kind}`), n })}
        names={PART_NAMES}
        footer={<AddParts language={language} page={page} onChange={onChange} />}
        onChange={(blocks) => onChange({ ...page, blocks })}
      >
        {(part, replace) => <PartEditor language={language} value={part} onChange={replace} />}
      </EntryList>
      {page.blocks.length < PAGE_BLOCKS_MAX ? null : (
        <Muted>{t("layout.partsFull", { max: PAGE_BLOCKS_MAX })}</Muted>
      )}
    </>
  );
}
