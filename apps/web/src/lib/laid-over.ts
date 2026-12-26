/**
 * What is typed in a form over something that other people can change meanwhile. Nothing is sent over a state nobody has
 * seen (`components/console/use-unchanged.ts`): what was typed is laid over the new one instead, to be looked at again.
 */

type Named = Readonly<Record<string, unknown>>;

const isNamed = (value: unknown): value is Named =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether two values hold the same. The order of their names is no part of it: the database gives them in its own. */
export function sameValue(one: unknown, other: unknown): boolean {
  if (Array.isArray(one) && Array.isArray(other)) {
    return one.length === other.length && one.every((part, at) => sameValue(part, other[at]));
  }
  if (isNamed(one) && isNamed(other)) {
    const names = Object.keys(one);
    return (
      names.length === Object.keys(other).length &&
      names.every((name) => Object.hasOwn(other, name) && sameValue(one[name], other[name]))
    );
  }
  return Object.is(one, other);
}

/** What was typed, and what stood there when it was. */
export type Typed<Draft> = Readonly<{ from: Draft; to: Draft }>;

/** What was typed, laid over what is saved by now: a field nobody typed in follows the saved one. A list goes as a whole. */
export function laidOver<Draft>({ from, to }: Typed<Draft>, saved: Draft): Draft {
  if (sameValue(from, to)) {
    return saved;
  }
  if (!isNamed(from) || !isNamed(to) || !isNamed(saved)) {
    return to;
  }
  const [was, typed]: readonly Named[] = [from, to];
  return Object.fromEntries(
    Object.entries(saved).map(([name, now]) => [
      name,
      laidOver({ from: was?.[name], to: typed?.[name] }, now),
    ]),
  ) as Draft;
}
