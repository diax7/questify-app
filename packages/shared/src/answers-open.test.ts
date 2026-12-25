import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import * as shared from "#src/index";

/**
 * An app on a phone meets a newer server every week. A closed shape (`z.strictObject`) refuses the whole answer on the
 * day the server adds one field, and the screen then blames the connection. So every shape the app reads is open
 * all the way down: it keeps what it knows and drops the rest.
 */
const APP = join(import.meta.dirname, "..", "..", "..", "apps", "app");
const SHARED = new Map<string, unknown>(Object.entries(shared));

/**
 * A list of values is as closed as a closed shape: the first new value in it makes every installed app refuse the whole
 * answer. These are the lists the app holds to. Before one of them grows, or a new one joins: let the field do without
 * the value (`.catch(null)`, plain text), or raise the minimum version with it (the 426 answer). Then change this table.
 */
const HELD: Readonly<Record<string, string>> = {
  "achievement tier": "bronze|silver|gold",
  "amenity on a map": "prayer|toilets|food|info|first_aid",
  "answer to a rating": "up|down|skip",
  "board of the Questify ranking": "lifetime|month",
  "event status": "draft|scheduled|live|ended|archived",
  "event status in For you": "scheduled|live",
  "kind of item": "character|frame|title",
  "language of a word game": "ar|en",
  "letters of a word game": "5",
  "outcome of a session's registration": "registered|overlap",
  "pin on a map": "section|booth|quest|amenity",
  "player's place in an event": "active|left|removed|banned",
  "quest's state on a map": "done|not_live|paused|locked|not_yet|closed|open",
  "ranking of an event": "live|pending|final|unranked",
  "ranking in a recap": "final|pending|unranked",
  "session access": "open|registration",
  "session kind": "talk|workshop|activity",
  "session status": "open|available|registered|full|closed",
  "shop window": "not_open|open|closed",
  "source of an item": "level|event|questify|achievement",
  "sponsor tag": "quest|category|reward",
  "sponsor tier": "platinum|gold|silver|bronze|partner",
  "why a daily answer is refused":
    "period_over|changed|out_of_order|answered|attempt_taken|finished|other_language",
  "why a guess is refused": "length|letters|not_a_word",
};

type Def = Readonly<Record<string, unknown>>;

const defOf = (value: unknown): Def | undefined =>
  value instanceof z.ZodType ? (value.def as unknown as Def) : undefined;

/** Every shape directly inside another one, with its name when it is a field of an object. */
function partsOf(def: Def): [string, unknown][] {
  const fields = def["type"] === "object" ? Object.entries(def["shape"] as object) : [];
  const later = def["type"] === "lazy" ? [(def["getter"] as () => unknown)()] : [];
  const rest = [...Object.values(def).flat(), ...later].filter((part) => defOf(part) !== undefined);
  return [
    ...fields.map(([name, part]): [string, unknown] => [`.${name}`, part]),
    ...rest.map((part): [string, unknown] => ["", part]),
  ];
}

/** What `look` finds in a shape and in everything inside it, at any depth. Where it answers null, it goes no deeper. */
function inside<T>(
  schema: unknown,
  path: string,
  look: (def: Def, path: string) => readonly T[] | null,
  seen = new Set<unknown>(),
): T[] {
  const def = defOf(schema);
  if (def === undefined || seen.has(schema)) return [];
  seen.add(schema);
  const found = look(def, path);
  if (found === null) return [];
  const parts = partsOf(def);
  return [...found, ...parts.flatMap(([name, part]) => inside(part, `${path}${name}`, look, seen))];
}

const isClosed = (def: Def): boolean =>
  def["type"] === "object" && defOf(def["catchall"])?.["type"] === "never";

/** The path of every closed object in a shape. */
const closedIn = (schema: unknown, path: string): string[] =>
  inside(schema, path, (def, at) => (isClosed(def) ? [at] : []));

/** The values a field holds to; a yes or no never grows. Null where the field can do without a value it does not know. */
function valuesOf(def: Def): readonly unknown[] | null {
  if (def["type"] === "catch") return null;
  if (def["type"] === "enum") return Object.values(def["entries"] as object);
  if (def["type"] !== "literal") return [];
  return (def["values"] as unknown[]).filter((value) => typeof value !== "boolean");
}

/** Every list of values in a shape, as `a|b|c`. The names a union tells its kinds apart by are one list. */
function listsIn(schema: unknown): string[] {
  const lists = new Map<string, unknown[]>();
  inside(schema, "", (def, at) => {
    const values = valuesOf(def);
    if (values !== null && values.length > 0) lists.set(at, [...(lists.get(at) ?? []), ...values]);
    return values;
  });
  return [...lists.values()].map((values) => values.join("|"));
}

/** The names of the shared shapes the app's own code uses. */
function shapesTheAppReads(): string[] {
  const sources = ["app", "src"].flatMap((folder) =>
    readdirSync(join(APP, folder), { withFileTypes: true, recursive: true })
      .filter((file) => file.isFile() && /(?<!\.test)\.tsx?$/.test(file.name))
      .map((file) => readFileSync(join(file.parentPath, file.name), "utf8")),
  );
  const names = sources.flatMap((source) => source.match(/\b[a-z][A-Za-z]*Schema\b/g) ?? []);
  return [...new Set(names)].filter((name) => SHARED.has(name)).sort();
}

describe("the answers the app reads", () => {
  const names = shapesTheAppReads();

  it("are found in the app's own code", () => {
    expect(names.length).toBeGreaterThan(30);
    expect(names).toContain("notificationListSchema");
  });

  it.each(names)("%s takes an answer with more in it than this build knows", (name) => {
    expect(closedIn(SHARED.get(name), name)).toEqual([]);
  });

  it.each(names)("%s holds to no list of values that is not in the table above", (name) => {
    const held = new Set(Object.values(HELD));
    expect(listsIn(SHARED.get(name)).filter((list) => !held.has(list))).toEqual([]);
  });

  it("the check sees a closed object at any depth", () => {
    const closed = z.strictObject({ a: z.string() });
    expect(closedIn(closed, "s")).toEqual(["s"]);
    expect(closedIn(z.object({ rows: z.array(closed.nullable()) }), "s")).toEqual(["s.rows"]);
    expect(closedIn(z.object({ a: z.string() }).or(closed), "s")).toEqual(["s"]);
    expect(closedIn(z.object({ one: z.lazy(() => closed).optional() }), "s")).toEqual(["s.one"]);
    expect(closedIn(z.record(z.string(), closed), "s")).toEqual(["s"]);
    expect(closedIn(z.object({ a: z.object({ b: z.string() }) }), "s")).toEqual([]);
    expect(closedIn(z.object({ a: closed.nullable().catch(null) }), "s")).toEqual(["s.a"]);
  });

  it("the check sees a list of values at any depth, and none where a new value does no harm", () => {
    const tier = z.enum(["low", "high"]);
    expect(listsIn(z.object({ rows: z.array(z.object({ tier })).max(3) }))).toEqual(["low|high"]);
    const kinds = z
      .object({ kind: z.literal("a") })
      .or(z.object({ kind: z.literal("b"), on: z.literal(true) }));
    expect(listsIn(z.object({ from: kinds.nullable() }))).toEqual(["a|b"]);
    expect(listsIn(z.object({ tier: tier.nullable().catch(null), name: z.string() }))).toEqual([]);
  });
});
