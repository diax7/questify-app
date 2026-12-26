"use client";

import type { Language, MessageKey } from "@questify/shared";
import styles from "#src/components/codes/codes.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { downloadBlob } from "#src/lib/download-text.ts";
import { directionOf } from "#src/lib/language.ts";
import { nameOfCode, signId, type PrintedCode } from "#src/lib/qr-codes.ts";
import { qrPngFile, qrSvgFile } from "#src/lib/qr.ts";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { QrImage } from "#src/ui/QrImage.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";

/** A sign is for everybody who passes: every language its words are written in, Arabic first, each on a line of its own. */
const LANGUAGES = ["ar", "en"] as const;

function InBoth({ text }: Readonly<{ text: PrintedCode["title"] }>) {
  return LANGUAGES.filter((lang) => text[lang] !== null).map((lang) => (
    <span key={lang} lang={lang} dir={directionOf(lang)}>
      {text[lang]}
    </span>
  ));
}

/** What a sign is for. */
const PURPOSES: Readonly<Record<PrintedCode["kind"], MessageKey>> = {
  quest: "editors.codes.forQuest",
  step: "editors.codes.forStamp",
  secret: "editors.codes.forCategory",
};

/** What the sign is for, over its code: a stage and its quest can have one name, and nobody hangs up the wrong one. */
function Purpose({ kind }: Pick<PrintedCode, "kind">) {
  const inArabic = useTranslator("ar");
  const inEnglish = useTranslator("en");
  const says = PURPOSES[kind];
  return (
    <p className={styles.purpose} data-kind={kind}>
      <InBoth text={{ ar: inArabic(says), en: inEnglish(says) }} />
    </p>
  );
}

/** What stands on the paper: what it is for, the code, the place or the quest it belongs to, and which print it is. */
function Paper({ language, code }: Readonly<{ language: Language; code: PrintedCode }>) {
  const t = useTranslator(language);
  const { kind, title, step, stage, version, url } = code;
  const name = nameOfCode(code, language);
  return (
    <div className={styles.paper}>
      <Purpose kind={kind} />
      <QrImage
        text={url}
        label={t(kind === "secret" ? "codes.secretFor" : "codes.codeFor", { name })}
      />
      <div className={styles.words}>
        <strong className={styles.name}>
          <InBoth text={step ?? title} />
        </strong>
        {step === null ? null : (
          <span className={styles.about}>
            <InBoth text={title} />
          </span>
        )}
        <span className={styles.about}>
          {kind === "secret" ? (
            <span>
              {t("editors.trail.secret")} {infoTip(t, "codes.secretHint")}
            </span>
          ) : (
            <InBoth text={stage} />
          )}
        </span>
        <span className={styles.about}>{t("codes.version", { version })}</span>
      </div>
    </div>
  );
}

const saveDrawing = (name: string, url: string) =>
  downloadBlob(`${name}.svg`, new Blob([qrSvgFile(url)], { type: "image/svg+xml" }));

/** A picture opens everywhere; a browser that cannot make one gives the drawing. */
async function savePicture(name: string, url: string): Promise<void> {
  const picture = await qrPngFile(url);
  return picture === null ? saveDrawing(name, url) : downloadBlob(`${name}.png`, picture);
}

/** One code as the sign it is printed as, with what can be done with it under the paper. */
export function CodeSign({
  language,
  code,
  alone,
  print,
  replace,
}: Readonly<{
  language: Language;
  code: PrintedCode;
  /** It is the one sign that is printed now. */
  alone: boolean;
  print: () => void;
  /** Left out once nobody can scan it any more. */
  replace: (() => void) | undefined;
}>) {
  const t = useTranslator(language);
  const name = nameOfCode(code, language);
  // In a folder the files of one purpose stand together.
  const file = `${t(PURPOSES[code.kind])} - ${name}`;
  return (
    <li id={signId(code)} tabIndex={-1} className={styles.sign} data-alone={alone ? "" : undefined}>
      <Paper language={language} code={code} />
      <div className={styles.tools}>
        <Button
          size="sm"
          aria-label={t("liveOps.rowAction", { action: t("editors.codes.png"), name })}
          onClick={() => void savePicture(file, code.url)}
        >
          <Icon name="download" />
          {t("editors.codes.png")}
        </Button>
        <RowMenu
          language={language}
          title={name}
          items={[
            { label: t("codes.printQr"), icon: "printer", reads: true, select: print },
            {
              label: t("codes.download"),
              icon: "download",
              reads: true,
              select: () => saveDrawing(file, code.url),
            },
            replace !== undefined && {
              label: t("editors.codes.replace"),
              icon: "scan",
              danger: true,
              select: replace,
            },
          ]}
        />
      </div>
    </li>
  );
}
