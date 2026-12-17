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

// beehiiv's archive changes once a day: don't ask on every page view.
let archiveCache: { at: number; posts: PastPost[] } | null = null;
async function archive(publicationId: string) {
  if (archiveCache && Date.now() - archiveCache.at < 10 * 60_000) return archiveCache.posts;
  try {
    const posts = await sentPosts(publicationId, 3);
    archiveCache = { at: Date.now(), posts };
    return posts;
  } catch (e) {
    console.warn("[georisk] archive:", (e as Error).message);
    return archiveCache?.posts ?? [];
  }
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

