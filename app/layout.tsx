import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { demoResearch, demoSend } from "@/lib/config";
import { clerkOn, maybeContext, type Ctx } from "@/lib/context";
import { AccountMenu } from "@/components/AccountMenu";

export const metadata: Metadata = {
  title: "HANA · Newsletter builder",
  description:
    "HANA finds the week's best journalism on your topic, summarises it in your tone of voice and links readers to the original. Free to start.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const passwordOn = !clerkOn && !!process.env.APP_PASSWORD;
  const path = (await headers()).get("x-hana-path");
  // Newsletter sign-up pages (GeoRisk) stand alone: no accounts, no app header.
  const site = path === "/georisk" || path === "/georisk/welcome";
  let ctx: Ctx | null = null;
  try {
    ctx = clerkOn && !site ? await maybeContext() : null;
  } catch {
    /* database not set up yet: the page itself explains */
  }
  const signedIn = !clerkOn || !!ctx;
  // Public site pages (signed-out home page, About us) bring their own header and footer.
  const landing = site || (path === "/" && clerkOn && !ctx) || path === "/about" || path === "/goodbye" || path === "/privacy";
  const inner = landing ? children : (
    <>
        <header className="border-b border-gray-200">
          <div className="mx-auto flex h-16 max-w-[1250px] items-center justify-between px-6">
            <Link href="/" aria-label="HANA home" className="flex items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/hana-logo.png" alt="hana." width={316} height={124} className="h-11 w-auto" />
            </Link>
            {signedIn && (
            <nav className="flex items-center gap-1 text-[15px]">
              <Link href="/" className="rounded-md px-3 py-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                Dashboard
              </Link>
              <Link href="/lists" className="rounded-md px-3 py-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                Email lists
              </Link>
              <Link href="/schedules" className="rounded-md px-3 py-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                Schedules
              </Link>
              <Link href="/new" className="ml-2 rounded-md bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark">
                New newsletter
              </Link>
              {clerkOn && (
                <Link href="/team" className="rounded-md px-3 py-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                  Team
                </Link>
              )}
              {clerkOn && ctx?.isAdmin && (
                <Link href="/admin" className="rounded-md px-3 py-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                  Admin
                </Link>
              )}
              {passwordOn && (
                <form action="/api/logout" method="post">
                  <button className="ml-2 rounded-md px-3 py-2 text-gray-500 hover:bg-gray-100">Sign out</button>
                </form>
              )}
              {clerkOn && <AccountMenu />}
            </nav>
            )}
          </div>
        </header>
        <div className="border-b border-gray-100 bg-brand-light/40">
          <p className="mx-auto max-w-[1250px] px-6 py-3 text-[15px] leading-relaxed text-gray-700">
            <strong className="font-semibold text-gray-900">Celebrating quality journalism.</strong> We believe that quality,
            human-written, long-form journalism should be read, shared and celebrated in its original form. In the age of AI
            answers and articles, we prefer to signpost the original artefact and reward authors with clear attribution and human
            attention. Hana was built to promote that mission.
          </p>
        </div>
        {(demoResearch || demoSend) && (
          <div className="bg-amber-50 text-center text-sm text-amber-900">
            <div className="mx-auto max-w-[1250px] px-6 py-2">
              <strong>Demo mode:</strong>{" "}
              {demoResearch && "sample articles instead of live research (set a search key, TAVILY_API_KEY or EXA_API_KEY, and an AI key, ANTHROPIC_API_KEY or OPENAI_API_KEY)"}
              {demoResearch && demoSend && "; "}
              {demoSend && "emails are logged, not sent (set RESEND_API_KEY)"}.
            </div>
          </div>
        )}
        {children}
    </>
  );
  return (
    <html lang="en-GB">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="font-sans">
        {clerkOn && !site ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            taskUrls={{ "choose-organization": "/session-tasks/choose-organization" }}
          >
            {inner}
          </ClerkProvider>
        ) : (
          inner
        )}
      </body>
    </html>
  );
}
