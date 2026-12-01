export {};
// Scheduled editions to several addresses: editor's copy vs readers' clean copies, unsubscribes. Simulated Tavily + Claude + Resend: email content, saved draft, cost meter, skip path, failure path.
process.env.TAVILY_API_KEY = "tvly-test";
process.env.ANTHROPIC_API_KEY = "sk-ant-test";
process.env.RESEND_API_KEY = "re_test_key";
process.env.APP_URL = "https://new.hana.news";
process.env.TEST_EMAIL = "Mark@Mathison.ai";
process.env.DATABASE_URL = `file:/tmp/hana-sched-${Date.now()}.db`;
const MODE = process.env.SIM_MODE || "ok"; // ok | thin | searchdown
const now = Date.now(), day = 86400_000;
const hits = Array.from({ length: MODE === "thin" ? 1 : 6 }, (_, i) => ({ url: `https://www.${["bristolpost.co.uk", "bristol247.com", "bbc.co.uk", "theguardian.com", "bristol.ac.uk", "ft.com"][i]}/news/bristol/story-${i}`, title: `Bristol story ${i}`, w: 1500 + i * 100 }));
let sent: { to: string; subject: string; html: string; headers?: Record<string, string>; path: string }[] = [];
const reply = (o: unknown) => Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: JSON.stringify(o) }], stop_reason: "end_turn", usage: { input_tokens: 3000, output_tokens: 300 } });
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  const body = init?.body ? JSON.parse(init.body) : null;
  if (url.includes("api.tavily.com")) {
    if (MODE === "searchdown") return new Response("down", { status: 500 });
    return Response.json({ usage: { credits: 2 }, results: hits.map((h) => ({ url: h.url, title: h.title, content: "s", raw_content: "word ".repeat(h.w), published_date: new Date(now - day).toISOString(), score: 0.8 })) });
  }
  if (url.includes("api.anthropic.com")) {
    const text = body.messages.at(-1).content as string;
    if (text.includes("search queries")) return reply({ queries: ["a", "b", "c", "d", "e"] });
    if (text.includes("Pick up to")) return reply({ picks: [...text.matchAll(/\[(\d+)\]/g)].map((m) => ({ id: m[1], why: "good" })), rejected: [] });
    if (text.includes("Write only these parts")) return reply({ title: "Bristol this week", subject: "Six reads on Bristol this week", execSummary: hits.map((h) => ({ heading: h.title, text: "Takeaway." })), intro: "Editor's note." });
    return reply({ headline: "A headline", summary: "A summary of the article." });
  }
  if (url.includes("api.resend.com")) { const path = new URL(url).pathname; for (const b of Array.isArray(body) ? body : [body]) sent.push({ to: b.to, subject: b.subject, html: b.html, headers: b.headers, path }); return Response.json(Array.isArray(body) ? { data: body.map((_: unknown, i: number) => ({ id: `email_${i}` })) } : { id: "email_1" }); }
  const h = hits.find((x) => x.url === url);
  if (h) return new Response(`<html><head><meta property="og:image" content="https://img.example/${h.title}.jpg"><meta property="og:site_name" content="Bristol Post"></head><body><article>${"word ".repeat(h.w)}</article></body></html>`, { headers: { "content-type": "text/html" } });
  return new Response("nope", { status: 404 });
}) as any;
(async () => {
  const { saveSchedule, getSchedule, listSchedules, subscriberByToken, unsubscribeByToken } = await import("../lib/db");
  const { runScheduledEdition } = await import("../lib/autorun");
  const { splitEmails } = await import("../lib/format");
  const recipe = { settings: { topic: "Bristol UK News", numArticles: 6, daysBack: 1, customUrls: "", tone: "Professional" as const, audience: "locals", region: "United Kingdom" }, themeId: "bristol", editionLabel: "" };
  const cadence = { freq: "daily" as const, time: "07:00", tz: "Europe/London" };
  const show = (label: string, r: { status: string; message: string }) => {
    console.log(`\n== ${label}:`, r.status, "|", r.message);
    for (const e of sent) {
      const unsub = e.html.match(/https:\/\/new\.hana\.news\/unsubscribe\/[\w-]+/)?.[0];
      console.log(`   to ${e.to.padEnd(20)} ${e.path.padEnd(13)} banner:${e.html.includes("Open in HANA") ? "yes" : "no "} unsub-link:${unsub ? "yes" : "no "} List-Unsubscribe:${e.headers?.["List-Unsubscribe"] ? "yes" : "no "} footer:${/subscribed to Healthcare/.test(e.html) ? "yes" : "no "} | ${e.subject.slice(0, 40)}`);
    }
    sent = [];
  };
  const id = await saveSchedule({ name: "Healthcare M&A by Mathison", recipient: splitEmails("sam@alphahelix.com, mark@mathison.ai, jo@client.com").valid.join(", "), enabled: true, next_run_at: null, cadence, recipe });

  show(MODE === "ok" ? "Mark + Sam + Jo" : `${MODE}, Mark + Sam + Jo`, await runScheduledEdition((await getSchedule(id))!));
  if (MODE !== "ok") return;

  // Sam clicks unsubscribe (page lookup, then the button)
  const { scheduleRecipientTokens } = await import("../lib/db");
  const samToken = (await scheduleRecipientTokens(id, ["sam@alphahelix.com"])).get("sam@alphahelix.com")!.token;
  console.log("\n   unsubscribe page sees:", JSON.stringify(await subscriberByToken(samToken)));
  console.log("   unsubscribe ->", await unsubscribeByToken(samToken), "| page now:", JSON.stringify(await subscriberByToken(samToken)));
  console.log("   schedules list shows unsubscribed:", JSON.stringify((await listSchedules()).find((s) => s.id === id)!.optedOut));
  show("next run after Sam unsubscribed", await runScheduledEdition((await getSchedule(id))!));

  // Sam alone on a schedule (like the screenshot), Mark not on it
  const solo = await saveSchedule({ name: "Healthcare M&A by Mathison", recipient: "sam@alphahelix.com", enabled: true, next_run_at: null, cadence, recipe });
  show("Sam only (Mark is editor via TEST_EMAIL)", await runScheduledEdition((await getSchedule(solo))!));
  console.log("   Sam on the new schedule is a fresh subscription:", (await scheduleRecipientTokens(solo, ["sam@alphahelix.com"])).get("sam@alphahelix.com")!.unsubscribed === false);
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
