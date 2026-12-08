import type { Metadata } from "next";
import { AboutUs, siteLinks } from "@/components/Landing";
import { adminEmails } from "@/lib/context";

export const metadata: Metadata = { title: "About us · HANA" };
// Read settings (GOOGLE_TAG_ID, CONTACT_EMAIL…) when the page is requested, not at build time.
export const dynamic = "force-dynamic";

/** Public, signed in or out. Signed out, the layout leaves out the app header (this page brings the site's own). */
export default function AboutPage() {
  return <AboutUs links={siteLinks(adminEmails()[0] ?? null)} />;
}
