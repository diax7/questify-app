import { eventPathOf } from "#src/lib/event-code.ts";
import { isLanguage } from "#src/lib/language.ts";

type Context = Readonly<{ params: Promise<{ lang: string }> }>;

/** Where the code form leads when the browser runs no scripts: `?code=` goes on to that event's page. */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  const { lang } = await params;
  if (!isLanguage(lang)) return new Response(null, { status: 404 });
  const typed = new URL(request.url).searchParams.get("code") ?? "";
  return new Response(null, {
    status: 307,
    headers: { location: eventPathOf(typed, lang) ?? `/${lang}` },
  });
}
