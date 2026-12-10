import Link from "next/link";
import { AnalyticsConsent, CookieSettingsLink } from "@/components/AnalyticsConsent";

/**
 * The signed-out home page (hana.news and app.hana.news). Built from the
 * "HANA landing page" design (Claude design canvas, 7 Dec 2026).
 * Contact, privacy and terms links come from settings, so nothing here is a placeholder:
 * CONTACT_EMAIL (else the first ADMIN_EMAILS address), PRIVACY_URL (else HANA's own /privacy
 * page) and TERMS_URL (hidden until set).
 */

const serif = { fontFamily: "'Source Serif 4', Georgia, serif" };
const eyebrow = "m-0 text-sm font-semibold uppercase tracking-[0.08em] text-brand-dark";
const h2 = "m-0 text-[34px] font-semibold leading-[1.15] text-gray-900 sm:text-[40px]";
const primary =
  "inline-flex items-center justify-center rounded-[10px] bg-brand px-[22px] py-[15px] text-base font-semibold text-white no-underline hover:bg-brand-dark";
const secondary =
  "inline-flex items-center justify-center rounded-[10px] border border-gray-300 bg-white px-[22px] py-[15px] text-base font-medium text-gray-900 no-underline hover:bg-gray-50";

const steps = [
  ["Pick a topic", "Say what the newsletter covers, which region your readers are in, how far back to look, and any publications you trust most."],
  ["HANA does the research", "It searches the live web and picks the strongest articles, with no more than two from any one publication, so one outlet never dominates."],
  ["Review and edit", "Summaries come in the tone you choose: professional, casual, technical or conversational. Swap stories, or add your own links."],
  ["Send or schedule", "Email it from HANA, copy it into beehiiv or your own email tool, or schedule it daily, on weekdays or weekly."],
];

const audiences: { title: string; intro: string; points: string[] }[] = [
  {
    title: "Consultancies and B2B firms",
    intro:
      "Stay in front of clients with a regular sector briefing under your name. It shows you know their market, without anyone spending a morning putting it together.",
    points: [
      "A daily or weekly briefing for each client or sector",
      "Sent from your name, with replies coming to you",
      "Up to 20 recipients per schedule, each with their own unsubscribe link",
    ],
  },
  {
    title: "Internal comms teams",
    intro: "Keep leaders and colleagues across what's happening in your industry, with a briefing they'll actually open.",
    points: [
      "Leadership briefings and market roundups",
      "Newsletters, lists and schedules shared across your team",
      "Every edition reviewed by a person before it goes out, unless you schedule it",
    ],
  },
  {
    title: "Lecturers and students",
    intro:
      "Flag quality articles for your students to read as part of your course, and bring real-world case studies and contemporary writing into the classroom.",
    points: [
      "A weekly reading list on your course topic",
      "Add the articles you've chosen alongside HANA's picks",
      "Sent to students' inboxes, each story linking to the original",
    ],
  },
];

const reasons = [
  ["Credit where it's due", "Every story names its publication and links to the original, so readers go to the source and writers get the attention."],
  ["Quality first", "HANA favours human-written, long-form reporting from the region your readers care about."],
  ["Your voice", "Choose the tone and the audience. You can edit every word before it's sent."],
  ["Works with your tools", "Send from HANA, or copy an edition into beehiiv or the email tool you already use."],
];

const faqs = [
  ["Does HANA write the articles?", "No. Journalists write them. HANA finds them, writes a short summary of each and links to the original."],
  ["Where do the articles come from?", "A live web search on your topic, limited to the region and dates you choose. You can name favourite publications, and add any link you want included."],
  ["Can I use my own email tool?", "Yes. Copy any edition into beehiiv or another tool, or send it from HANA, which handles unsubscribes for you."],
  ["How do I sign in?", "With Google, Microsoft or a code sent to your email address. There's no password to remember."],
  ["Who makes HANA?", "HANA News Ltd, part of Mathison AI, an AI consultancy based in Bristol."],
];

const team = [
  ["rhidian", "Rhidian Wynn Davies", "Editor", "Formerly Local Government Chronicle, The Daily Telegraph and The Wall Street Journal."],
  ["skipworth", "Mark Skipworth", "Editor", "Formerly The Sunday Times and The Daily Telegraph."],
  ["chris", "Chris Lloyd", "Adviser", "Previously EVP, Dow Jones Professional Information Business."],
  ["ed", "Ed Daniels", "Lead, AI and MLOps", ""],
  ["justin", "Justin Boynton", "Lead, UI and UX", ""],
];

function Check() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2B4FC7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-px flex-none">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export type SiteLinks = {
  contactEmail: string | null;
  privacyUrl: string | null;
  termsUrl: string | null;
  /** GOOGLE_TAG_ID: a Tag Manager (GTM-…) or GA4 (G-…) id; loads only after cookie consent. */
  googleTagId: string | null;
};

/** Settings for the public pages' contact, privacy and terms links. */
export function siteLinks(adminEmail: string | null): SiteLinks {
  const env = (k: string) => (process.env[k] || "").trim() || null;
  const tag = env("GOOGLE_TAG_ID")?.toUpperCase() ?? null;
  return {
    contactEmail: env("CONTACT_EMAIL") ?? adminEmail,
    privacyUrl: env("PRIVACY_URL") ?? "/privacy",
    termsUrl: env("TERMS_URL"),
    googleTagId: tag && /^(GTM|G)-[A-Z0-9]{4,20}$/.test(tag) ? tag : null,
  };
}

/** Header, mission band and footer shared by the public pages (home and About us). */
export function SiteShell({ links, children }: { links: SiteLinks; children: React.ReactNode }) {
  const { contactEmail, privacyUrl, termsUrl, googleTagId } = links;
  return (
    <div className="min-h-screen bg-white text-[#1A1D24]">
      {googleTagId && <AnalyticsConsent tagId={googleTagId} privacyUrl={privacyUrl} />}
      {/* React hoists this into <head>. */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,500;8..60,600;8..60,700&display=swap"
        precedence="default"
      />

      <aside aria-label="Our mission" className="bg-gray-900">
        <p className="mx-auto my-0 max-w-[1200px] px-6 py-3 text-[15px] leading-[1.6] text-gray-200">
          Quality journalism deserves more than a citation in an AI answer. HANA sends readers to the original.{" "}
          <a href="/#mission" className="font-semibold text-white underline">Read our mission →</a>
        </p>
      </aside>

      <header className="border-b border-gray-200">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <a href="/" aria-label="HANA home" className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/hana-logo.png" alt="hana." width={316} height={124} className="h-10 w-auto" />
          </a>
          <nav aria-label="Main" className="flex flex-wrap items-center gap-1 text-[15px]">
            <a href="/#how" className="px-3 py-2.5 text-gray-600 hover:text-gray-900">How it works</a>
            <a href="/#who" className="px-3 py-2.5 text-gray-600 hover:text-gray-900">Who it&apos;s for</a>
            <a href="/#pricing" className="px-3 py-2.5 text-gray-600 hover:text-gray-900">Pricing</a>
            <a href="/about" className="px-3 py-2.5 text-gray-600 hover:text-gray-900">About us</a>
            <a href="/#faq" className="px-3 py-2.5 text-gray-600 hover:text-gray-900">FAQ</a>
            <Link href="/sign-in" className="ml-2 rounded-lg border border-gray-300 px-3.5 py-2.5 font-medium text-gray-900 hover:bg-gray-50">
              Sign in
            </Link>
            <Link href="/sign-up" className="rounded-lg bg-brand px-4 py-[11px] font-semibold text-white hover:bg-brand-dark">
              Start free
            </Link>
          </nav>
        </div>
      </header>

      {children}


      <footer className="border-t border-gray-200">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-7 text-sm text-gray-600">
          <div className="flex flex-wrap items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/hana-logo.png" alt="hana." width={316} height={124} className="h-7 w-auto" />
            <span>Celebrating quality journalism · HANA News Ltd, part of Mathison AI</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-[18px]">
            <a href="/about" className="text-gray-600 underline hover:text-gray-900">About us</a>
            {privacyUrl && <a href={privacyUrl} className="text-gray-600 underline hover:text-gray-900">Privacy</a>}
            {termsUrl && <a href={termsUrl} className="text-gray-600 underline hover:text-gray-900">Terms</a>}
            {contactEmail && <a href={`mailto:${contactEmail}`} className="text-gray-600 underline hover:text-gray-900">Contact</a>}
            {googleTagId && <CookieSettingsLink className="text-gray-600 underline hover:text-gray-900" />}
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function Landing({ freeEditions, links }: { freeEditions: number; links: SiteLinks }) {
  const { contactEmail } = links;
  return (
    <SiteShell links={links}>
      <main>
        <section id="top" className="border-b border-[#E5E9F5] bg-[#F5F7FD]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-6 pb-20 pt-16 sm:pt-[72px]">
            <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-6">
              <p className={eyebrow}>Celebrating quality journalism</p>
              <h1 style={serif} className="m-0 text-[40px] font-semibold leading-[1.08] tracking-[-0.01em] text-gray-900 sm:text-[56px]">
                The week&apos;s best journalism, in a newsletter with your name on it.
              </h1>
              <p className="m-0 max-w-[560px] text-[19px] leading-[1.6] text-gray-700">
                HANA finds the strongest articles on your topic, writes a short summary of each in your tone of voice, and links
                readers straight to the original. You review it, then send it, or let it go out on a schedule.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link href="/sign-up" className={primary}>Start free: {freeEditions} editions a month</Link>
                <a href="#how" className={secondary}>See how it works</a>
              </div>
              <p className="m-0 text-sm text-gray-600">Sign in with Google, Microsoft or a code sent to your email. No card, no password.</p>
            </div>

            <figure aria-label="A sample HANA edition" className="m-0 min-w-0 flex-[1_1_400px]">
              <div className="overflow-hidden rounded-[14px] border border-gray-200 bg-white shadow-[0_18px_40px_rgba(17,24,39,0.08)]">
                <div className="flex items-center justify-between gap-3 border-b border-[#EEF0F4] px-[22px] py-[18px]">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-gray-500">Weekly briefing · Sample edition</span>
                    <span style={serif} className="text-[22px] font-semibold text-gray-900">Sustainable packaging this week</span>
                  </div>
                  <span className="whitespace-nowrap rounded-full bg-brand-light px-[9px] py-[5px] text-xs font-semibold text-brand-dark">5 articles</span>
                </div>
                <div className="px-[22px] pb-2.5 pt-1.5">
                  {[
                    ["Trade title · 8 min read", "Why retailers are rethinking recyclable film", "A short summary in your tone of voice, so readers know why it matters before they click through."],
                    ["National daily · 12 min read", "The long road to a deposit return scheme", "Each story credits the publication and links to the full piece."],
                  ].map(([meta, title, text]) => (
                    <article key={title} className="flex flex-col gap-1.5 border-b border-[#EEF0F4] py-4">
                      <span className="text-xs font-semibold uppercase tracking-[0.05em] text-gray-500">{meta}</span>
                      <span className="text-[17px] font-semibold leading-[1.35] text-gray-900">{title}</span>
                      <span className="text-sm leading-[1.55] text-gray-600">{text}</span>
                      <span className="text-sm font-semibold text-brand-dark">Read the original →</span>
                    </article>
                  ))}
                  <div className="pb-1.5 pt-3.5 text-[13px] text-gray-500">+ 3 more stories, chosen for this week</div>
                </div>
              </div>
              <figcaption className="mt-2.5 text-[13px] text-gray-500">Illustration of an edition. Headlines are examples.</figcaption>
            </figure>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-[1200px] scroll-mt-4 px-6 pb-10 pt-[88px]">
          <div className="flex max-w-[680px] flex-col gap-3">
            <p className={eyebrow}>How it works</p>
            <h2 style={serif} className={h2}>From topic to inbox in four steps</h2>
            <p className="m-0 text-[17px] leading-[1.6] text-gray-600">You stay the editor. HANA does the searching, sorting and first draft.</p>
          </div>
          <ol className="mt-10 flex list-none flex-wrap gap-5 p-0">
            {steps.map(([title, text], i) => (
              <li key={title} className="flex min-w-0 flex-[1_1_250px] flex-col gap-2.5 rounded-xl border border-gray-200 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-light font-bold text-brand-dark">{i + 1}</span>
                <h3 className="m-0 text-lg font-semibold text-gray-900">{title}</h3>
                <p className="m-0 text-[15px] leading-[1.6] text-gray-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="who" className="mx-auto max-w-[1200px] scroll-mt-4 px-6 pb-10 pt-16">
          <div className="flex max-w-[680px] flex-col gap-3">
            <p className={eyebrow}>Who it&apos;s for</p>
            <h2 style={serif} className={h2}>For anyone who needs to stay on top of their subject</h2>
          </div>
          <div className="mt-10 flex flex-wrap gap-6">
            {audiences.map((a) => (
              <div key={a.title} className="flex min-w-0 flex-[1_1_320px] flex-col gap-3.5 rounded-[14px] bg-[#F5F7FD] p-8">
                <h3 style={serif} className="m-0 text-[26px] font-semibold text-gray-900">{a.title}</h3>
                <p className="m-0 text-base leading-[1.6] text-gray-700">{a.intro}</p>
                <ul className="mt-1 flex list-disc flex-col gap-2 pl-5 text-[15px] leading-[1.5] text-gray-700">
                  {a.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="mission" className="mx-auto max-w-[1200px] scroll-mt-4 px-6 pt-16">
          <div className="flex flex-col gap-5 rounded-2xl bg-gray-900 px-8 py-12 sm:px-12 sm:py-14">
            <p className="m-0 text-sm font-semibold uppercase tracking-[0.08em] text-[#A5B8F3]">Our mission</p>
            <p style={serif} className="m-0 max-w-[900px] text-2xl font-medium leading-[1.4] text-white sm:text-[30px]">
              We believe that quality journalism deserves more than a citation in an AI-generated answer. We want to signpost
              quality, human-written articles. We want to send traffic to the original artefact and celebrate professional,
              fact-checked writing.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-6 py-16">
          <div className="flex flex-wrap gap-10 rounded-2xl border border-gray-200 p-8 sm:p-12">
            <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-3">
              <p className={eyebrow}>Why HANA</p>
              <h2 style={serif} className="m-0 text-[30px] font-semibold leading-[1.2] text-gray-900 sm:text-[34px]">
                We signpost the journalism. We don&apos;t replace it.
              </h2>
            </div>
            <div className="flex min-w-0 flex-[2_1_520px] flex-wrap gap-7">
              {reasons.map(([title, text]) => (
                <div key={title} className="flex min-w-0 flex-[1_1_220px] flex-col gap-2">
                  <h3 className="m-0 text-[17px] font-semibold text-gray-900">{title}</h3>
                  <p className="m-0 text-[15px] leading-[1.6] text-gray-600">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-4 border-y border-[#E5E9F5] bg-[#F5F7FD]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-12 px-6 py-20">
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3.5">
              <p className={eyebrow}>Pricing</p>
              <h2 style={serif} className={h2}>Free to start</h2>
              <p className="m-0 text-[17px] leading-[1.6] text-gray-700">
                Try HANA with your own topics before you decide.
                {contactEmail && (
                  <>
                    {" "}Need more than {freeEditions} editions a month?{" "}
                    <a href={`mailto:${contactEmail}`} className="text-brand-dark underline hover:text-[#1E3A9A]">Get in touch</a>.
                  </>
                )}
              </p>
            </div>
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-[18px] rounded-2xl border border-gray-200 bg-white p-8">
              <div className="flex items-baseline gap-2.5">
                <span style={serif} className="text-[44px] font-bold text-gray-900">£0</span>
                <span className="text-[15px] text-gray-600">to get started</span>
              </div>
              <ul className="m-0 flex list-none flex-col gap-3 p-0 text-[15px] leading-[1.5] text-gray-700">
                {[
                  `${freeEditions} editions a month`,
                  "Email editions to your own team straight away",
                  "Send to clients and readers once we've approved your team",
                  "Invite colleagues to work on newsletters together",
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2.5"><Check /><span>{t}</span></li>
                ))}
              </ul>
              <Link href="/sign-up" className={primary}>Start free</Link>
            </div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-[860px] scroll-mt-4 px-6 pb-14 pt-[88px]">
          <h2 style={serif} className={`${h2} mb-8`}>Questions</h2>
          <div className="flex flex-col border-b border-gray-200">
            {faqs.map(([q, a]) => (
              <div key={q} className="flex flex-col gap-2 border-t border-gray-200 py-[22px]">
                <h3 className="m-0 text-lg font-semibold text-gray-900">{q}</h3>
                <p className="m-0 text-base leading-[1.6] text-gray-600">{a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-6 pb-[88px] pt-6">
          <div className="flex flex-col items-center gap-[18px] rounded-[18px] bg-gray-900 px-6 py-14 text-center sm:px-10">
            <h2 style={serif} className="m-0 text-[32px] font-semibold leading-[1.2] text-white sm:text-[38px]">Make your first edition today</h2>
            <p className="m-0 max-w-[560px] text-[17px] leading-[1.6] text-gray-300">Free to start, with {freeEditions} editions a month. No card needed.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/sign-up" className="rounded-[10px] bg-white px-6 py-[15px] text-base font-semibold text-gray-900 hover:bg-gray-100">Start free</Link>
              <Link href="/sign-in" className="rounded-[10px] border border-gray-600 px-6 py-[15px] text-base font-medium text-white hover:bg-gray-800">Sign in</Link>
            </div>
          </div>
        </section>
      </main>
    </SiteShell>
  );
}

export function AboutUs({ links }: { links: SiteLinks }) {
  return (
    <SiteShell links={links}>
      <main>
        <section className="mx-auto max-w-[1200px] px-6 pb-[88px] pt-16">
          <div className="flex max-w-[680px] flex-col gap-3">
            <p className={eyebrow}>About us</p>
            <h1 style={serif} className="m-0 text-[40px] font-semibold leading-[1.1] text-gray-900 sm:text-[48px]">Built by people who know news and AI</h1>
          </div>
          <div className="mt-9 flex flex-wrap items-center gap-9 rounded-2xl bg-[#F5F7FD] p-8 sm:p-10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/team/mark.png" alt="Mark Riley" width={180} height={180} className="h-[180px] w-[180px] flex-none rounded-full bg-white object-cover" />
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5">
              <h3 style={serif} className="m-0 text-[30px] font-semibold text-gray-900">Mark Riley</h3>
              <p className="m-0 text-[15px] font-semibold text-brand-dark">Founder and Publisher</p>
              <p className="m-0 text-[17px] leading-[1.65] text-gray-700">
                Mark spent eight years in New York as Innovation Lead at Dow Jones, publisher of The Wall Street Journal, where he
                led the company&apos;s adoption of AI from 2015. Back in the UK since 2021, he founded Mathison AI, an AI consultancy
                in Bristol, and HANA, to put quality journalism and the people who write it back in front of readers.
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-5">
            {team.map(([img, name, role, bio]) => (
              <div key={name} className="flex min-w-0 flex-[1_1_200px] flex-col gap-2 rounded-[14px] border border-gray-200 p-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/team/${img}.png`} alt={name} width={88} height={88} className="mb-1.5 h-[88px] w-[88px] rounded-full object-cover" />
                <h3 className="m-0 text-[17px] font-semibold text-gray-900">{name}</h3>
                <p className="m-0 text-sm font-semibold text-brand-dark">{role}</p>
                {bio && <p className="m-0 text-sm leading-[1.55] text-gray-600">{bio}</p>}
              </div>
            ))}
          </div>
        </section>

      </main>
    </SiteShell>
  );
}
