import type { Metadata } from "next";
import { SiteShell, siteLinks } from "@/components/Landing";
import { adminEmails } from "@/lib/context";

export const metadata: Metadata = { title: "Privacy notice · HANA" };
export const dynamic = "force-dynamic";

/**
 * HANA's privacy notice. The agreed text lives in the Claude doc "HANA privacy notice (draft)";
 * change it there first, then here, and update LAST_UPDATED.
 */
const LAST_UPDATED = "10 December 2026";
/** Data retention set in Google Analytics (Admin → Data collection and modification → Data retention). */
const GA_RETENTION = "14 months";
const CONTACT = "mark@hana.news";

const serif = { fontFamily: "'Source Serif 4', Georgia, serif" };

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mt-12 scroll-mt-24 text-2xl font-semibold tracking-tight text-gray-900" style={serif}>
      {children}
    </h2>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full text-left text-[15px] leading-relaxed">
        <thead className="bg-gray-50 text-sm text-gray-600">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-100 align-top">
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className={`px-4 py-3 ${j === 0 ? "font-medium text-gray-900" : "text-gray-700"}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const mail = <a href={`mailto:${CONTACT}`} className="text-brand-dark underline">{CONTACT}</a>;

export default function PrivacyPage() {
  return (
    <SiteShell links={siteLinks(adminEmails()[0] ?? null)}>
      <main className="mx-auto max-w-[820px] px-6 py-16 text-[17px] leading-[1.7] text-gray-700">
        <h1 className="text-4xl font-semibold tracking-tight text-gray-900 md:text-5xl" style={serif}>Privacy notice</h1>
        <p className="mt-3 text-sm text-gray-500">Last updated: {LAST_UPDATED}</p>

        <H2 id="who">Who we are</H2>
        <p className="mt-4">
          HANA is run by HANA News Ltd (&ldquo;HANA&rdquo;, &ldquo;we&rdquo;), a company registered in England and Wales, number 15767394, at
          Basement House, Sutherland House, Clifton Park, Bristol BS8 3BP. We are registered with the Information Commissioner&apos;s Office
          under reference ZB784213.
        </p>
        <p className="mt-4">
          This notice explains how we use personal data when you visit hana.news or app.hana.news, sign in to HANA, or receive a newsletter
          sent with HANA. Contact us about it at {mail}, or by post at the address above.
        </p>
        <p className="mt-4 font-semibold text-gray-900">Who is responsible for your data depends on how you know HANA.</p>
        <ul className="mt-2 list-disc space-y-2 pl-6">
          <li><strong>Website visitors and HANA account holders:</strong> we decide how your data is used, so we are the controller.</li>
          <li>
            <strong>Readers of newsletters a HANA customer sends:</strong> the customer (the team that sends the newsletter) decides who
            receives it and is the controller of your email address. We process it on their behalf to deliver their newsletter and handle
            unsubscribes. Questions about why you receive a newsletter are best sent to the sender; we will help them answer.
          </li>
          <li><strong>Readers of newsletters HANA News Ltd publishes itself:</strong> we are the controller.</li>
        </ul>

        <H2 id="collect">What we collect</H2>
        <p className="mt-4">We collect only what HANA needs to run. We don&apos;t buy data about you, and we don&apos;t use it for advertising.</p>
        <Table
          head={["Who", "What we hold", "Where it comes from"]}
          rows={[
            ["Account holders", "Name, email address, profile picture and a user ID; the team you belong to and when you last used HANA", "You, when you sign in with Google, Microsoft or an email code. We never see your Google or Microsoft password."],
            ["Teams", "Team name, sender name, reply-to address, postal address for email footers, plan limits and usage", "The team's members"],
            ["Newsletter content", "Topics, chosen publications, drafts, summaries, edition history and schedules", "The team's members, plus articles HANA finds on the public web"],
            ["Newsletter readers", "Email address, name if given, which list or schedule you're on, and whether and when you unsubscribed", "The team that sends you the newsletter"],
            ["Website visitors who accept analytics", "Pages visited, how you arrived, device and browser type, approximate location from your IP address", "Google Analytics, only after you click Accept"],
            ["Everyone", "IP address, browser details and request logs", "Our hosting provider, automatically, to keep the service secure and working"],
          ]}
        />
        <p className="mt-4">We don&apos;t track whether readers open newsletters or click links in them.</p>

        <H2 id="why">Why we use it</H2>
        <p className="mt-4">UK data protection law requires a lawful basis for each use. Ours are:</p>
        <Table
          head={["Use", "Lawful basis"]}
          rows={[
            ["Creating your account, signing you in and running your team's newsletters", "Contract: we need it to provide HANA to you"],
            ["Sending emails about your account, such as a scheduled edition that failed", "Contract"],
            ["Sending newsletters to readers and honouring unsubscribes, for our customers", "We act on the customer's instructions; the customer needs its own lawful basis"],
            ["Sending newsletters HANA News Ltd publishes itself", "Legitimate interests: keeping clients and contacts informed. Every email has a one-click unsubscribe."],
            ["Applying free-plan limits, approving teams and preventing misuse", "Legitimate interests: keeping HANA fair, secure and affordable to run"],
            ["Measuring how people find and use the website", "Consent, which you give or refuse on the cookie banner"],
            ["Keeping logs, backups and records needed by law", "Legitimate interests and legal obligation"],
          ]}
        />
        <p className="mt-4">
          Where we rely on legitimate interests, we have weighed them against your interests and kept the data to the minimum. You can object
          at any time (see <a href="#rights" className="text-brand-dark underline">Your rights</a>).
        </p>
        <p className="mt-4">HANA uses AI to choose articles and write short summaries of them. It makes no decisions about you.</p>

        <H2 id="share">Who we share it with</H2>
        <p className="mt-4">We don&apos;t sell personal data. We use these service providers, who process it only on our instructions:</p>
        <Table
          head={["Provider", "What they do for HANA", "What they receive", "Where"]}
          rows={[
            ["Render", "Hosts the app and its database", "Everything HANA stores", "USA (Virginia)"],
            ["Clerk", "Sign-in and teams", "Account holders' names, email addresses, profile pictures, sign-in activity", "USA"],
            ["Resend", "Delivers newsletter and account emails", "Recipients' email addresses and the email content", "USA"],
            ["OpenAI and Anthropic", "Write article summaries and choose articles", "The newsletter topic, tone and article text. Not readers' email addresses or account details.", "USA"],
            ["Tavily and Exa", "Search the web for articles", "The newsletter topic and search settings", "USA"],
            ["Google", "Website analytics, only with consent", "Website usage data and cookie identifiers", "USA and elsewhere"],
          ]}
        />
        <p className="mt-4">If you sign in with Google or Microsoft, they confirm your identity to us under their own privacy terms.</p>
        <p className="mt-4">
          We may also share data if the law requires it, to protect our rights, or with a buyer if the business is sold, who would be bound by
          this notice.
        </p>
        <p className="mt-4">
          <strong>Transfers outside the UK.</strong> Most of these providers are in the United States. When personal data leaves the UK, we use
          a recipient certified under the UK Extension to the EU&ndash;US Data Privacy Framework (the &ldquo;UK&ndash;US data bridge&rdquo;) or
          the ICO&apos;s International Data Transfer Agreement or Addendum. Contact us for a copy of the safeguards that apply.
        </p>

        <H2 id="cookies">Cookies and analytics</H2>
        <p className="mt-4">HANA sets only the cookies it needs to sign you in, unless you agree to analytics.</p>
        <Table
          head={["Cookie or storage", "Set by", "Purpose", "Needs consent?"]}
          rows={[
            ["Sign-in cookies (such as __session and __client_uat)", "Clerk", "Keep you signed in securely", "No: strictly necessary"],
            ["Your cookie choice (stored in your browser, not a cookie)", "HANA", "Remembers whether you accepted or rejected analytics", "No: strictly necessary"],
            ["_ga and _ga_*", "Google Analytics", `Count visits and see how people use the website. The cookies last up to 2 years; Google keeps the data for ${GA_RETENTION}.`, "Yes"],
          ]}
        />
        <p className="mt-4">
          Google Analytics loads only after you click <strong>Accept</strong> on the banner. We tell Google not to use the data for advertising
          or ad personalisation. If you click <strong>Reject</strong>, nothing from Google loads and any Google Analytics cookies are deleted.
          You can change your mind at any time with <strong>Cookie settings</strong> at the bottom of every page.
        </p>
        <p className="mt-4">Analytics runs on the public website only, not inside the HANA app or in newsletter emails.</p>

        <H2 id="keep">How long we keep it</H2>
        <p className="mt-4">We keep personal data only as long as we need it:</p>
        <Table
          head={["Data", "How long"]}
          rows={[
            ["Accounts and team data", "While the account or team is active. Erased straight away when you delete your account or team on the Team page, or within one month of asking us to."],
            ["Newsletters, lists and schedules", "Until the team deletes them, or the team is deleted"],
            ["Readers' email addresses", "Until the reader is removed from the list or the team deletes the list"],
            ["Unsubscribe records", "Kept even after the list or schedule is deleted, so the sender can never email you again by mistake. We keep only the address, the newsletter's name and the date."],
            ["Server logs", "Up to 30 days"],
            ["Backups", "Up to 7 days, then overwritten"],
            ["Google Analytics data", `${GA_RETENTION}, set in our Google Analytics account`],
          ]}
        />

        <H2 id="protect">How we protect it</H2>
        <p className="mt-4">
          HANA runs over HTTPS. Each team&apos;s data is kept separate, and only that team&apos;s members can see it. Sign-in uses Google,
          Microsoft or one-time email codes, so HANA holds no passwords. Access to the systems behind HANA is limited to the people who run it,
          and our providers are bound by contracts to keep data secure. If a breach puts your data at risk, we will tell you and the ICO as the
          law requires.
        </p>

        <H2 id="rights">Your rights</H2>
        <p className="mt-4">You have the right to:</p>
        <ul className="mt-2 list-disc space-y-1 pl-6">
          <li>ask for a copy of the personal data we hold about you</li>
          <li>ask us to correct it</li>
          <li>ask us to delete it</li>
          <li>object to, or ask us to limit, how we use it</li>
          <li>ask for your data in a portable format</li>
          <li>withdraw consent to analytics at any time, using Cookie settings</li>
        </ul>
        <p className="mt-4">To stop receiving a newsletter, use the unsubscribe link at the bottom of any edition. It takes effect straight away.</p>
        <p className="mt-4">
          Account holders can delete their own account, and team admins their team, on the Team page in HANA. To use any other right, email{" "}
          {mail}. We will reply within one month. If your data is on a list a HANA customer controls, we will pass your request to them and help
          them answer it.
        </p>

        <H2 id="complaints">Complaints</H2>
        <p className="mt-4">
          If you&apos;re unhappy with how we&apos;ve handled your data, please tell us first at {mail}. We will acknowledge your complaint
          within 30 days and tell you what we&apos;re doing about it.
        </p>
        <p className="mt-4">
          You can also complain to the Information Commissioner&apos;s Office at{" "}
          <a href="https://ico.org.uk/make-a-complaint/" className="text-brand-dark underline">ico.org.uk/make-a-complaint</a> or on 0303 123
          1113.
        </p>

        <H2 id="changes">Changes to this notice</H2>
        <p className="mt-4">
          We&apos;ll update this notice when HANA changes how it uses personal data, and change the date at the top. If a change matters to
          account holders, we&apos;ll email them.
        </p>
      </main>
    </SiteShell>
  );
}
