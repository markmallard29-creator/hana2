"use client";

import { useEffect, useState } from "react";

/**
 * Google tag (Tag Manager GTM-… or a GA4 G-… id) on the public pages, loaded only after the
 * visitor accepts analytics cookies. Until then nothing from Google loads. The choice is kept in
 * this browser (localStorage) and can be changed from "Cookie settings" in the footer.
 * Ad storage stays denied even after acceptance: the banner only asks about analytics.
 */
const KEY = "hana-analytics-consent";
type Choice = "granted" | "denied";

declare global {
  interface Window {
    dataLayer?: unknown[];
    hanaOpenCookieSettings?: () => void;
  }
}

function read(): Choice | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

function save(v: Choice | null) {
  try {
    if (v) window.localStorage.setItem(KEY, v);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

/**
 * Google Analytics' own cookies (_ga, _ga_<id>, and the older _gid/_gat). Google sets them on
 * the widest domain it can (.hana.news), so each is expired on this host and every parent
 * domain. Run when a visitor rejects analytics, including someone who had accepted before.
 */
function clearGoogleCookies() {
  const names = document.cookie
    .split(";")
    .map((c) => c.split("=")[0].trim())
    .filter((n) => /^(_ga(_.+)?|_gid|_gat(_.+)?)$/.test(n));
  if (!names.length) return;
  const parts = window.location.hostname.split(".");
  const domains = [""]; // no Domain attribute: a cookie set for this exact host
  for (let i = 0; i < parts.length - 1; i++) domains.push(`; domain=.${parts.slice(i).join(".")}`);
  for (const n of names) {
    for (const d of domains) document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
  }
}

let loaded = false;
function loadGoogleTag(id: string) {
  if (loaded) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  // gtag() must push the arguments object itself, as Google's snippet does.
  // eslint-disable-next-line prefer-rest-params
  const gtag = function (..._args: unknown[]) { window.dataLayer!.push(arguments); };
  gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  const s = document.createElement("script");
  s.async = true;
  if (id.startsWith("GTM-")) {
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  } else {
    gtag("js", new Date());
    gtag("config", id);
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  }
  document.head.appendChild(s);
}

export function AnalyticsConsent({ tagId, privacyUrl }: { tagId: string; privacyUrl: string | null }) {
  const [choice, setChoice] = useState<Choice | null | "unknown">("unknown");

  useEffect(() => {
    const c = read();
    setChoice(c);
    if (c === "granted") loadGoogleTag(tagId);
    else if (c === "denied") clearGoogleCookies(); // tidies up after anyone who rejected earlier
    window.hanaOpenCookieSettings = () => setChoice(null);
    return () => {
      delete window.hanaOpenCookieSettings;
    };
  }, [tagId]);

  const decide = (c: Choice) => {
    save(c);
    setChoice(c);
    if (c === "granted") {
      loadGoogleTag(tagId);
      return;
    }
    clearGoogleCookies();
    // Withdrawing consent after Google has loaded: reload so it is no longer on the page.
    if (loaded) window.location.reload();
  };

  if (choice !== null) return null;
  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie choice"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white shadow-[0_-8px_24px_rgba(17,24,39,0.08)]"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-4">
        <p className="m-0 max-w-[720px] text-[15px] leading-[1.55] text-gray-700">
          May we use Google Analytics cookies to see how people find and use this site? We don&apos;t use them for advertising.
          {privacyUrl && (
            <>
              {" "}
              <a href={privacyUrl} className="text-brand-dark underline">Privacy notice</a>
            </>
          )}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => decide("denied")}
            className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-[15px] font-medium text-gray-900 hover:bg-gray-50"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => decide("granted")}
            className="rounded-lg bg-brand px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-brand-dark"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

/** Footer link that brings the banner back. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.hanaOpenCookieSettings?.()} className={className}>
      Cookie settings
    </button>
  );
}
