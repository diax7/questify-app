import { readFile } from "node:fs/promises";
import type { Client } from "pg";

const PART = 5000;

/**
 * The words a guess is checked against, for the whole game: until they are in, only the planned answers count. They
 * take about a minute, so they load behind the running preview. The console's own import checks each word four times,
 * minutes for the Arabic list; here the table's check does it once.
 */
export async function loadWordLists(owner: Client): Promise<void> {
  for (const language of ["en", "ar"]) {
    const file = new URL(`../../../../data/word-lists/guess-list-${language}.txt`, import.meta.url);
    const words = (await readFile(file, "utf8")).split("\n").filter((word) => word !== "");
    for (let from = 0; from < words.length; from += PART) {
      await owner.query(
        "INSERT INTO word_guess_list (language, word) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
        [language, words.slice(from, from + PART)],
      );
    }
  }
}
