/**
 * The GeoRisk page must never wait long on beehiiv. Run:
 * NODE_OPTIONS=--conditions=react-server npx tsx tests/georisk-archive-sim.ts
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "georisk-")), "t.db")}`;
process.env.BEEHIIV_API_KEY = "test";
process.env.GEORISK_PUBLICATION_ID = "pub_12345678-test";

let mode: "hang" | "ok" | "error" = "hang";
let calls = 0;
let title = "One";
globalThis.fetch = ((_u: unknown, init?: RequestInit) => {
  calls++;
  if (mode === "error") return Promise.resolve(new Response("{}", { status: 500 }));
  if (mode === "ok")
    return Promise.resolve(Response.json({ data: [{ title, web_url: "https://x.beehiiv.com/p/1", publish_date: 1_700_000_000 }] }));
  return new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));
}) as typeof fetch;

const realNow = Date.now;
let skew = 0;
Date.now = () => realNow() + skew;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name: string, ok: boolean, extra = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name} ${extra}`);
};

async function main() {
  const { loadGeoRisk } = await import("../lib/georisk");
  const timed = async () => {
    const t = performance.now();
    const r = await Promise.race([loadGeoRisk(), sleep(20_000).then(() => null)]);
    return { r, ms: Math.round(performance.now() - t) };
  };
  let x = await timed();
  check("beehiiv hangs, nothing cached: page still loads", !!x.r && x.ms < 3000, `${x.ms}ms`);
  check("...without earlier editions, form open", x.r?.posts.length === 0 && x.r?.open === true);
  await sleep(9500); // the hung request times out
  const before = calls;
  x = await timed();
  check("just after a failure: no new request, instant", calls === before && x.ms < 200, `${x.ms}ms`);
  skew += 61_000;
  mode = "ok";
  x = await timed();
  check("beehiiv back: editions shown", x.r?.posts[0]?.title === "One", `${x.ms}ms`);
  skew += 11 * 60_000;
  mode = "hang";
  const c = calls;
  const many = await Promise.all([timed(), timed(), timed()]);
  check("stale copy, beehiiv hangs: old copy at once", many.every((m) => m.ms < 200 && m.r?.posts[0]?.title === "One"), many.map((m) => m.ms).join("/") + "ms");
  check("...one request for three visitors", calls === c + 1);
  await sleep(10_500);
  skew += 61_000;
  mode = "ok";
  title = "Two";
  await timed();
  await sleep(50);
  x = await timed();
  check("then refreshed behind the scenes", x.r?.posts[0]?.title === "Two");
  skew += 11 * 60_000;
  mode = "error";
  await timed();
  await sleep(50);
  x = await timed();
  check("beehiiv error: keeps the old copy", x.r?.posts[0]?.title === "Two");
  console.log(bad ? `${bad} failed` : "all passed");
  process.exit(bad ? 1 : 0);
}
main();
