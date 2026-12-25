"use client";

import { termFor, type Language } from "@questify/shared";
import { Chips, Segments } from "#src/components/event/Choices.tsx";
import { Fold } from "#src/components/event/Fold.tsx";
import { ImageField } from "#src/components/ImageField.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { RewardPicture } from "#src/components/rewards/RewardPicture.tsx";
import type { RewardForm } from "#src/components/rewards/use-reward-form.ts";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import type { RewardTyped } from "#src/lib/reward-form.ts";
import { DESK_PLACE_LIMIT, firstColumn, REWARD_KINDS, SECTIONS } from "#src/lib/rewards.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field, FieldGroup, Input, Select, Textarea } from "#src/ui/Field.tsx";
import { FileButton } from "#src/ui/FileButton.tsx";
import { infoTip } from "#src/ui/info.tsx";

type Part = Readonly<{ language: Language; form: RewardForm; busy: boolean }>;

/** The reward as players will see it: the picture and, for a new one, what kind of thing it is. */
function Look({ language, form: { typed, choosesKind, set, problem }, busy }: Part) {
  const t = useTranslator(language);
  const { nameAr, nameEn, kind, section, image } = typed;
  const shown = { name: { ar: nameAr, en: nameEn }, kind, section: section || null, image };
  return (
    <>
      <ImageField
        language={language}
        purpose="picture"
        label={t("rewards.image")}
        value={image}
        disabled={busy}
        error={problem("image")}
        shown={<RewardPicture reward={shown} size={88} />}
        onChange={(next) => set({ image: next })}
      />
      {choosesKind ? (
        <Segments
          legend={t("rewards.kind")}
          info={infoTip(t, "office.kindInfo")}
          options={REWARD_KINDS.map((value) => ({ value, label: t(`office.kind.${value}`) }))}
          value={kind}
          disabled={busy}
          change={(chosen) => set({ kind: chosen })}
        />
      ) : null}
    </>
  );
}

/** A whole number, typed with the digits of any keyboard. */
function NumberTyped({
  part: { form, busy },
  field,
  label,
  placeholder,
}: Readonly<{
  part: Part;
  field: "price" | "stock" | "perPlayerLimit";
  label: string;
  placeholder?: string;
}>) {
  return (
    <Field label={label} error={form.problem(field)}>
      <Input
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={form.typed[field]}
        disabled={busy}
        onBlur={form.checked.leave(field)}
        onChange={({ target }) => form.set({ [field]: target.value })}
      />
    </Field>
  );
}

/** What it costs, and how many there are. A digital reward has as many as it has codes. */
function Counts(part: Part) {
  const { language, form } = part;
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  return (
    <FieldGroup layout="columns">
      <NumberTyped
        part={part}
        field="price"
        label={t("rewards.price", { currency: termFor(currency, language) })}
      />
      {form.typed.kind === "digital" ? null : (
        <NumberTyped part={part} field="stock" label={t("rewards.stock")} />
      )}
    </FieldGroup>
  );
}

/** The codes of a digital reward: pasted, one in each line, or from a file. */
function Codes({ language, form: { typed, checked, set, problem }, busy }: Part) {
  const t = useTranslator(language);
  const read = async (file: File | undefined) => {
    if (file !== undefined) {
      const text = await file.text();
      set({ codes: file.name.toLowerCase().endsWith(".csv") ? firstColumn(text) : text });
    }
  };
  return (
    <FieldGroup>
      <Field
        label={t("rewards.codes.label")}
        info={infoTip(t, "rewards.codes.private")}
        error={problem("codes")}
      >
        <Textarea
          dir="ltr"
          rows={5}
          spellCheck={false}
          autoComplete="off"
          value={typed.codes}
          disabled={busy}
          onBlur={checked.leave("codes")}
          onChange={({ target }) => set({ codes: target.value })}
        />
      </Field>
      <FileButton
        language={language}
        label={t("office.codesFile")}
        accept=".csv,.txt,text/csv,text/plain"
        disabled={busy}
        onChange={(picked) => void read(picked.target.files?.[0])}
      />
    </FieldGroup>
  );
}

/** Where the prize desk stands, asked with the first thing that is handed over there. */
function DeskPlace({ language, form: { typed, checked, set, problem }, busy }: Part) {
  const t = useTranslator(language);
  return (
    <TwoLanguages
      language={language}
      labels={{ ar: t("rewards.desk.locationAr"), en: t("rewards.desk.locationEn") }}
      texts={{ ar: typed.deskAr, en: typed.deskEn }}
      error={problem("desk")}
      limit={DESK_PLACE_LIMIT}
      disabled={busy}
      leave={checked.leave("desk")}
      change={(lang, text) => set(lang === "ar" ? { deskAr: text } : { deskEn: text })}
    />
  );
}

const TAGS = [
  { value: "tagNew", word: "rewards.tag.new" },
  { value: "tagLimited", word: "rewards.tag.limited" },
] as const;

/** From when until when it can be redeemed. */
function Times({ language, form: { typed, checked, set, problem }, busy }: Part) {
  const t = useTranslator(language);
  return (
    <FieldGroup layout="columns">
      <Field label={t("rewards.opensAt")} error={problem("opensAt")}>
        <DateTimeInput
          language={language}
          value={typed.opensAt}
          disabled={busy}
          onBlur={checked.leave("opensAt")}
          onChange={({ target }) => set({ opensAt: target.value })}
        />
      </Field>
      <Field label={t("rewards.closesAt")} error={problem("closesAt")}>
        <DateTimeInput
          language={language}
          value={typed.closesAt}
          disabled={busy}
          onBlur={checked.leave("closesAt")}
          onChange={({ target }) => set({ closesAt: target.value })}
        />
      </Field>
    </FieldGroup>
  );
}

/** Whether a reward uses anything that is folded away: then it stands open. */
const usesMore = ({
  descriptionAr,
  descriptionEn,
  perPlayerLimit,
  section,
  tagNew,
  tagLimited,
  opensAt,
  closesAt,
}: RewardTyped): boolean =>
  tagNew ||
  tagLimited ||
  [descriptionAr, descriptionEn, perPlayerLimit, section, opensAt, closesAt].some(
    (text) => text !== "",
  );

/** What most rewards do without: words about it, a limit for each player, its shelf, its labels and its times. */
function More(part: Part) {
  const { language, form, busy } = part;
  const t = useTranslator(language);
  const { typed, set, problem } = form;
  return (
    <Fold
      title={t("tickets.more")}
      open={usesMore(form.before) || (problem("opensAt") ?? problem("closesAt")) !== undefined}
    >
      <TwoLanguages
        language={language}
        labels={{ ar: t("rewards.descriptionAr"), en: t("rewards.descriptionEn") }}
        texts={{ ar: typed.descriptionAr, en: typed.descriptionEn }}
        limit={2000}
        rows={3}
        disabled={busy}
        change={(lang, text) =>
          set(lang === "ar" ? { descriptionAr: text } : { descriptionEn: text })
        }
      />
      <FieldGroup layout="columns">
        <NumberTyped
          part={part}
          field="perPlayerLimit"
          label={t("office.perPlayer")}
          placeholder={t("office.noLimit")}
        />
        <Field label={t("rewards.section")}>
          <Select
            value={typed.section}
            disabled={busy}
            onChange={({ target }) => set({ section: target.value as RewardTyped["section"] })}
          >
            <option value="">{t("rewards.section.none")}</option>
            {SECTIONS.map((section) => (
              <option key={section} value={section}>
                {t(`rewards.section.${section}`)}
              </option>
            ))}
          </Select>
        </Field>
      </FieldGroup>
      <Chips
        legend={t("office.labels")}
        options={TAGS.map(({ value, word }) => ({ value, label: t(word) }))}
        chosen={TAGS.map(({ value }) => value).filter((tag) => typed[tag])}
        disabled={busy}
        change={(tag, on) => set({ [tag]: on })}
      />
      <Times {...part} />
    </Fold>
  );
}

/** One reward: its picture, its name, its price and how many there are; the rest is folded away. */
export function RewardFields(part: Part) {
  const {
    language,
    form: { typed, checked, set, problem, asksDesk },
    busy,
  } = part;
  const t = useTranslator(language);
  return (
    <>
      <Look {...part} />
      <TwoLanguages
        language={language}
        labels={{ ar: t("rewards.nameAr"), en: t("rewards.nameEn") }}
        texts={{ ar: typed.nameAr, en: typed.nameEn }}
        error={problem("name")}
        limit={120}
        disabled={busy}
        leave={checked.leave("name")}
        change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
      />
      <Counts {...part} />
      {typed.kind === "digital" ? <Codes {...part} /> : null}
      {asksDesk ? <DeskPlace {...part} /> : null}
      <More {...part} />
    </>
  );
}
