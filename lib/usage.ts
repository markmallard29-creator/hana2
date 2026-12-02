import "server-only";
import { currentEditionId, maybeContextSync, runWith, teamIdForUsage } from "./context";
import { insertUsage } from "./db";

/**
 * Cost meter. Every paid call (search, AI, email) records an event, tagged with the
 * newsletter it was made for and its team. The browser sends the newsletter id in an
 * `x-hana-edition` header; route() puts it in the request-scoped store (lib/context.ts)
 * so deep library code can read it.
 */
export function withEdition<T>(editionId: string | null, fn: () => T): T {
  return runWith({ editionId, ...peekCtx() }, fn);
}

// Keep the team context when only the edition changes (scheduled runs).
function peekCtx() {
  const c = maybeContextSync();
  return c === undefined ? {} : { ctx: c };
}

export interface UsageEvent {
  provider: "tavily" | "exa" | "anthropic" | "openai" | "resend";
  /** What it was for: plan, rank, summary, compose, topic, search, extract, email… */
  kind: string;
  model?: string;
  units: number;
  unitLabel: "tokens" | "credits" | "requests" | "emails";
  costUsd: number | null;
}

/** Best-effort: a failed write must never break the edition. */
export async function recordUsage(e: UsageEvent) {
  try {
    await insertUsage({ ...e, editionId: currentEditionId(), teamId: await teamIdForUsage() });
  } catch (err) {
    console.warn("[usage] not recorded:", (err as Error).message);
  }
}
