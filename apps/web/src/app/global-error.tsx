"use client";

const PAGE = {
  minHeight: "100dvh",
  margin: 0,
  display: "grid",
  placeContent: "center",
  justifyItems: "center",
  gap: "24px",
  padding: "24px",
  textAlign: "center",
  fontFamily: "system-ui, sans-serif",
  color: "#352517",
  background: "#fbf2df",
} as const;

const BUTTON = {
  minHeight: "48px",
  padding: "8px 24px",
  font: "inherit",
  fontSize: "18px",
  fontWeight: 700,
  color: "#fff9ef",
  background: "#164d41",
  border: "none",
  borderRadius: "12px",
  cursor: "pointer",
} as const;

/**
 * The last thing that can still be drawn: everything around the page has crashed, its styles, fonts and words with it
 * (CP15). So it imports nothing and says it in both languages. `crash-pages.test.ts` keeps its words and colours the
 * ones the rest of the site uses.
 */
export default function EverythingCrashed({ retry }: Readonly<{ retry: () => void }>) {
  return (
    <html lang="ar" dir="rtl">
      <body style={PAGE}>
        <title>Questify</title>
        <h1 style={{ margin: 0, fontSize: "28px", lineHeight: 1.6 }}>
          تعذّر التحميل
          <br />
          <span lang="en" dir="ltr">
            Couldn&apos;t load
          </span>
        </h1>
        <button type="button" style={BUTTON} onClick={() => retry()}>
          إعادة المحاولة ·{" "}
          <span lang="en" dir="ltr">
            Try again
          </span>
        </button>
      </body>
    </html>
  );
}
