import "server-only";
import { NextResponse } from "next/server";
import { NotSignedIn, contextForRequest, runWith } from "./context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Wrap a route handler: works out the signed-in team once (lib/context.ts), tags paid
 * calls with the edition from `x-hana-edition`, and turns thrown errors into JSON.
 * Every route needs a signed-in team unless marked { public: true } (cron), so a gap in the
 * middleware can't let anyone run paid searches.
 */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>, opts: { public?: boolean } = {}) {
  return async (...args: A) => {
    const req = args[0] instanceof Request ? args[0] : null;
    const edition = req?.headers.get("x-hana-edition") ?? null;
    try {
      const ctx = await contextForRequest();
      if (!ctx && !opts.public) return fail("Not signed in", 401);
      return await runWith({ editionId: edition && UUID.test(edition) ? edition : null, ctx }, () => fn(...args));
    } catch (e) {
      if (e instanceof NotSignedIn) return fail("Not signed in", 401);
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[api]", msg);
      if (/UNIQUE constraint failed: lists\./.test(msg)) return fail("A list with that name already exists.", 409);
      return fail(msg, 500);
    }
  };
}
