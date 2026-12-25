// What an environment file of ops/cranl switches on, held to the one list of settings the kit of our own server uses too
// (ops/server/settings.json): names nothing reads, names every environment needs, secrets written in the open, and the
// features that are off because theirs are missing. It speaks of names and never of a value.
import { readFileSync } from "node:fs";

/** What one app reads from its environment: the name it has there, what it is needed for, and whether it is a secret. */
const readBy = (app, { settings }) =>
  settings.flatMap(({ name, need, secret, to = [] }) =>
    to
      .map((target) => target.split(":"))
      .filter(([where]) => where === app)
      .map(([, there]) => ({ name: there ?? name, need, secret })),
  );

/** The settings of one app that should not be there. */
function strangers(app, env, catalogue) {
  const known = new Set(readBy(app, catalogue).map((one) => one.name));
  return Object.keys(env)
    .filter((name) => !known.has(name) && catalogue.elsewhere[name] === undefined)
    .map((name) => `${app} ${name}: ${catalogue.never[name] ?? "nothing reads it"}`);
}

/** The secrets of one app whose value stands in the file, which everybody can read. */
const inTheOpen = (app, env, catalogue) =>
  readBy(app, catalogue)
    .filter(({ name, secret }) => secret && (typeof env[name] === "string" || env[name]?.template))
    .map(({ name }) => `${app} ${name}: never its value; write {"secret": "operator"}`);

/**
 * Compares a checked environment file with the list of settings.
 *
 * @param {any} spec
 * @param {any} catalogue
 * @returns {{ problems: string[], off: { title: string, off: string, missing: string[] }[] }}
 */
export function checkSettings(spec, catalogue) {
  const apps = Object.entries(spec.apps);
  const missing = apps.flatMap(([app, { env }]) =>
    readBy(app, catalogue)
      .filter(({ name }) => env[name] === undefined)
      .map(({ name, need }) => ({ name: `${app} ${name}`, need })),
  );
  const without = (need) => missing.filter((one) => one.need === need).map((one) => one.name);
  return {
    problems: [
      ...apps.flatMap(([app, { env }]) => strangers(app, env, catalogue)),
      ...apps.flatMap(([app, { env }]) => inTheOpen(app, env, catalogue)),
      ...without("always").map((name) => `${name}: missing`),
    ],
    off: catalogue.features
      .map(({ key, title, off }) => ({ title, off, missing: without(key) }))
      .filter((feature) => feature.missing.length > 0),
  };
}

/** Prints the comparison; true when nothing has to be mended. A feature that is off is not a fault. */
export function reportSettings(spec, cataloguePath, print) {
  const { problems, off } = checkSettings(spec, JSON.parse(readFileSync(cataloguePath, "utf8")));
  for (const { title, off: effect, missing } of off) {
    print(`OFF   ${title}. ${effect}`);
    print(`      Needs: ${missing.join(", ")}`);
  }
  for (const problem of problems) print(`STOP  ${problem}`);
  print(
    problems.length === 0
      ? `Everything Questify needs is named in ops/cranl/${spec.environment}.json.`
      : `${problems.length} to mend in ops/cranl/${spec.environment}.json.`,
  );
  return problems.length === 0;
}
