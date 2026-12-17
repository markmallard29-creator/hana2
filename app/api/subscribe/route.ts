import { NextResponse } from "next/server";
import { addSubscriber, beehiivOn, BeehiivError } from "@/lib/beehiiv";
import { siteByKey, sitePublication, SITES } from "@/lib/sites";

/**
 * Public sign-up for a newsletter site (GeoRisk): hands the address to the site's beehiiv
 * publication, which sends the confirmation email and handles unsubscribes. HANA keeps nothing.
 * Body: { site, email, company } where `company` is a hidden field only bots fill in.
 */

const EMAIL = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[A-Za-z]{2,}$/;
const WINDOW = 10 * 60_000;
const PER_WINDOW = 5;
const recent = new Map<string, number[]>();

function rateLimited(ip: string) {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW);
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) for (const [k, v] of recent) if (v.every((t) => now - t >= WINDOW)) recent.delete(k);
  return hits.length > PER_WINDOW;
}

/** Only forms on our own pages: the site's subdomain, the app (preview at /georisk) or local dev. */
function allowedOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const app = (() => {
    try {
      return new URL(process.env.APP_URL || "https://app.hana.news").host.toLowerCase();
    } catch {
      return "app.hana.news";
    }
  })();
  return host === app || SITES.some((s) => s.host === host) || /^localhost(:\d+)?$/.test(host);
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  if (!allowedOrigin(req)) return json({ error: "Please sign up from the newsletter's own page." }, 403);
  let b: { site?: string; email?: string; company?: string };
  try {
    b = await req.json();
  } catch {
    return json({ error: "Something went wrong. Please try again." }, 400);
  }
  const site = siteByKey(String(b.site ?? ""));
  if (!site) return json({ error: "Unknown newsletter." }, 404);
  // Bots fill every field; people never see this one. Pretend it worked.
  if (b.company) return json({ ok: true });
  const email = String(b.email ?? "").trim();
  if (email.length > 254 || !EMAIL.test(email)) return json({ error: "That doesn't look like an email address." }, 400);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) return json({ error: "Too many tries. Please wait a few minutes and try again." }, 429);
  const publicationId = sitePublication(site);
  if (!publicationId || !beehiivOn()) return json({ error: `Sign-up for ${site.name} opens soon.` }, 503);
  try {
    await addSubscriber(publicationId, email, { site: site.host });
    return json({ ok: true });
  } catch (e) {
    console.error(`[subscribe ${site.key}]`, e instanceof BeehiivError ? e.message : e);
    return json({ error: "Sorry, sign-up isn't working right now. Please try again later." }, 502);
  }
}
