import "server-only";
import { sameDayAt } from "./cadence";

/**
 * beehiiv API (v2): posts for scheduled editions, subscriptions for public sign-up pages,
 * and the list of sent posts for an archive. One key for HANA (BEEHIIV_API_KEY), so only the
 * house team's schedules may use it (Mark's beehiiv account).
 *
 * Creating posts needs beehiiv's Send API: the Max or Enterprise plan.
 */

const API = "https://api.beehiiv.com/v2";
export const PUBLICATION_ID = /^pub_[A-Za-z0-9-]{8,64}$/;

export const beehiivKey = () => (process.env.BEEHIIV_API_KEY ?? "").trim();
export const beehiivOn = () => !!beehiivKey();

export class BeehiivError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, signal?: AbortSignal): Promise<{ status: number; data: T }> {
  const key = beehiivKey();
  if (!key) throw new BeehiivError("beehiiv isn't connected: set BEEHIIV_API_KEY on the server.", 0);
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok && res.status !== 202) {
    const errs = (json as { errors?: { message?: string; code?: string }[] } | null)?.errors;
    const detail = errs?.map((e) => e.message || e.code).filter(Boolean).join("; ") || text.slice(0, 200) || res.statusText;
    const hint =
      res.status === 401 ? " (check BEEHIIV_API_KEY)" : res.status === 403 ? " (this beehiiv plan or key may not allow it)" : res.status === 404 ? " (check the publication ID)" : "";
    throw new BeehiivError(`beehiiv ${res.status}: ${detail}${hint}`, res.status);
  }
  return { status: res.status, data: json as T };
}

/**
 * When to send. Before today's send time: at that time. Up to two hours late (the server was
 * down, say): straight away. Later than that: not at all, so nobody gets a 7am brief at teatime;
 * the caller saves a draft instead.
 */
export function sendSlot(sendTime: string, tz: string, now: Date = new Date()): { at: Date | null; late: boolean } {
  const at = sameDayAt(sendTime, tz, now);
  const lead = at.getTime() - now.getTime();
  if (lead > 2 * 60_000) return { at, late: false };
  if (-lead <= 2 * 3600_000) return { at: null, late: false }; // send now
  return { at: null, late: true };
}

export interface NewPost {
  publicationId: string;
  title: string;
  subtitle?: string;
  html: string;
  subject: string;
  previewText?: string;
  /** "confirmed" sends at `sendAt` (or straight away without one); "draft" only saves it. */
  status: "confirmed" | "draft";
  sendAt?: Date | null;
}

/** Creates the post. beehiiv builds it in the background, so this then checks it really was made. */
export async function createPost(p: NewPost): Promise<{ id: string; previewUrl: string | null }> {
  if (!PUBLICATION_ID.test(p.publicationId)) throw new BeehiivError(`"${p.publicationId}" isn't a beehiiv publication ID (pub_…).`, 0);
  const body: Record<string, unknown> = {
    title: p.title.slice(0, 250),
    body_content: p.html,
    status: p.status,
    email_settings: { email_subject_line: p.subject.slice(0, 250), ...(p.previewText ? { email_preview_text: p.previewText.slice(0, 200) } : {}) },
  };
  if (p.subtitle) body.subtitle = p.subtitle.slice(0, 250);
  if (p.status === "confirmed" && p.sendAt) body.scheduled_at = p.sendAt.toISOString();
  const { data } = await call<{ data?: { id?: string; preview_url?: string } }>("POST", `/publications/${p.publicationId}/posts`, body);
  const id = data?.data?.id;
  if (!id) throw new BeehiivError("beehiiv didn't return a post ID.", 0);
  await confirmBuilt(p.publicationId, id);
  return { id, previewUrl: data?.data?.preview_url ?? null };
}

/** Polls the new post: 202 while beehiiv is still building it, 404 POST_CREATION_FAILED if it gave up. */
async function confirmBuilt(publicationId: string, postId: string, waitMs = 30_000) {
  const until = Date.now() + waitMs;
  for (let i = 0; ; i++) {
    try {
      const { status } = await call("GET", `/publications/${publicationId}/posts/${postId}`);
      if (status !== 202) return;
    } catch (e) {
      if (e instanceof BeehiivError && e.status === 404) throw new BeehiivError("beehiiv accepted the post but couldn't build it (POST_CREATION_FAILED). Nothing will be sent.", 404);
      if (Date.now() > until) throw e;
    }
    if (Date.now() > until) return; // still building: beehiiv accepted it, so carry on
    await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** i, 5000)));
  }
}

/** Public sign-up. beehiiv sends the confirmation email (double opt-in forced on). */
export async function addSubscriber(publicationId: string, email: string, from: { site: string }) {
  if (!PUBLICATION_ID.test(publicationId)) throw new BeehiivError("Sign-up isn't set up yet.", 0);
  await call("POST", `/publications/${publicationId}/subscriptions`, {
    email,
    double_opt_override: "on",
    reactivate_existing: false,
    send_welcome_email: true,
    utm_source: from.site,
    utm_medium: "signup_page",
    referring_site: `https://${from.site}`,
  });
}

export interface PastPost {
  title: string;
  subtitle: string;
  webUrl: string;
  sentAt: string; // ISO
}

/** Posts already sent (scheduled ones still waiting are left out), newest first. */
export async function sentPosts(publicationId: string, limit = 3, signal?: AbortSignal): Promise<PastPost[]> {
  if (!PUBLICATION_ID.test(publicationId)) return [];
  const q = new URLSearchParams({ status: "confirmed", order_by: "publish_date", direction: "desc", limit: String(Math.min(limit + 5, 20)), hidden_from_feed: "false" });
  const { data } = await call<{ data?: { title?: string; subtitle?: string; web_url?: string; publish_date?: number }[] }>(
    "GET",
    `/publications/${publicationId}/posts?${q}`,
    undefined,
    signal,
  );
  const now = Date.now();
  return (data?.data ?? [])
    .filter((p) => p.title && p.web_url && p.publish_date && p.publish_date * 1000 <= now)
    .slice(0, limit)
    .map((p) => ({ title: p.title!, subtitle: p.subtitle ?? "", webUrl: p.web_url!, sentAt: new Date(p.publish_date! * 1000).toISOString() }));
}
