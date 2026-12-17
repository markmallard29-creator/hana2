import type { Metadata } from "next";
import { SignupForm } from "@/components/georisk/SignupForm";
import { GeoRiskShell } from "@/components/georisk/Shell";
import { clip, clock, dayLabel, grotesk, loadGeoRisk, mono, privacyUrl, site } from "@/lib/georisk";

/**
 * GeoRisk sign-up page, served at georisk.hana.news (and app.hana.news/georisk for previewing).
 * Built from the "GeoRisk landing page" design (Claude design canvas, 17 Dec 2026).
 *
 * Everything on it comes from the live set-up, nothing is typed in:
 * - sign-ups go to the beehiiv publication in GEORISK_PUBLICATION_ID;
 * - the sample is the latest edition from the house team's schedule that sends to that
 *   publication, text only (no publishers' photos), each story linked to the original;
 * - "Earlier editions" are the publication's sent posts in beehiiv.
 * Until GEORISK_PUBLICATION_ID and BEEHIIV_API_KEY are set, the form says "Opening soon".
 */

export const dynamic = "force-dynamic";

const STRAPLINE =
  "Subscribe for a daily 7am brief on the latest geopolitical news about threats to the UK, US and Europe: cyber attacks, border incursions, outages and threats to critical infrastructure.";

export const metadata: Metadata = {
  title: "GeoRisk · Daily 7am brief on threats to the UK, US and Europe",
  description: STRAPLINE,
  openGraph: { title: "GeoRisk: know the threats before your first meeting", description: STRAPLINE, url: `https://${site.host}`, type: "website" },
};

const TOPICS = ["Cyber attacks", "Border incursions", "Outages", "Critical infrastructure", "Undersea cables", "Sanctions and the shadow fleet", "Ransomware"];
const STEPS = [
  ["01", "Sourced from quality reporting", "Every morning HANA searches trusted news and specialist security outlets for the last 24 hours of threats to the UK, US and Europe."],
  ["02", "Summarised and attributed", "Each story is summarised in a few lines, with the publication named and a link straight to the original article."],
  ["03", "In your inbox at 7am", "One email, every day, ready before the working day starts. Unsubscribe with one click."],
];

export default async function GeoRiskPage() {
  const { open, edition, posts, sendTime } = await loadGeoRisk();
  const d = edition?.draft;
  const stories = d?.articles.filter((a) => a.summary).slice(0, 6) ?? [];
  const contents = d?.execSummary.slice(0, 5) ?? [];
  const more = d ? Math.max(0, d.articles.length - contents.length) : 0;
  const archiveHome = posts[0] ? new URL(posts[0].webUrl).origin : null;
  const privacy = privacyUrl();

  return (
    <GeoRiskShell
      home="#top"
      nav={
        <>
          {d && (
            <a href="#samples" className="text-[#C5CEDB] no-underline hover:text-white">
              Sample edition
            </a>
          )}
          <a href="#signup" className="rounded-md bg-[#F5A524] px-[18px] py-3 font-semibold text-[#0B1220] no-underline hover:bg-[#FFC861]">
            Subscribe for free
          </a>
        </>
      }
    >
      <main>
        <section id="top" className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-8 pb-[88px] pt-14">
          <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-6">
            <p className="m-0 flex items-center gap-2.5 text-[13px] tracking-[0.08em] text-[#F5A524]" style={mono}>
              <span className="h-2 w-2 rounded-full bg-[#F5A524]" />
              DAILY · {sendTime} UK TIME
            </p>
            <h1 className="m-0 text-[42px] font-semibold leading-[1.05] tracking-[-0.02em] text-[#F4F6FA] sm:text-[56px]" style={grotesk}>
              Know the threats before your first meeting.
            </h1>
            <p className="m-0 max-w-[560px] text-[19px] leading-[1.55] text-[#C5CEDB]">{STRAPLINE}</p>
            <div id="signup" className="flex max-w-[540px] scroll-mt-8 flex-col gap-3">
              <SignupForm id="top" open={open} sendTime={clock(sendTime)} />
              <p className="m-0 text-sm leading-normal text-[#9AA6B8]">
                Free. Unsubscribe at any time with one click.{" "}
                <a href={privacy} className="text-[#F5A524] hover:text-[#FFC861]">
                  Privacy notice
                </a>
              </p>
            </div>
          </div>

          {d && (
            <div className="min-w-0 max-w-[480px] flex-[1_1_400px] overflow-hidden rounded-[10px] bg-[#F7F5F0] text-[#1A2233] shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
              <div className="flex flex-col gap-1.5 bg-[#16213A] px-[26px] py-[22px] text-[#F4F6FA]">
                <span className="text-xs tracking-[0.06em] text-[#F5A524]" style={mono}>
                  GEORISK · {dayLabel(edition!.createdAt, true).toUpperCase()}
                </span>
                <span className="text-2xl font-semibold leading-tight" style={grotesk}>
                  {d.title}
                </span>
              </div>
              <div className="flex flex-col gap-3.5 px-[26px] pb-[26px] pt-[22px] text-sm leading-normal">
                <span className="text-[11px] tracking-[0.08em] text-[#5A6478]" style={mono}>
                  IN THIS EDITION
                </span>
                {contents.map((c) => (
                  <div key={c.heading} className="flex gap-2.5">
                    <span className="font-semibold text-[#B06F00]" aria-hidden="true">
                      ›
                    </span>
                    <span>
                      <strong>{c.heading}.</strong> {clip(c.text, 110)}
                    </span>
                  </div>
                ))}
                {more > 0 && <span className="text-[13px] text-[#5A6478]">+ {more} more {more === 1 ? "story" : "stories"}, each linked to the original article</span>}
              </div>
            </div>
          )}
        </section>

        <section className="border-y border-[#1E2A42]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-8 py-7">
            <span className="mr-2 text-xs tracking-[0.08em] text-[#9AA6B8]" style={mono}>
              WHAT WE TRACK
            </span>
            {TOPICS.map((t) => (
              <span key={t} className="rounded-full border border-[#2E3D5A] px-3.5 py-2 text-sm text-[#E6EAF1]">
                {t}
              </span>
            ))}
          </div>
        </section>

        {(d || posts.length > 0) && (
          <section id="samples" className="bg-[#F4F2EE] text-[#1A2233]">
            <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-8 py-[88px]">
              {d && (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-6">
                    <div className="flex max-w-[680px] flex-col gap-3">
                      <span className="text-[13px] tracking-[0.08em] text-[#7A4E00]" style={mono}>
                        SAMPLE EDITION · {dayLabel(edition!.createdAt).toUpperCase()}
                      </span>
                      <h2 className="m-0 text-[34px] font-semibold leading-[1.1] tracking-[-0.01em] sm:text-[40px]" style={grotesk}>
                        {d.title}
                      </h2>
                      {d.intro && <p className="m-0 text-[17px] leading-relaxed text-[#3B4558]">{clip(d.intro, 420)}</p>}
                    </div>
                    <span className="text-sm text-[#3B4558]">Every story links to the original reporting.</span>
                  </div>
                  <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
                    {stories.map((a) => (
                      <article key={a.id} className="flex flex-col gap-2.5 rounded-lg border border-[#E2DED5] bg-white p-6">
                        <div className="flex justify-between gap-3 text-xs text-[#5A6478]" style={mono}>
                          <span>{a.source}</span>
                          {a.publishedAt && <span>{new Date(a.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
                        </div>
                        <h3 className="m-0 text-[19px] font-semibold leading-[1.3] text-[#121A2B]" style={grotesk}>
                          {a.title}
                        </h3>
                        <p className="m-0 flex-grow text-[15px] leading-[1.55] text-[#3B4558]">{clip(a.summary, 230)}</p>
                        <a href={a.url} rel="noopener" target="_blank" className="text-sm font-semibold text-[#7A4E00] no-underline hover:text-[#4A2F00]">
                          Read at {a.source}
                          {a.readMins ? ` (${a.readMins} min)` : ""} →
                        </a>
                      </article>
                    ))}
                  </div>
                </>
              )}

              {posts.length > 0 && (
                <div className="flex flex-col gap-4 pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="m-0 text-[22px] font-semibold" style={grotesk}>
                      Earlier editions
                    </h3>
                    {archiveHome && (
                      <a href={archiveHome} className="text-[15px] font-semibold text-[#7A4E00] no-underline hover:text-[#4A2F00]">
                        Browse the full archive →
                      </a>
                    )}
                  </div>
                  <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
                    {posts.map((p) => (
                      <a key={p.webUrl} href={p.webUrl} className="flex flex-col gap-2 rounded-lg border border-[#D9D4C8] bg-white/60 p-[22px] text-[#1A2233] no-underline hover:border-[#B8B2A4]">
                        <span className="text-xs text-[#7A4E00]" style={mono}>
                          {dayLabel(p.sentAt).toUpperCase()}
                        </span>
                        <span className="text-lg font-semibold" style={grotesk}>
                          {p.title}
                        </span>
                        {p.subtitle && <span className="text-sm text-[#3B4558]">{clip(p.subtitle, 140)}</span>}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        <section className="mx-auto flex max-w-[1200px] flex-col gap-10 px-8 py-[88px]">
          <h2 className="m-0 text-[36px] font-semibold text-[#F4F6FA]" style={grotesk}>
            How the brief is made
          </h2>
          <div className="grid gap-8 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
            {STEPS.map(([n, t, body]) => (
              <div key={n} className="flex flex-col gap-2.5 border-t-2 border-[#F5A524] pt-5">
                <span className="text-[13px] text-[#F5A524]" style={mono}>
                  {n}
                </span>
                <span className="text-xl font-semibold text-[#F4F6FA]" style={grotesk}>
                  {t}
                </span>
                <span className="text-base leading-[1.55] text-[#C5CEDB]">{body}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-[#1E2A42] bg-[#121B2E]">
          <div className="mx-auto flex max-w-[760px] flex-col items-center gap-[18px] px-8 py-20 text-center">
            <h2 className="m-0 text-[36px] font-semibold text-[#F4F6FA]" style={grotesk}>
              Tomorrow&apos;s brief lands at {clock(sendTime)}.
            </h2>
            <p className="m-0 text-[17px] leading-[1.55] text-[#C5CEDB]">One email a day. No spam, no sharing your address.</p>
            <a href="#signup" className="rounded-md bg-[#F5A524] px-7 py-4 text-base font-semibold text-[#0B1220] no-underline hover:bg-[#FFC861]">
              Subscribe for free
            </a>
            <p className="m-0 text-sm text-[#9AA6B8]">
              Unsubscribe at any time.{" "}
              <a href={privacy} className="text-[#F5A524] hover:text-[#FFC861]">
                Privacy notice
              </a>
            </p>
          </div>
        </section>
      </main>

    </GeoRiskShell>
  );
}
