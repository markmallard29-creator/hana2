export {};
// Tavily comes up short -> Exa fills the gap: automatically in schedules, and the same research()
// call the step-2 "Fill the rest from Exa" button makes. Per-publication limit holds across both.
process.env.TAVILY_API_KEY = "tvly-test";
if (process.env.SIM_MODE !== "noexa") process.env.EXA_API_KEY = "exa-test";
process.env.ANTHROPIC_API_KEY = "sk-ant-test";
process.env.RESEND_API_KEY = "re_test";
process.env.TEST_EMAIL = "mark@mathison.ai";
process.env.APP_URL = "https://new.hana.news";
process.env.DATABASE_URL = `file:/tmp/hana-topup-${Date.now()}.db`;
const now = Date.now(), day = 86400_000;
const hit = (dom: string, i: number) => ({ url: `https://www.${dom}/news/story-${dom.length}-${i}`, title: `${dom} story ${i}`, w: 900 });
const TAVILY = [hit("bristolpost.co.uk", 1), hit("bristol247.com", 1)];
const EXA = [hit("bristolpost.co.uk", 2), hit("bristolpost.co.uk", 3), hit("bristol247.com", 2), hit("bristolworld.com", 1), hit("bbc.co.uk", 1), hit("theguardian.com", 1), TAVILY[0]];
const all = [...TAVILY, ...EXA];
const calls: string[] = [];
let sent: string[] = [];
const reply = (o: unknown) => Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: JSON.stringify(o) }], stop_reason: "end_turn", usage: { input_tokens: 3000, output_tokens: 300 } });
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  const body = init?.body ? JSON.parse(init.body) : null;
  if (url.includes("api.tavily.com")) { calls.push("tavily"); return Response.json({ usage: { credits: 2 }, results: TAVILY.map((h) => ({ url: h.url, title: h.title, content: "s", raw_content: "word ".repeat(h.w), published_date: new Date(now - day / 2).toISOString(), score: 0.8 })) }); }
  if (url.includes("api.exa.ai")) { calls.push("exa"); return Response.json({ costDollars: { total: 0.01 }, results: EXA.map((h) => ({ url: h.url, title: h.title, text: "word ".repeat(h.w), publishedDate: new Date(now - day / 2).toISOString() })) }); }
  if (url.includes("api.anthropic.com")) {
    const text = body.messages.at(-1).content as string;
    if (text.includes("search queries")) return reply({ queries: ["a", "b", "c", "d", "e"] });
    if (text.includes("Pick up to")) return reply({ picks: [...text.matchAll(/\[(\d+)\]/g)].map((m) => ({ id: m[1], why: "good" })), rejected: [] });
    if (text.includes("Write only these parts")) return reply({ title: "Bristol today", subject: "Bristol today", execSummary: [], intro: "Note." });
    return reply({ headline: "A headline", summary: "A summary." });
  }
  if (url.includes("api.resend.com")) { for (const b of Array.isArray(body) ? body : [body]) sent.push(b.to); return Response.json({ id: "e" }); }
  const h = all.find((x) => x.url === url);
  if (h) return new Response(`<html><body><article>${"word ".repeat(h.w)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  return new Response("nope", { status: 404 });
}) as any;
(async () => {
  const { saveSchedule, getSchedule, getNewsletter } = await import("../lib/db");
  const { runScheduledEdition } = await import("../lib/autorun");
  const { research } = await import("../lib/research");
  const { domainOf } = await import("../lib/meta");
  const settings = { topic: "Bristol UK News", numArticles: 6, daysBack: 1, customUrls: "", tone: "Professional" as const, audience: "locals", region: "United Kingdom", search: "tavily" as const };
  const id = await saveSchedule({ name: "HANA Bristol daily", recipient: "mark@mathison.ai", enabled: true, next_run_at: null, cadence: { freq: "daily", time: "07:00", tz: "Europe/London" }, recipe: { settings, themeId: "bristol", editionLabel: "" } });
  const r = await runScheduledEdition((await getSchedule(id))!);
  const arts = r.newsletterId ? (await getNewsletter(r.newsletterId))!.draft.articles : [];
  const byDom: Record<string, number> = {};
  for (const a of arts) byDom[domainOf(a.url)] = (byDom[domainOf(a.url)] ?? 0) + 1;
  console.log(`== schedule (${process.env.SIM_MODE === "noexa" ? "no Exa key" : "Exa key set"}):`, r.status, "|", r.message);
  console.log("   engines called:", [...new Set(calls)].join(" then "), "| via:", JSON.stringify(arts.map((a) => a.via)));
  console.log("   per publication:", JSON.stringify(byDom), "| duplicate URLs:", arts.length - new Set(arts.map((a) => a.url)).size);
  if (process.env.SIM_MODE === "noexa") return;
  // What the step-2 button sends: settings with search "exa", the edition's URLs, count = shortfall, topUp
  const have = TAVILY.map((h) => h.url);
  const more = await research({ ...settings, search: "exa" }, have, 4, () => {}, have);
  const d2: Record<string, number> = {};
  for (const u of [...have, ...more.map((a) => a.url)]) d2[domainOf(u)] = (d2[domainOf(u)] ?? 0) + 1;
  console.log("\n== step-2 top-up: got", more.length, "of 4 | via:", [...new Set(more.map((a) => a.via))].join(), "| edition per publication:", JSON.stringify(d2), "| repeats Tavily's:", more.some((a) => have.includes(a.url)));
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
