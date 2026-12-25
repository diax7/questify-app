import { z } from "zod";
import { SPONSOR_TIERS } from "#src/sponsors/sponsors";

/**
 * What a paired big screen reads for the scenes of ruling R17 (`GET /v1/device/screen/:scene`), and what the device's
 * own state says about the event code. Every scene answers an object whose `shut` is null, or the reason nothing shows.
 */

/** The scenes a team can pick, in the order the picker lists them. */
export const SCREEN_SCENES_OFFERED = [
  "ranking",
  "join",
  "community",
  "poll",
  "photo",
  "sponsors",
] as const;
/** What an event shows until its team picks something else. */
export const SCREEN_SCENES_DEFAULT = ["ranking", "join", "community", "poll", "sponsors"] as const;

/**
 * Why the join scene shows no code: the event ended, the big screen add-on is off, neither the QR nor the link may be
 * used, or nobody can join yet (a draft).
 */
export const JOIN_SCENE_REASONS = ["event_ended", "feature_off", "join_off", "not_open"] as const;

/**
 * The join scene. `code` goes into the QR and its link. It is printed as text only when the device state's `join` is set:
 * an event can allow the QR and the link and refuse a typed code.
 */
export const joinSceneSchema = z.union([
  z.object({ shut: z.null(), code: z.string() }),
  z.object({ shut: z.enum(JOIN_SCENE_REASONS), closed: z.enum(JOIN_SCENE_REASONS) }),
]);
export type JoinScene = z.infer<typeof joinSceneSchema>;

/** The sponsors scene, the highest tier first. `logo` is a short-lived address, null for a sponsor without a picture. */
export const sponsorsSceneSchema = z.union([
  z.object({
    shut: z.null(),
    sponsors: z.array(
      z.object({
        name: z.object({ ar: z.string(), en: z.string() }),
        tier: z.enum(SPONSOR_TIERS),
        logo: z.string().nullable(),
      }),
    ),
  }),
  z.object({ shut: z.string() }),
]);
export type SponsorsScene = z.infer<typeof sponsorsSceneSchema>;
