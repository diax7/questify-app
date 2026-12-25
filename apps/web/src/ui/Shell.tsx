import { EXPEDITION, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { AccountMenu } from "#src/components/AccountMenu.tsx";
import { LanguageSwitch } from "#src/components/LanguageSwitch.tsx";
import { OrganizersMenu } from "#src/components/public/OrganizersMenu.tsx";
import type { AccountInfo } from "#src/lib/account.ts";
import { translatorFor } from "#src/lib/language.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { FindButton } from "#src/ui/FindButton.tsx";
import { PublicFooter } from "#src/ui/PublicFooter.tsx";
import { SessionGate } from "#src/ui/SessionGate.tsx";
import { ShellFrame } from "#src/ui/ShellFrame.tsx";
import { ToastProvider } from "#src/ui/Toast.tsx";
import { Wordmark } from "#src/ui/Wordmark.tsx";
import styles from "#src/ui/shell.module.css";

/** Which part of Questify a page belongs to. The top bar names the console beside the logo, so nobody takes it for a dashboard. */
export type ShellArea = "dashboard" | "console" | "public";

/** The words after a page's name in the browser's tab. A page nobody is signed in to has only the site's own name. */
function siteName(language: Language, area: ShellArea, signedIn: boolean): string {
  if (!signedIn || area === "public") {
    return EXPEDITION.name;
  }
  return translatorFor(language)(area === "console" ? "console.title" : "staff.dashboard");
}

function Brand({ language, area }: Readonly<{ language: Language; area: ShellArea }>) {
  return (
    <AppLink className={styles.brand} href={`/${language}`}>
      <Wordmark />
      {area === "console" ? (
        <span className={styles.area}>{translatorFor(language)("hq.mark")}</span>
      ) : null}
    </AppLink>
  );
}

/** The end of the top bar: the signed-in person's menu, or the other language on a page nobody signs in to. */
function TopEnd({
  language,
  path,
  account,
  area,
  organizers,
  find,
}: Readonly<{
  language: Language;
  path: string | undefined;
  account: AccountInfo | undefined;
  area: ShellArea;
  organizers: boolean;
  find: boolean | undefined;
}>) {
  if (account !== undefined) {
    return (
      <>
        {find === true ? (
          <FindButton label={translatorFor(language)("studio.list.search")} />
        ) : null}
        <AccountMenu language={language} account={account} mayStart={area === "dashboard"} />
      </>
    );
  }
  return (
    <>
      <LanguageSwitch language={language} path={path} />
      {organizers ? <OrganizersMenu language={language} /> : null}
    </>
  );
}

/** The public pages end with the links to help, contact and the papers. */
function Foot({
  language,
  area,
  path,
}: Readonly<{ language: Language; area: ShellArea; path: string | undefined }>) {
  return area === "public" ? <PublicFooter language={language} path={path} /> : null;
}

/** A page somebody is signed in to also says when that sign-in has ended, and keeps what was typed. */
function Content({
  language,
  signedIn,
  children,
}: Readonly<{ language: Language; signedIn: boolean; children: ReactNode }>) {
  return signedIn ? <SessionGate language={language}>{children}</SessionGate> : children;
}

/**
 * The frame of every page (ADR-364): the top bar (the Questify logo, which leads home, the console's name, and at its
 * end the signed-in person's menu, or the other language on a page nobody signs in to), the navigation when the page
 * has one, and the content at a readable width. `narrow` is for a single small form (sign-in). A public page ends with the
 * links to help, contact and the legal pages.
 */
export function AppShell({
  language,
  path,
  account,
  area = "dashboard",
  about,
  nav = null,
  find,
  menuCount = null,
  bar = null,
  narrow = false,
  entrance = false,
  organizers = false,
  children,
}: Readonly<{
  language: Language;
  /**
   * The page's path after the language, for the language switch. Left out, the switch follows the open address: for a
   * shell that stays while its pages change, a page that is not there, and a private link, whose token goes along.
   */
  path?: string | undefined;
  /** Who is signed in (`accountOf`); left out on a page nobody signs in to. */
  account?: AccountInfo;
  area?: ShellArea;
  /** What the pages are about, in the top bar wherever the column that says it has no room: the open event. */
  about?: ReactNode;
  /** The page's navigation, a `SideMenu`. */
  nav?: ReactNode;
  /** Its search also as a button beside the account, wherever the menu's column has no room. */
  find?: boolean;
  /** What waits in it, a `MenuCount` for the phone's Menu button. */
  menuCount?: ReactNode;
  /** A phone's bar at the bottom edge: the live event's. */
  bar?: ReactNode;
  narrow?: boolean;
  /** Illustrated entry for public invitations and staff access. */
  entrance?: boolean;
  /** The first page also shows organizers their own way in: a new event, or their sign-in. */
  organizers?: boolean;
  children: ReactNode;
}>) {
  return (
    <ToastProvider language={language}>
      <ShellFrame
        language={language}
        area={area}
        brand={<Brand language={language} area={area} />}
        about={about}
        topEnd={
          <TopEnd
            language={language}
            path={path}
            account={account}
            area={area}
            organizers={organizers}
            find={find}
          />
        }
        foot={<Foot language={language} area={area} path={path} />}
        nav={nav}
        menuCount={menuCount}
        bar={bar}
        site={siteName(language, area, account !== undefined)}
        narrow={narrow}
        entrance={entrance}
      >
        <Content language={language} signedIn={account !== undefined}>
          {children}
        </Content>
      </ShellFrame>
    </ToastProvider>
  );
}
