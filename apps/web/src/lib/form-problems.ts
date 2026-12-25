import type { MessageKey } from "@questify/shared";

/** What is said under a field of a form: its text, and the numbers in it. */
export type Wrong = Readonly<{ says: MessageKey; numbers?: Readonly<Record<string, number>> }>;

/** What is wrong with a form, by field. */
export type Problems<Field extends string> = Readonly<Partial<Record<Field, Wrong>>>;

/** What a check found, field by field. */
export type Found<Field extends string> = readonly (readonly [Field, Wrong])[];

export type Limits = Readonly<{ min: number; max: number }>;

/** A check that found nothing. */
export const NONE: readonly never[] = [];

export const outside = ({ min, max }: Limits): Wrong => ({
  says: "editors.wrong.range",
  numbers: { min, max },
});

/** A number that is not a whole one inside its limits. */
export const range = <Field extends string>(
  field: Field,
  value: unknown,
  limits: Limits,
): Found<Field> =>
  typeof value === "number" && Number.isInteger(value) && value >= limits.min && value <= limits.max
    ? NONE
    : [[field, outside(limits)]];

/** What is said under each field: the first of what was found about it. */
export const firstOfEach = <Field extends string>(found: Found<Field>): Problems<Field> =>
  Object.fromEntries(found.toReversed()) as Problems<Field>;
