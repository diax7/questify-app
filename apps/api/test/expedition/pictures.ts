import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageUploadPath, type ImagePurpose } from "@questify/shared";
import type { Caller } from "#test/expedition/client";
import type { EventRef } from "#test/expedition/stage";

/** The live event's own pictures, made for this demo: what its team uploads, and what its players photographed. */
const FOLDER = join(import.meta.dirname, "../expedition/pictures");

export const pictureOf = (file: string): Promise<Buffer> => readFile(join(FOLDER, file));

/** The team's upload door: the new image's id, for the setting that names it. */
export async function upload(
  by: Caller,
  { orgId, eventId }: EventRef,
  purpose: ImagePurpose,
  file: string,
): Promise<string> {
  const door = imageUploadPath(orgId, eventId, purpose);
  return (await by<{ imageId: string }>("POST", door, await pictureOf(file))).imageId;
}
