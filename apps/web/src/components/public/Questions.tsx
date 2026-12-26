import { HELP_GROUPS, shownHelp, type HelpPublic, type Language } from "@questify/shared";
import styles from "#src/components/public/fold.module.css";
import { directionOf, translatorFor } from "#src/lib/language.ts";
import { smallArt } from "#src/lib/site-pictures.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Section } from "#src/ui/Section.tsx";
import { Prose } from "#src/ui/Text.tsx";

type Article = HelpPublic["articles"][number];
/** A question stands right under the page's title, or under its topic. */
type Heading = "h2" | "h3";

/** One question; a press opens its answer. One that is written in the other language only is shown in that, and says so. */
function Question({
  language,
  article,
  as: Title,
}: Readonly<{ language: Language; article: Article; as: Heading }>) {
  const shown = shownHelp(article, language);
  const id = `faq-${article.id}`;
  return (
    <article
      className={styles.fold}
      aria-labelledby={id}
      lang={shown.language}
      dir={directionOf(shown.language)}
    >
      <details>
        <summary>
          <Title id={id}>{shown.question}</Title>
          {shown.language === language ? null : (
            <Badge>
              <span lang={language} dir={directionOf(language)}>
                {translatorFor(language)(`faq.onlyIn.${shown.language}`)}
              </span>
            </Badge>
          )}
        </summary>
        <Prose>{shown.answer}</Prose>
      </details>
    </article>
  );
}

type ListProps = Readonly<{ language: Language; articles: readonly Article[] }>;

const Folds = ({ language, articles, as }: ListProps & Readonly<{ as: Heading }>) => (
  <div className={styles.folds}>
    {articles.map((article) => (
      <Question key={article.id} language={language} article={article} as={as} />
    ))}
  </div>
);

/** The published questions in the order the team gave them (FR-1782): one list, or one for each topic from the second on. */
export function Questions({ language, articles }: ListProps) {
  const topics = HELP_GROUPS.map((group) => ({
    group,
    asked: articles.filter((article) => (article.group ?? "question") === group),
  })).filter(({ asked }) => asked.length > 0);
  if (topics.length < 2) return <Folds language={language} articles={articles} as="h2" />;
  return topics.map(({ group, asked }) => (
    <Section
      look="section"
      key={group}
      title={
        <span className={styles.topic}>
          <ArtImage src={smallArt(`help-${group}`)} width={48} height={48} />
          {translatorFor(language)(`visit.topic.${group}`)}
        </span>
      }
    >
      <Folds language={language} articles={asked} as="h3" />
    </Section>
  ));
}
