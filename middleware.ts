import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { authToken } from "@/lib/auth";
import { publicHere, publicUrl } from "@/lib/public-url";

/**
 * Sign-in gate.
 * - With Clerk keys set (CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY): accounts and
 *   teams. A signed-in user who hasn't chosen or created a team yet is sent to do that first.
 * - Without them: the old single-password gate (APP_PASSWORD), or no gate if that's unset.
 * Every API route also checks for a signed-in team itself (lib/api.ts), so this is the
 * navigation layer, not the only lock.
 * Public routes: the home page (landing page when signed out, Clerk only), sign-in, unsubscribe, the browser view of sent newsletters, health, cron.
 */
const PUBLIC = [
  /^\/about$/,
  /^\/goodbye$/,
  /^\/privacy$/,
  /^\/login/,
  /^\/api\/login/,
  /^\/sign-in/,
  /^\/sign-up/,
  /^\/api\/health/,
  /^\/api\/cron/,
  /^\/unsubscribe\//,
  /^\/api\/unsubscribe/,
  /^\/view\//,
];
const TEAM_TASK = "/session-tasks/choose-organization";
const isPublic = (p: string) => PUBLIC.some((r) => r.test(p));
const clerkOn = !!(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

const withClerk = clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;
  // Tell the layout which page this is (it hides the app header on the public home page).
  const next = () => {
    const headers = new Headers(req.headers);
    headers.set("x-hana-path", pathname);
    return NextResponse.next({ request: { headers } });
  };
  // "/" is public: signed-out visitors get the landing page; the page itself sends
  // signed-in users without a team to choose one.
  if (isPublic(pathname) || pathname === "/") return next();
  const a = await auth({ treatPendingAsSignedOut: false });
  const api = pathname.startsWith("/api/");
  if (!a.userId) {
    if (api) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    return a.redirectToSignIn({ returnBackUrl: publicHere(req).href });
  }
  if (a.sessionStatus === "pending" && !pathname.startsWith("/session-tasks")) {
    if (api) return NextResponse.json({ error: "Choose or create a team first" }, { status: 401 });
    return NextResponse.redirect(publicUrl(req, TEAM_TASK));
  }
  return next();
}, { signInUrl: "/sign-in", signUpUrl: "/sign-up" });

async function passwordGate(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.set("x-hana-path", pathname);
  const next = () => NextResponse.next({ request: { headers } });
  const password = process.env.APP_PASSWORD;
  if (!password) return next();
  if (isPublic(pathname)) return next();

  const cookie = req.cookies.get("hana_auth")?.value;
  if (cookie && cookie === (await authToken(password))) return next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const url = publicUrl(req, "/login");
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  return clerkOn ? withClerk(req, ev) : passwordGate(req);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
