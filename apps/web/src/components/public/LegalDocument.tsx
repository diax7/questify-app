import type { Language, LegalText } from "@questify/shared";
import type { ReactNode } from "react";
import folds from "#src/components/public/fold.module.css";
import styles from "#src/components/public/legal.module.css";
import { directionOf, translatorFor } from "#src/lib/language.ts";
import {
  legalParts,
  publishedDay,
  type LegalBlock,
  type LegalSection,
  type ShownLegal,
} from "#src/lib/legal.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";

type TableBlock = Extract<LegalBlock, { kind: "table" }>;

/** A table where there is room for one; on a phone each row is a card that names its columns. It scrolls by keyboard too. */
function Table({ head, rows }: TableBlock) {
  return (
    <div className={styles.table} role="group" aria-label={head.join(" · ")} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row" data-name={head[0]}>
                {first}
              </th>
              {rest.map((cell, index) => (
                <td key={`${index}-${cell}`} data-name={head[index + 1]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Block({ block }: Readonly<{ block: LegalBlock }>) {
  switch (block.kind) {
    case "heading":
      return <h3>{block.text}</h3>;
    case "paragraph":
      return <p>{block.text}</p>;
    case "list":
      return (
        <ul>
          {block.items.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      );
    case "table":
      return <Table {...block} />;
  }
}

const Blocks = ({ blocks }: Readonly<{ blocks: readonly LegalBlock[] }>) =>
  // The text never changes while the page is open, so a block's place is its name.
  blocks.map((block, index) => <Block key={`${index}-${block.kind}`} block={block} />);

/** The way to each section: folded above the text on a phone, beside it where there is room. */
function Contents({
  name,
  sections,
  text,
}: Readonly<{
  name: string;
  sections: readonly LegalSection[];
  text: Readonly<{ lang: Language; dir: "ltr" | "rtl" }>;
}>) {
  return (
    <nav className={`${folds.folds} ${styles.contents}`} aria-label={name}>
      <div className={folds.fold}>
        <details>
          <summary>
            <span>{name}</span>
          </summary>
          <ul {...text}>
            {sections.map(({ id, title }) => (
              <li key={id}>
                <AppLink href={`#${id}`}>{title}</AppLink>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </nav>
  );
}

/**
 * A published document (console-public (f)): its name and version, the way to its sections, and its text. One that is
 * published in the other language only is shown in that, and says so.
 */
export function LegalDocument({
  language,
  name,
  legal,
  shown,
  children,
}: Readonly<{
  language: Language;
  name: string;
  legal: LegalText;
  shown: ShownLegal;
  /** What belongs under the text: the way to delete an account, under the privacy policy. */
  children?: ReactNode;
}>) {
  const t = translatorFor(language);
  const { lead, sections } = legalParts(shown.text);
  const text = { lang: shown.language, dir: directionOf(shown.language) };
  return (
    <div className={styles.document}>
      <PageHeader
        title={name}
        state={
          shown.language === language ? null : <Badge>{t(`faq.onlyIn.${shown.language}`)}</Badge>
        }
        meta={t("visit.version", {
          version: legal.version,
          date: publishedDay(legal.publishedAt, language),
        })}
      />
      {sections.length > 2 ? (
        <Contents name={t("visit.contents")} sections={sections} text={text} />
      ) : null}
      <div className={styles.text}>
        <article {...text}>
          <Blocks blocks={lead} />
          {sections.map(({ id, title, blocks }) => (
            <section key={id} id={id}>
              <h2>{title}</h2>
              <Blocks blocks={blocks} />
            </section>
          ))}
        </article>
        {children}
      </div>
    </div>
  );
}
