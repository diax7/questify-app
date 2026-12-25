"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import {
  challengeOf,
  inspectedState,
  isInvite,
  type InviteState,
  type ReadyInvite,
} from "#src/lib/invite-link.ts";
import { translatorFor } from "#src/lib/language.ts";
import { endingOf, keepEnding } from "#src/lib/link-memory.ts";
import { postJson, requestJson, type PostResult } from "#src/lib/post-json.ts";
import { waitIn, withoutWait } from "#src/lib/retry-after.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useReadLink, type FragmentLink } from "#src/lib/use-fragment-link.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** What goes along when the language is changed: the link was taken with the account that was made here. */
function lasting(state: InviteState): InviteState | undefined {
  if (state.kind === "joined") return { ...state, why: "" };
  return state.kind === "code" ? state : undefined;
}

/** The invite the link opens, and the way to ask again when there was no answer. */
export function useLinkedInvite(language: Language, link: FragmentLink) {
  const { token } = link;
  const [state, setState] = useState(endingOf<InviteState>(token) ?? { kind: "reading" as const });
  const [busy, setBusy] = useState(false);
  const show = (next: InviteState) => {
    if (token !== undefined) keepEnding(token, lasting(next));
    setState(next);
  };
  const read = async () => {
    if (token === undefined) {
      show({ kind: "lost", why: null });
      return;
    }
    setBusy(true);
    const result = await postJson("/v1/staff/invites/inspect", { token });
    if (!link.isCurrent()) return;
    setBusy(false);
    const t = translatorFor(language);
    show(inspectedState(result, token, (body) => describeProblem(body, language, t).text));
  };
  useReadLink(link, () => {
    if (state.kind === "reading") void read();
  });
  return { state, show, busy, again: () => void read() };
}

/**
 * Where a new password leads: to the emailed code, or back to the invite as it is offered now. An owner's outlives the
 * account until its first sign-in, so a refused one may be there already: the link is read again, and an unanswered
 * reading changes nothing.
 */
async function afterJoin(result: PostResult, { token, invite }: ReadyInvite): Promise<InviteState> {
  const challengeToken = challengeOf(result);
  if (challengeToken !== undefined) return { kind: "code", token, invite, challengeToken };
  const seen =
    invite.role === "owner" ? await postJson("/v1/staff/invites/inspect", { token }) : undefined;
  const now = seen?.ok === true && isInvite(seen.body) ? seen.body : invite;
  const known = errorCodeOf(result.body) === "sign_in_to_accept";
  return { kind: "ready", token, invite: known ? { ...now, accountExists: true } : now };
}

/**
 * What the reader does with the invite: accept it, join with a new password, or sign out to answer as somebody else. What
 * changes the page goes to `show`; a refusal is said over the page, except a password's, which stands under its field.
 */
export function useAnswers(
  language: Language,
  link: FragmentLink,
  show: (state: InviteState) => void,
  setReader: (email: string | null) => void,
) {
  const t = translatorFor(language);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);

  const refused = (body: unknown) => {
    const why = describeProblem(withoutWait(body), language, t).text;
    if (errorCodeOf(body) === "invite_invalid") {
      show({ kind: "lost", why });
      return;
    }
    setWait(waitIn(body));
    toast.failed(why);
  };

  const accept = async ({ token }: ReadyInvite): Promise<void> => {
    if (!link.isCurrent()) return;
    setBusy(true);
    const { ok, body } = await postJson("/v1/staff/invites/accept", { token });
    if (!link.isCurrent()) return;
    // Someone who is in the team already wanted to be there: their home lists it.
    if (ok || errorCodeOf(body) === "already_member") {
      window.location.assign(`/${language}`);
      return;
    }
    setBusy(false);
    if (errorCodeOf(body) === "reauth_required") setAsking(true);
    else refused(body);
  };

  /** Joins with a new password; answers with what is wrong with it. */
  const join = async (ready: ReadyInvite, password: string): Promise<string | null> => {
    if (!link.isCurrent()) return null;
    setBusy(true);
    const result = await postJson("/v1/staff/invites/accept-new", { token: ready.token, password });
    const next = await afterJoin(result, ready);
    if (!link.isCurrent()) return null;
    setBusy(false);
    show(next);
    if (next.kind === "code") return null;
    if (errorCodeOf(result.body) === "weak_password") {
      return describeProblem(result.body, language, t).text;
    }
    refused(result.body);
    return null;
  };

  const signOut = async (): Promise<void> => {
    if (!link.isCurrent()) return;
    setBusy(true);
    const { ok, status, body } = await requestJson("POST", "/v1/staff/auth/sign-out");
    if (!link.isCurrent()) return;
    setBusy(false);
    if (ok || status === 401) setReader(null);
    else refused(body);
  };

  return { busy, wait, asking, setAsking, accept, join, signOut };
}

export type InviteAnswers = ReturnType<typeof useAnswers>;
