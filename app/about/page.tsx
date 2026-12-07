import type { Metadata } from "next";
import { AboutUs, siteLinks } from "@/components/Landing";
import { adminEmails } from "@/lib/context";

export const metadata: Metadata = { title: "About us · HANA" };

/** Public, signed in or out. Signed out, the layout leaves out the app header (this page brings the site's own). */
export default function AboutPage() {
  return <AboutUs links={siteLinks(adminEmails()[0] ?? null)} />;
}
