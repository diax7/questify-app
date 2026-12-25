"use client";

import type { HomeContent, HomeKey, InfoSection, PreviewPlace } from "@questify/shared";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import type { FieldFault } from "#src/components/FieldFault.tsx";
import { HomeContentEditor } from "#src/components/HomeContentEditor.tsx";
import { WrittenIn, type EditorContext } from "#src/components/HomeContentFields.tsx";
import { InfoContentEditor } from "#src/components/InfoContentEditor.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";

/** What the last press on Save found wrong with the words of one block, card or section. */
function useWrong(where: string): FieldFault | null {
  const { language, fault } = useDesign();
  const t = useTranslator(language);
  if (fault?.part !== "layout" || fault.fault.where !== where) {
    return null;
  }
  const { entry, field, says } = fault.fault;
  return { entry, field, text: t(says.key, { n: says.n }) };
}

/**
 * The words the organizer writes, and the one way to change them. A picture may come back from the server long after its
 * editor was closed: it is put in only while nothing else was written since.
 */
function useWords(seenOn: PreviewPlace) {
  const { draft, change } = useDesign();
  const { content } = draft.layout;
  const write = (next: HomeContent) =>
    change(
      ({ layout }) => (layout.content === content ? { layout: { ...layout, content: next } } : {}),
      seenOn,
    );
  return { content, write };
}

type Named = Readonly<{ ar: string | null; en: string | null }>;

/** What the pickers offer: the event's quests and rewards by their names, and its time zone for a countdown. */
function useEditorContext(): EditorContext {
  const { language, source } = useDesign();
  const { event, team } = source;
  const nameOf = (text: Named): string => text[language] ?? text.en ?? text.ar ?? "";
  return {
    language,
    zone: event.timezone,
    quests: team.categories
      .flatMap(({ quests }) => quests)
      .map(({ id, title }) => ({ id, label: nameOf(title) })),
    rewards: team.rewards.map(({ id, name }) => ({ id, label: nameOf(name) })),
  };
}

/** The words of one of Home's blocks, or of a card. */
export function HomeWords({ block }: Readonly<{ block: HomeKey }>) {
  const { phone } = useDesign();
  const { content, write } = useWords({ screen: block === "page" ? "page" : "home" });
  return (
    <WrittenIn language={phone.language}>
      <HomeContentEditor
        blockKey={block}
        content={content}
        context={useEditorContext()}
        fault={useWrong(block)}
        onChange={write}
      />
    </WrittenIn>
  );
}

/** The words of one section of the event's info page. */
export function InfoWords({ section }: Readonly<{ section: InfoSection }>) {
  const { language, phone } = useDesign();
  const { content, write } = useWords({ screen: "info" });
  return (
    <WrittenIn language={phone.language}>
      <InfoContentEditor
        language={language}
        section={section}
        content={content}
        fault={useWrong(section)}
        onChange={write}
      />
    </WrittenIn>
  );
}
