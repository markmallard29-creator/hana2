/**
 * Public newsletter sign-up sites, each on its own subdomain and tied to a beehiiv publication.
 * Not `server-only`: middleware reads the hosts. The publication ID comes from the
 * environment, so the page and the sign-up endpoint stay off until it's set.
 */

export interface Site {
  key: "georisk";
  name: string;
  /** Subdomain this site is served on (the page is also at APP_URL/<key> for previewing). */
  host: string;
  /** Environment variable holding the beehiiv publication ID (pub_…). */
  publicationEnv: string;
}

export const SITES: Site[] = [{ key: "georisk", name: "GeoRisk", host: "georisk.hana.news", publicationEnv: "GEORISK_PUBLICATION_ID" }];

export const siteByKey = (key: string) => SITES.find((s) => s.key === key) ?? null;

/** The site a request's Host belongs to, if any. */
export function siteForHost(host: string | null) {
  const h = (host ?? "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
  return SITES.find((s) => s.host === h) ?? null;
}

export const sitePublication = (s: Site) => (process.env[s.publicationEnv] ?? "").trim();
