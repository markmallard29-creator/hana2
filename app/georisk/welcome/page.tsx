import type { Metadata } from "next";
import { GeoRiskShell } from "@/components/georisk/Shell";
import { ShareLink } from "@/components/georisk/ShareLink";
import { sameDayAt } from "@/lib/cadence";
import { clip, clock, grotesk, loadGeoRisk, mono, privacyUrl, site } from "@/lib/georisk";

/**
 * Thank-you page after a reader confirms their GeoRisk subscription: beehiiv's double opt-in
 * "Opt-in Redirect URL" points here (https://georisk.hana.news/welcome). Not indexed.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "You're subscribed · GeoRisk",
  description: "Your daily 7am GeoRisk brief is on its way.",
  robots: { index: false, follow: false },
};

const home = `https://${site.host}`;

export default async function GeoRiskWelcome() {
  const { edition, sendTime } = await loadGeoRisk();
  const first = sameDayAt(sendTime, "Europe/London") > new Date() ? "today" : "tomorrow";
  const stories = edition?.draft.articles.filter((a) => a.title).slice(0, 3) ?? [];
  const share = `mailto:?subject=${encodeURIComponent("A daily 7am geopolitical risk brief")}&body=${encodeURIComponent(
    `I've signed up to GeoRisk, a free daily 7am brief on threats to the UK, US and Europe: cyber attacks, border incursions, outages and critical infrastructure. Every story links to the original reporting.\n\n${home}`,
  )}`;
  const tips = [
    ["Add us to your contacts", "Save the GeoRisk sender to your contacts or safe senders list, so the brief goes to your inbox rather than junk."],
    ["Check junk once", `If your first brief isn't in your inbox by ${clock(sendTime)} ${first}, look in junk or Promotions and move it to your inbox. Your email provider learns from that.`],
    ["Leave whenever you like", "Every email has a one-click unsubscribe link at the bottom."],
  ];

  return (
    <GeoRiskShell
      home={home}
      nav={
        <a href={home} className="text-[#C5CEDB] no-underline hover:text-white">
          Back to GeoRisk
        </a>
      }
    >
      <main>
        <section className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-14 px-8 pb-20 pt-14">
          <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-6">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#F5A524]" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#F5A524" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <p className="m-0 text-[13px] tracking-[0.08em] text-[#F5A524]" style={mono}>
              SUBSCRIPTION CONFIRMED
            </p>
            <h1 className="m-0 text-[42px] font-semibold leading-[1.05] tracking-[-0.02em] text-[#F4F6FA] sm:text-[56px]" style={grotesk}>
              You&apos;re in.
            </h1>
            <p className="m-0 max-w-[560px] text-[19px] leading-[1.55] text-[#C5CEDB]">
              Your first GeoRisk brief arrives {first} at {clock(sendTime)} UK time, and every morning after that: the latest threats to the UK, US
              and Europe, each story linked to the original reporting.
            </p>
          </div>

          <div className="min-w-0 max-w-[480px] flex-[1_1_400px] rounded-[10px] border border-[#2E3D5A] bg-[#121B2E] p-7">
            <h2 className="m-0 text-xl font-semibold text-[#F4F6FA]" style={grotesk}>
              Make sure it reaches you
            </h2>
            <ol className="m-0 mt-5 flex list-none flex-col gap-5 p-0">
              {tips.map(([t, body], i) => (
                <li key={t} className="flex gap-4">
                  <span className="text-[13px] text-[#F5A524]" style={mono}>
                    0{i + 1}
                  </span>
                  <span className="text-[15px] leading-[1.55] text-[#C5CEDB]">
                    <strong className="block text-[#F4F6FA]">{t}</strong>
                    {body}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {stories.length > 0 && (
          <section className="bg-[#F4F2EE] text-[#1A2233]">
            <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-8 py-[72px]">
              <div className="flex flex-col gap-3">
                <span className="text-[13px] tracking-[0.08em] text-[#7A4E00]" style={mono}>
                  WHILE YOU WAIT
                </span>
                <h2 className="m-0 text-[30px] font-semibold leading-[1.15] sm:text-[34px]" style={grotesk}>
                  From the latest brief: {edition!.draft.title}
                </h2>
              </div>
              <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
                {stories.map((a) => (
                  <a
                    key={a.id}
                    href={a.url}
                    target="_blank"
                    rel="noopener"
                    className="flex flex-col gap-2.5 rounded-lg border border-[#E2DED5] bg-white p-6 text-[#121A2B] no-underline hover:border-[#B8B2A4]"
                  >
                    <span className="text-xs text-[#5A6478]" style={mono}>
                      {a.source}
                    </span>
                    <span className="text-[19px] font-semibold leading-[1.3]" style={grotesk}>
                      {a.title}
                    </span>
                    {a.summary && <span className="text-[15px] leading-[1.55] text-[#3B4558]">{clip(a.summary, 160)}</span>}
                    <span className="text-sm font-semibold text-[#7A4E00]">
                      Read at {a.source}
                      {a.readMins ? ` (${a.readMins} min)` : ""} →
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="border-t border-[#1E2A42] bg-[#121B2E]">
          <div className="mx-auto flex max-w-[760px] flex-col items-center gap-[18px] px-8 py-20 text-center">
            <h2 className="m-0 text-[32px] font-semibold text-[#F4F6FA] sm:text-[36px]" style={grotesk}>
              Know someone who should read it?
            </h2>
            <p className="m-0 text-[17px] leading-[1.55] text-[#C5CEDB]">GeoRisk is free. Pass it on to a colleague in risk, security or operations.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <a href={share} className="inline-flex h-12 items-center rounded-md bg-[#F5A524] px-6 text-[15px] font-semibold text-[#0B1220] no-underline hover:bg-[#FFC861]">
                Email a colleague
              </a>
              <ShareLink url={home} />
            </div>
            <p className="m-0 text-sm text-[#9AA6B8]">
              {site.host} ·{" "}
              <a href={privacyUrl()} className="text-[#F5A524] hover:text-[#FFC861]">
                Privacy notice
              </a>
            </p>
          </div>
        </section>
      </main>
    </GeoRiskShell>
  );
}
