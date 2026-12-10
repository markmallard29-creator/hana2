import type { Metadata } from "next";
import { SiteShell, siteLinks } from "@/components/Landing";
import { SignOutNow } from "@/components/SignOutNow";
import { adminEmails, clerkOn } from "@/lib/context";

export const metadata: Metadata = { title: "Deleted · HANA" };
export const dynamic = "force-dynamic";

/** Where HANA's delete buttons land. Public: after an account is deleted there's nobody signed in. */
export default async function Goodbye({ searchParams }: { searchParams: Promise<{ what?: string }> }) {
  const { what } = await searchParams;
  const account = what === "account";
  return (
    <SiteShell links={siteLinks(adminEmails()[0] ?? null)}>
      {account && clerkOn && <SignOutNow />}
      <main className="mx-auto max-w-[640px] px-6 py-24 text-center">
        <h1 className="text-4xl font-semibold tracking-tight" style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}>
          {account ? "Your account has been deleted" : "Your team has been deleted"}
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-gray-600">
          {account
            ? "We've erased your account, and any team you were the only member of, with its newsletters, email lists and schedules. Our backups are overwritten within a week."
            : "We've erased the team's newsletters, email lists, readers and schedules. Nothing more will be sent from it. Our backups are overwritten within a week."}
        </p>
        <a href="/" className="mt-8 inline-block rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark">
          {account ? "Back to HANA" : "Choose or start another team"}
        </a>
      </main>
    </SiteShell>
  );
}
