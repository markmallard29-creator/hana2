import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { config } from "./config";
import { claimSoloData, getMember, getTeamRow, upsertMember, upsertTeam, type TeamRow } from "./db";

/**
 * Who is asking, and for which team. Every query on newsletters, lists, schedules and
 * usage is scoped to `currentTeam()`, which fails closed: with no team it throws.
 *
 * - Clerk on (CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY set): the team is
 *   the signed-in user's active Clerk organisation.
 * - Clerk off: one built-in team, "solo", which is how HANA worked before accounts
 *   (the APP_PASSWORD gate still applies).
 *
 * Route handlers and scheduled runs set the context explicitly (route(), withTeam());
 * server components fall back to reading the request.
 */

export const clerkOn = !!(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
export const SOLO_TEAM = "solo";
export const FREE_EDITIONS = () => Number(process.env.FREE_EDITIONS_PER_MONTH) || 10;

export interface Team extends TeamRow {
  /** Editions allowed this month; null means no limit. */
  limit: number | null;
}

export interface Ctx {
  team: Team;
  userId: string | null;
  userEmail: string;
  /** HANA admin (ADMIN_EMAILS): approves teams and sets limits. */
  isAdmin: boolean;
  /** Admin of this team (Clerk role org:admin): edits team settings. */
  canManageTeam: boolean;
}

interface Store {
  editionId: string | null;
  ctx?: Ctx | null;
}
const store = new AsyncLocalStorage<Store>();

export function runWith<T>(s: Store, fn: () => T): T {
  return store.run(s, fn);
}
/** The context already set on this call chain, if any (undefined = none set yet). */
export function maybeContextSync(): Ctx | null | undefined {
  return store.getStore()?.ctx;
}
export function currentEditionId() {
  return store.getStore()?.editionId ?? null;
}

/** For scheduled runs: act as the schedule's team. */
export function withTeam<T>(team: Team, editorEmail: string, fn: () => T): T {
  const prev = store.getStore();
  return store.run({ editionId: prev?.editionId ?? null, ctx: { team, userId: null, userEmail: editorEmail, isAdmin: false, canManageTeam: false } }, fn);
}

export function adminEmails() {
  return (process.env.ADMIN_EMAILS || config.testEmail || "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function withLimit(t: TeamRow): Team {
  const limit = t.approved ? t.edition_limit : (t.edition_limit ?? FREE_EDITIONS());
  return { ...t, limit };
}

async function resolve(): Promise<Ctx | null> {
  if (!clerkOn) {
    const t = (await getTeamRow(SOLO_TEAM)) ?? (await upsertTeam({ id: SOLO_TEAM, name: "HANA", approved: true, house: true }));
    return { team: withLimit(t), userId: null, userEmail: config.testEmail, isAdmin: true, canManageTeam: true };
  }
  const { auth, clerkClient } = await import("@clerk/nextjs/server");
  const { userId, orgId, orgRole } = await auth();
  if (!userId || !orgId) return null;

  // A session can name a user or team deleted moments ago (its token lives about a minute):
  // treat that as no team rather than failing the page.
  const gone = (e: unknown) => (e as { status?: number })?.status === 404;

  let member = await getMember(orgId, userId);
  if (!member) {
    const u = await (await clerkClient()).users.getUser(userId).catch((e) => (gone(e) ? null : Promise.reject(e)));
    if (!u) return null;
    const e = u.primaryEmailAddress ?? u.emailAddresses[0];
    member = { email: (e?.emailAddress ?? "").toLowerCase(), verified: e?.verification?.status === "verified" };
    await upsertMember(orgId, userId, member.email, member.verified);
  }
  const email = member.email;
  // Deleting goes through HANA's buttons (lib/account.ts), which erase HANA's data too.
  void import("./account").then((m) => m.lockClerkSelfDelete(orgId, userId));
  let t = await getTeamRow(orgId);
  if (!t) {
    const org = await (await clerkClient()).organizations
      .getOrganization({ organizationId: orgId })
      .catch((e) => (gone(e) ? null : Promise.reject(e)));
    if (!org) return null;
    t = await upsertTeam({ id: orgId, name: org.name, approved: false, house: false });
  }
  // Admin needs a verified address: some sign-in providers can present an unproven one.
  const isAdmin = member.verified && adminEmails().includes(email);
  // The owner's first sign-in: HANA's existing data (from before accounts) moves into their team.
  if (isAdmin && (await claimSoloData(orgId))) t = (await getTeamRow(orgId))!;
  return { team: withLimit(t), userId, userEmail: email, isAdmin, canManageTeam: orgRole === "org:admin" };
}

const resolveForRequest = cache(resolve);

/** The current context, or null when nobody is signed in (public pages). */
export async function maybeContext(): Promise<Ctx | null> {
  const s = store.getStore();
  if (s && s.ctx !== undefined) return s.ctx;
  return resolveForRequest();
}

export class NotSignedIn extends Error {
  readonly status = 401;
  constructor() {
    super("Not signed in");
  }
}

export async function currentContext(): Promise<Ctx> {
  const c = await maybeContext();
  if (!c) throw new NotSignedIn();
  return c;
}

export async function currentTeam(): Promise<Team> {
  return (await currentContext()).team;
}

/** The team for usage records: whatever is set, or none (public routes). Never throws. */
export async function teamIdForUsage(): Promise<string | null> {
  try {
    return (await maybeContext())?.team.id ?? null;
  } catch {
    return null;
  }
}

/** Resolve once at the start of an API request so the rest of it doesn't repeat the work. */
export function contextForRequest(): Promise<Ctx | null> {
  return resolve();
}
