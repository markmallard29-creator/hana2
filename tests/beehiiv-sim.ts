export {};
// GeoRisk through beehiiv: send-time maths, the scheduled run creating a beehiiv post (confirmed
// at the send time; "Run now" only a draft), failures, the public sign-up endpoint and the page's data.
// Simulated Tavily + Claude + Resend + beehiiv. Run: NODE_OPTIONS=--conditions=react-server npx tsx tests/beehiiv-sim.ts
process.env.TAVILY_API_KEY = "tvly-test";
process.env.ANTHROPIC_API_KEY = "sk-ant-test";
process.env.RESEND_API_KEY = "re_test_key";
process.env.BEEHIIV_API_KEY = "bh_test_key";
process.env.APP_URL = "https://app.hana.news";
process.env.TEST_EMAIL = "mark@mathison.ai";
const PUB = "pub_00000000-1111-2222-3333-444444444444";
process.env.GEORISK_PUBLICATION_ID = PUB;
process.env.DATABASE_URL = `file:/tmp/hana-beehiiv-${Date.now()}.db`;

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}`);
  if (!ok) failures++;
};

const now = Date.now(), day = 86400_000;
const hits = Array.from({ length: 6 }, (_, i) => ({ url: `https://www.${["bbc.co.uk", "theguardian.com", "ft.com", "reuters.com", "euronews.com", "theregister.com"][i]}/news/story-${i}`, title: `Threat story ${i}`, w: 1500 + i * 100 }));
let resendSent: { to: string; html: string }[] = [];
let posts: { body: any; path: string }[] = [];
let subs: any[] = [];
let beehiivMode: "ok" | "forbidden" | "buildfail" = "ok";
const reply = (o: unknown) => Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: JSON.stringify(o) }], stop_reason: "end_turn", usage: { input_tokens: 3000, output_tokens: 300 } });
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  const body = init?.body ? JSON.parse(init.body) : null;
  if (url.includes("api.tavily.com"))
    return Response.json({ usage: { credits: 2 }, results: hits.map((h) => ({ url: h.url, title: h.title, content: "s", raw_content: "word ".repeat(h.w), published_date: new Date(now - day / 2).toISOString(), score: 0.8 })) });
  if (url.includes("api.anthropic.com")) {
    const text = body.messages.at(-1).content as string;
    if (text.includes("search queries")) return reply({ queries: ["a", "b", "c", "d", "e"] });
    if (text.includes("Pick up to")) return reply({ picks: [...text.matchAll(/\[(\d+)\]/g)].map((m) => ({ id: m[1], why: "good" })), rejected: [] });
    if (text.includes("Write only these parts"))
      return reply({ title: "Critical Infrastructure Under Pressure", subject: "GeoRisk: cables, cyber and drones", execSummary: hits.map((h) => ({ heading: h.title, text: "Takeaway for the morning." })), intro: "Editor's note." });
    return reply({ headline: "A headline", summary: "A summary of the article, long enough to show on the page." });
  }
  if (url.includes("api.resend.com")) {
    for (const b of Array.isArray(body) ? body : [body]) resendSent.push({ to: b.to, html: b.html });
    return Response.json(Array.isArray(body) ? { data: body.map((_: unknown, i: number) => ({ id: `email_${i}` })) } : { id: "email_1" });
  }
  if (url.startsWith("https://api.beehiiv.com/v2/")) {
    const path = new URL(url).pathname + new URL(url).search;
    if (init?.headers?.Authorization !== "Bearer bh_test_key") return Response.json({ errors: [{ message: "bad key" }] }, { status: 401 });
    if (init?.method === "POST" && path.endsWith("/posts")) {
      if (beehiivMode === "forbidden") return Response.json({ errors: [{ message: "Send API not enabled" }] }, { status: 403 });
      posts.push({ body, path });
      return Response.json({ data: { id: `post_${posts.length}`, preview_url: `https://preview.beehiiv.com/post_${posts.length}` } }, { status: 201 });
    }
    if (init?.method === "GET" && /\/posts\/post_\d+$/.test(path)) {
      if (beehiivMode === "buildfail") return Response.json({ errors: [{ code: "POST_CREATION_FAILED" }] }, { status: 404 });
      return Response.json({ data: { id: "post_x", status: "confirmed" } });
    }
    if (init?.method === "GET" && path.includes("/posts?")) {
      const s = Math.floor(now / 1000);
      return Response.json({
        data: [
          { title: "Tomorrow's (scheduled, not sent)", subtitle: "x", web_url: "https://georisk.beehiiv.com/p/tomorrow", publish_date: s + 3600 },
          { title: "Undersea cables", subtitle: "Cables · Drones", web_url: "https://georisk.beehiiv.com/p/cables", publish_date: s - 86400 },
          { title: "Shadow fleet", subtitle: "", web_url: "https://georisk.beehiiv.com/p/fleet", publish_date: s - 2 * 86400 },
        ],
      });
    }
    if (init?.method === "POST" && path.endsWith("/subscriptions")) {
      subs.push(body);
      return Response.json({ data: { id: "sub_1", email: body.email, status: "validating" } });
    }
    return Response.json({ errors: [{ message: "not found" }] }, { status: 404 });
  }
  const h = hits.find((x) => x.url === url);
  if (h) return new Response(`<html><head><meta property="og:site_name" content="Some Outlet"></head><body><article>${"word ".repeat(h.w)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  return new Response("nope", { status: 404 });
}) as any;

(async () => {
  const { sendSlot } = await import("../lib/beehiiv");
  const { zonedToUtc } = await import("../lib/cadence");

  console.log("\n== send-time maths (UK time)");
  const at = (y: number, m: number, d: number, h: number, mi: number) => zonedToUtc(y, m, d, h, mi, "Europe/London");
  let s = sendSlot("07:00", "Europe/London", at(2026, 12, 17, 6, 15));
  check(s.at?.toISOString() === "2026-12-17T07:00:00.000Z" && !s.late, "06:15 in winter: scheduled for 07:00 GMT");
  s = sendSlot("07:00", "Europe/London", at(2026, 7, 1, 6, 15));
  check(s.at?.toISOString() === "2026-07-01T06:00:00.000Z", "06:15 in summer: scheduled for 07:00 BST (06:00 UTC)");
  s = sendSlot("07:00", "Europe/London", at(2026, 12, 17, 7, 40));
  check(s.at === null && !s.late, "07:40 (a little late): send straight away");
  s = sendSlot("07:00", "Europe/London", at(2026, 12, 17, 11, 0));
  check(s.at === null && s.late, "11:00 (too late): draft only");

  const { saveSchedule, getSchedule, schedulesForPublication, latestScheduleEdition } = await import("../lib/db");
  const { runScheduledEdition } = await import("../lib/autorun");
  const { formatRunTime } = await import("../lib/cadence");
  // Send time one hour from now (UK), schedule time earlier: a normal 06:15 run.
  const inAnHour = formatRunTime(new Date(now + 3600_000).toISOString()).split(", ").pop()!;
  const recipe = {
    settings: { topic: "Geopolitical threats to the UK, US and Europe", numArticles: 6, daysBack: 1, customUrls: "", tone: "Professional" as const, audience: "risk teams", region: "United Kingdom" },
    themeId: "hana",
    editionLabel: "",
    beehiiv: { publicationId: PUB, sendTime: inAnHour },
  };
  const id = await saveSchedule({ name: "GeoRisk", recipient: "mark@mathison.ai", enabled: true, next_run_at: null, cadence: { freq: "daily", time: "00:00", tz: "Europe/London" }, recipe });

  console.log("\n== scheduled run");
  let r = await runScheduledEdition((await getSchedule(id))!);
  console.log("   ", r.status, "|", r.message);
  check(r.status === "sent" && posts.length === 1, "one beehiiv post created");
  const p = posts[0]?.body;
  check(posts[0]?.path === `/v2/publications/${PUB}/posts`, "posted to the GeoRisk publication");
  check(p?.status === "confirmed" && !!p?.scheduled_at && Math.abs(new Date(p.scheduled_at).getTime() - (now + 3600_000)) < 120_000, "confirmed, scheduled for the send time");
  check(p?.email_settings?.email_subject_line === "GeoRisk: cables, cyber and drones", "subject line carried over");
  check(typeof p?.body_content === "string" && p.body_content.startsWith("<table") && !/<style|unsubscribe/i.test(p.body_content), "content-only HTML (no styles, no footer)");
  check(p?.title === "Critical Infrastructure Under Pressure" && p?.subtitle.includes(" · "), "title and subtitle");
  check(resendSent.length === 1 && resendSent[0].to === "mark@mathison.ai", "heads-up copy to Mark only");
  check(/Goes to subscribers through beehiiv at \d\d:\d\d/.test(resendSent[0]?.html ?? "") && resendSent[0].html.includes("app.beehiiv.com"), "heads-up says when and links to beehiiv");
  check(/scheduled in beehiiv for/.test(r.message), "run message says it's scheduled");

  console.log("\n== Run now");
  posts = [];
  resendSent = [];
  r = await runScheduledEdition((await getSchedule(id))!, { manual: true });
  console.log("   ", r.status, "|", r.message);
  check(posts[0]?.body.status === "draft" && !posts[0]?.body.scheduled_at, "Run now: beehiiv draft only, never scheduled");
  check((resendSent[0]?.html ?? "").includes("Test run"), "heads-up says it's a test");

  console.log("\n== beehiiv refuses (plan or key)");
  posts = [];
  resendSent = [];
  beehiivMode = "forbidden";
  r = await runScheduledEdition((await getSchedule(id))!);
  console.log("   ", r.status, "|", r.message);
  check(r.status === "failed" && /403/.test(r.message), "run fails with the reason");
  check(resendSent.length === 1 && /failed/i.test(resendSent[0].html), "Mark gets a failure note, no heads-up");

  console.log("\n== beehiiv accepts, then can't build the post");
  resendSent = [];
  beehiivMode = "buildfail";
  r = await runScheduledEdition((await getSchedule(id))!);
  console.log("   ", r.status, "|", r.message);
  check(r.status === "failed" && /couldn't build/.test(r.message), "build failure caught");
  beehiivMode = "ok";

  console.log("\n== page data");
  const sch = await schedulesForPublication(PUB);
  check(sch.length === 1 && sch[0].id === id, "finds the house schedule for the publication");
  const ed = await latestScheduleEdition(id);
  check(!!ed && ed.draft.articles.length >= 3 && ed.draft.articles.every((a) => a.url.startsWith("https://")), "latest edition with linked articles");
  const { sentPosts } = await import("../lib/beehiiv");
  const arch = await sentPosts(PUB, 3);
  check(arch.length === 2 && arch[0].title === "Undersea cables", "archive skips the post still waiting to send, newest first");

  console.log("\n== sign-up endpoint");
  const { POST } = await import("../app/api/subscribe/route");
  const call = async (b: unknown, origin = "https://georisk.hana.news", ip = "1.1.1.1") =>
    POST(new Request("https://georisk.hana.news/api/subscribe", { method: "POST", headers: { "content-type": "application/json", origin, "x-forwarded-for": ip }, body: JSON.stringify(b) }));
  let res = await call({ site: "georisk", email: "reader@example.com" });
  check(res.status === 200 && subs.length === 1, "valid address: 200");
  check(subs[0]?.double_opt_override === "on" && subs[0]?.reactivate_existing === false && subs[0]?.utm_source === "georisk.hana.news", "double opt-in forced, no silent reactivation, source tagged");
  res = await call({ site: "georisk", email: "not-an-email" });
  check(res.status === 400, "bad address: 400");
  res = await call({ site: "georisk", email: "bot@example.com", company: "Acme" });
  check(res.status === 200 && subs.length === 1, "honeypot: pretends, sends nothing");
  res = await call({ site: "georisk", email: "x@example.com" }, "https://evil.example");
  check(res.status === 403, "other sites can't post to it");
  res = await call({ site: "georisk", email: "y@example.com" }, "https://app.hana.news", "2.2.2.2");
  check(res.status === 200, "preview page on app.hana.news allowed");
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await call({ site: "georisk", email: `z${i}@example.com` }, undefined, "3.3.3.3")).status;
  check(last === 429, "sixth try in ten minutes from one address: 429");

  console.log(failures ? `\n${failures} FAILED` : "\nall passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
