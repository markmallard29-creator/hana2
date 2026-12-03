/**
 * The address visitors actually use, for building redirects.
 *
 * Behind Render's proxy, `next start -H 0.0.0.0` makes `req.url` read
 * https://0.0.0.0:10000/..., so a redirect built from it sends people nowhere.
 * The Host header is the domain the visitor asked for (Render only routes this
 * service's own domains here), so use that; fall back to APP_URL or Render's
 * own address. Not `server-only`: middleware imports this too.
 */
const INTERNAL = /^(0\.0\.0\.0|127\.0\.0\.1|\[::\]|\[::1\]|localhost)(:\d+)?$/i;

export function publicOrigin(req: Request): string {
  const host = (req.headers.get("host") || "").trim();
  if (host && !INTERNAL.test(host)) {
    const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
    return `${proto === "http" ? "http" : "https"}://${host}`;
  }
  const fixed = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/$/, "");
  return fixed || new URL(req.url).origin;
}

/** `path` (with any query) resolved against the public address. */
export function publicUrl(req: Request, path: string): URL {
  return new URL(path, publicOrigin(req));
}

/** The page the visitor asked for, at the public address. */
export function publicHere(req: Request): URL {
  const u = new URL(req.url);
  return publicUrl(req, u.pathname + u.search);
}
