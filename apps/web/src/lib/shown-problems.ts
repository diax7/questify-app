/**
 * What a form says is wrong: of all that is, only the fields the person has moved on from, or every one of them once Save
 * was pressed. Never before that.
 */
export const shownProblems = <Problems extends Readonly<Record<string, unknown>>>(
  found: Problems,
  seen: ReadonlySet<string>,
): Problems =>
  Object.fromEntries(Object.entries(found).filter(([field]) => seen.has(field))) as Problems;
