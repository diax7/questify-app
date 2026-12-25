import {
  checkQuestifyHome,
  homeLayoutAdminSchema,
  readQuestifyHome,
  sameQuestifyHome,
  type QuestifyHome,
} from "@questify/shared";
import { emptySlide, problemOf, type ContentFault } from "#src/lib/home-content-editor.ts";
import { laidOver, sameValue, type Typed } from "#src/lib/laid-over.ts";

/** The console's editor of Questify home (T-713, FR-1838): one document, read and saved at one address. */
export const HOME_LAYOUT_API = "/v1/admin/catalog/home-layout";

/** The layout in force and whether an earlier state can be put back. */
export type HomeLayoutRow = Readonly<{ layout: QuestifyHome; revertible: boolean }>;

/**
 * The layout the API listed, repaired (`readQuestifyHome` drops a name that is not a block and lets a missing block join the
 * end), or undefined when the body is not the expected shape, so a changed API shows the error state.
 */
export function readHomeLayout(body: unknown): HomeLayoutRow | undefined {
  const parsed = homeLayoutAdminSchema.safeParse(body);
  return parsed.success
    ? { layout: readQuestifyHome(parsed.data), revertible: parsed.data.revertible }
    : undefined;
}

/**
 * What is wrong with the draft, in the admin's words, and in which field of which slide: the first problem the shared
 * check finds (a slide with no title, a link that is not https), or null when it can be saved. Reordering and showing
 * cannot go wrong, so only the slides speak.
 */
export function bannerFault(
  draft: QuestifyHome,
): Pick<ContentFault, "entry" | "field" | "says"> | null {
  const checked = checkQuestifyHome(draft);
  const issue = checked.ok ? undefined : checked.issues[0];
  if (issue === undefined) {
    return null;
  }
  const says = problemOf(`content.${issue.path}`);
  const [part = "", place, ...rest] = issue.path.split(".");
  // A text is refused as a whole, or in one of its languages: either way it is the same field.
  const field = rest.filter((step) => step !== "ar" && step !== "en").at(-1) ?? part;
  return { entry: part === "banner" && place !== undefined ? Number(place) : null, field, says };
}

type Arranged = Pick<QuestifyHome, "order" | "hidden">;

/** Which blocks there are, in what order, and which are shown; the banner is saved from its own drawer. */
export const sameOrder = (a: Arranged, b: Arranged): boolean =>
  sameQuestifyHome({ ...a, banner: [] }, { ...b, banner: [] });

type Slides = QuestifyHome["banner"];

/** The slides that are saved: a banner without any is opened with an empty one to write in, and that one is not. */
const written = (slides: Slides): Slides =>
  slides.filter((slide) => !sameValue(slide, emptySlide()));

/**
 * The slides as typed, over slides that somebody else has saved meanwhile (`useDraft`), each in its place; one that was
 * added here comes after theirs. Once one was taken away on either side the places no longer tell them apart: then the
 * list stays as it was typed.
 */
export function slidesOver({ from, to }: Typed<Slides>, saved: Slides): Slides {
  if (sameValue(from, to)) {
    return saved;
  }
  const [was, now] = [written(from), written(saved)];
  if (to.length < was.length || now.length < was.length) {
    return to;
  }
  const theirs = now.map((slide, at) => {
    const [before, typed] = [was[at], to[at]];
    if (before === undefined || typed === undefined) {
      return slide;
    }
    // What a tap opens is one choice with its address: it goes as a whole.
    const action = sameValue(before.action, typed.action) ? slide.action : typed.action;
    return { ...laidOver({ from: before, to: typed }, slide), action };
  });
  return [...theirs, ...to.slice(was.length)];
}
