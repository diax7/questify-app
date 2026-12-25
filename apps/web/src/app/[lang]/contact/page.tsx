import {
  whatsappLink,
  type Language,
  type MessageKey,
  type SupportContact,
} from "@questify/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { webConfig } from "#src/lib/config.ts";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { fetchSupportContact } from "#src/lib/legal-api.ts";
import { openPage } from "#src/lib/page-metadata.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  openPage((await params).lang, {
    path: "/contact",
    title: "contact.title",
    says: "visit.meta.contact",
  });

type Way = Readonly<{ icon: IconName; name: MessageKey; address: string; href: string }>;

/** The ways to reach support that are set, in the order the page lists them. */
function waysToReach({ whatsapp, phone, email }: SupportContact): readonly Way[] {
  return [
    whatsapp === null
      ? null
      : {
          icon: "chat" as const,
          name: "contact.whatsapp" as const,
          address: whatsapp,
          href: whatsappLink(whatsapp),
        },
    phone === null
      ? null
      : {
          icon: "phone" as const,
          name: "contact.phone" as const,
          address: phone,
          href: `tel:${phone}`,
        },
    email === null
      ? null
      : {
          icon: "mail" as const,
          name: "contact.email" as const,
          address: email,
          href: `mailto:${email}`,
        },
  ].filter((way) => way !== null);
}

/** The email address alone: what it is, and the button that writes to it. */
function EmailOnly({ language, way }: Readonly<{ language: Language; way: Way }>) {
  const t = translatorFor(language);
  return (
    <div data-testid="contact-ways">
      <StateView
        size="page"
        art="service-bell"
        title={t("contact.title")}
        fact={<bdi dir="ltr">{way.address}</bdi>}
        action={
          <ButtonLink variant="primary" href={way.href}>
            <Icon name="mail" />
            {t("visit.emailUs")}
          </ButtonLink>
        }
      />
    </div>
  );
}

function Ways({ language, ways }: Readonly<{ language: Language; ways: readonly Way[] }>) {
  const t = translatorFor(language);
  const [first] = ways;
  if (first?.name === "contact.email") return <EmailOnly language={language} way={first} />;
  return (
    <>
      <PageHeader title={t("contact.title")} />
      <div data-testid="contact-ways">
        <List label={t("contact.title")}>
          {ways.map((way) => (
            <ListRow
              key={way.name}
              language={language}
              icon={way.icon}
              title={way.address}
              href={way.href}
              facts={[t(way.name)]}
            />
          ))}
        </List>
      </div>
    </>
  );
}

/**
 * The contact page the app's Settings opens (FR-1707): the WhatsApp number, phone number and email an admin set in the
 * console (T-706, FR-1731), only those that are set. The company's address and registration are a release gate in
 * STORE_COMPLIANCE §4 (T-807).
 */
export default async function ContactPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const t = translatorFor(lang);
  const contact = await fetchSupportContact({ apiOrigin: webConfig().apiOrigin });
  const ways = contact === undefined ? undefined : waysToReach(contact);
  return (
    <AppShell area="public" language={lang} path="/contact" narrow>
      {ways === undefined ? (
        <FailedPage language={lang} />
      ) : ways.length === 0 ? (
        <StateView
          size="page"
          art="service-bell"
          title={t("visit.noContact")}
          action={
            <ButtonLink variant="primary" href={`/${lang}`}>
              {t("visit.home")}
            </ButtonLink>
          }
        />
      ) : (
        <Ways language={lang} ways={ways} />
      )}
    </AppShell>
  );
}
