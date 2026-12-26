import type { MessageKey } from "@questify/shared";
import type { Translate } from "#src/lib/language.ts";
import { isEmail } from "#src/lib/operators.ts";

/** What is wrong with the fields of a form, by their names; a field that is in order is not in it. */
export type Faults<Name extends string = string> = Readonly<Partial<Record<Name, string>>>;

/** The least letters of an organizer's name, as the API takes it. */
const NAME_LEAST = 2;

const said = <Name extends string>(name: Name, wrong: boolean, key: MessageKey, t: Translate) =>
  (wrong ? { [name]: t(key) } : {}) as Faults<Name>;

/** What was typed in a field of a form. */
export const typedIn = (form: FormData, name: string): string => String(form.get(name) ?? "");

export const emailFault = (form: FormData, t: Translate): Faults<"email"> =>
  said("email", !isEmail(typedIn(form, "email")), "liveOps.emailWrong", t);

/** The password of an account that is there: only that it was written, for a wrong one is the API's to find. */
export const passwordFault = (form: FormData, t: Translate): Faults<"password"> =>
  said("password", typedIn(form, "password") === "", "visit.passwordMissing", t);

export const organizerFault = (form: FormData, t: Translate): Faults<"organizerName"> =>
  said(
    "organizerName",
    typedIn(form, "organizerName").trim().length < NAME_LEAST,
    "studio.organizer.nameNeeded",
    t,
  );

/** The boxes of `shown` that have to be ticked and are not. */
export const consentFaults = <Name extends string>(
  form: FormData,
  shown: readonly Name[],
  t: Translate,
): Faults<Name> =>
  Object.fromEntries(
    shown.filter((name) => !form.has(name)).map((name) => [name, t("visit.consentMissing")]),
  ) as Faults<Name>;
