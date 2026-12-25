import { isRecord } from "#src/lib/is-record.ts";

/** What a person has done to the groups of one menu: true opened, false closed. */
export type GroupChoices = Readonly<Record<string, boolean>>;

/** The choices as the browser kept them; anything it cannot read counts as none. */
export function readChoices(kept: string | null): GroupChoices {
  try {
    const value: unknown = JSON.parse(kept ?? "{}");
    return isRecord(value)
      ? Object.fromEntries(
          Object.entries(value).filter(
            (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
          ),
        )
      : {};
  } catch {
    return {};
  }
}

export type GroupsNow = Readonly<{
  choices: GroupChoices;
  /** The groups that stand open until the person says otherwise. */
  first: readonly string[];
  /** The group of the open page, if it is in one. */
  current: string | null;
  /** Whether the person closed that group on this very page. */
  shutHere: boolean;
}>;

/** The open page's group is open, whatever was chosen elsewhere, until it is closed on that page. The rest are chosen. */
export function isGroupOpen(
  key: string,
  { choices, first, current, shutHere }: GroupsNow,
): boolean {
  return key === current ? !shutHere : (choices[key] ?? first.includes(key));
}
