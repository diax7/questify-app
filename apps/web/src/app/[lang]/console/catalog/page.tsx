import { CatalogPage } from "#src/components/console/CatalogPage.tsx";
import { consolePage } from "#src/lib/console-page.ts";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The catalog: achievements, levels, items, event templates and amounts (T-709b, FR-1403). Platform admins only. */
export default async function ConsoleCatalogPage({ params }: Props) {
  const { lang } = await params;
  const page = await consolePage(lang);
  return <CatalogPage language={page.language} />;
}
