import "server-only";
import { config } from "./config";
import { beehiivOn, sentPosts, type PastPost } from "./beehiiv";
import { latestScheduleEdition, schedulesForPublication } from "./db";
import { siteByKey, sitePublication } from "./sites";
import type { Draft } from "./types";

/** Shared by the GeoRisk sign-up page and its thank-you page. */

export const site = siteByKey("georisk")!;
export const privacyUrl = () => `${config.appUrl}/privacy`;

export const mono = { fontFamily: "'IBM Plex Mono', ui-monospace, monospace" };
export const grotesk = { fontFamily: "'Space Grotesk', Inter, sans-serif" };

export function clip(s: string, n: number) {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n - 20)).replace(/[,;:.\s]+$/, "")}…`;
}

/** "07:00" → "7am", "07:30" → "7:30am". */
export function clock(t: string) {
  const [h, m] = t.split(":").map(Number);
  const h12 = h % 12 || 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

export const dayLabel = (iso: string, withWeekday = false) =>
  new Date(iso).toLocaleDateString("en-GB", { timeZone: "Europe/London", ...(withWeekday ? { weekday: "long" } : {}), day: "numeric", month: "long", year: "numeric" });

// beehiiv's archive changes once a day, so don't ask on every page view, and never make a
// visitor wait on it: an old copy is shown at once while a new one is fetched behind the
// scenes. With no copy yet (just after a restart) the page waits briefly, then goes without.
const FRESH_MS = 10 * 60_000;
const RETRY_MS = 60_000; // after a failure
const FETCH_TIMEOUT_MS = 10_000;
const FIRST_WAIT_MS = 1_500;
let archiveCache: PastPost[] | null = null;
let nextRefresh = 0;
let refreshing: Promise<void> | null = null;

function refreshArchive(publicationId: string) {
  refreshing ??= sentPosts(publicationId, 3, AbortSignal.timeout(FETCH_TIMEOUT_MS))
    .then((posts) => {
      archiveCache = posts;
      nextRefresh = Date.now() + FRESH_MS;
    })
    .catch((e) => {
      console.warn("[georisk] archive:", (e as Error).message);
      nextRefresh = Date.now() + RETRY_MS;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function archive(publicationId: string): Promise<PastPost[]> {
  if (Date.now() >= nextRefresh) {
    const done = refreshArchive(publicationId);
    if (!archiveCache) await Promise.race([done, new Promise((r) => setTimeout(r, FIRST_WAIT_MS))]);
  }
  return archiveCache ?? [];
}

export async function loadGeoRisk() {
  const publicationId = sitePublication(site);
  let edition: { draft: Draft; createdAt: string } | null = null;
  let sendTime = "07:00";
  if (publicationId) {
    try {
      const sch = (await schedulesForPublication(publicationId))[0];
      if (sch) {
        edition = await latestScheduleEdition(sch.id);
        if (sch.recipe.beehiiv?.sendTime) sendTime = sch.recipe.beehiiv.sendTime;
      }
    } catch (e) {
      console.warn("[georisk] sample edition:", (e as Error).message);
    }
  }
  const posts = publicationId && beehiivOn() ? await archive(publicationId) : [];
  return { open: !!publicationId && beehiivOn(), edition, posts, sendTime };
}

