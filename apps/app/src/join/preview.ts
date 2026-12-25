import type { OfficialRules } from "@questify/shared";
import { askPublic, type Api } from "#src/api/ask-public.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import { rulesAnswer } from "#src/event/rules-api.ts";

export type PreviewQuest = Readonly<{
  id: string;
  title: Bilingual;
  description: Bilingual;
  type: string;
  points: number;
}>;

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const optionalText = (v: unknown) => typeof v === "string" || v === null;
const bilingual = (v: unknown) => record(v) && optionalText(v["ar"]) && optionalText(v["en"]);
function previewQuest(v: unknown): v is PreviewQuest {
  return (
    record(v) &&
    typeof v["id"] === "string" &&
    typeof v["type"] === "string" &&
    bilingual(v["title"]) &&
    bilingual(v["description"]) &&
    Number.isSafeInteger(v["points"])
  );
}

function readPublicQuests(body: unknown): PreviewQuest[] | null {
  if (!record(body) || !Array.isArray(body["categories"])) return null;
  const quests: PreviewQuest[] = [];
  for (const category of body["categories"]) {
    if (
      !record(category) ||
      !Array.isArray(category["quests"]) ||
      !category["quests"].every(previewQuest)
    )
      return null;
    quests.push(...category["quests"]);
  }
  return quests;
}

const under = (code: string, part: "quests" | "rules") =>
  `/v1/public/events/${encodeURIComponent(code)}/${part}`;

/** The quests anybody may look at before joining, in the event's order; null when they could not be read. */
export async function publicQuests(api: Api, code: string): Promise<PreviewQuest[] | null> {
  const answer = await askPublic(api, under(code, "quests"));
  return answer.kind === "ok" ? readPublicQuests(answer.body) : null;
}

/** The event's official rules before joining (R1); null when they could not be read. */
export async function publicRules(api: Api, code: string): Promise<OfficialRules | null> {
  const answer = rulesAnswer(await askPublic(api, under(code, "rules")));
  return answer.kind === "rules" ? answer.rules : null;
}
