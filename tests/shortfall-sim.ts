export {};
// "Found nothing" explains itself: Tavily returns only articles older than Days back.
process.env.TAVILY_API_KEY = "tvly-test"; process.env.ANTHROPIC_API_KEY = "sk-ant-test";
process.env.DATABASE_URL = `file:/tmp/hana-short-${Date.now()}.db`;
const AGE = Number(process.env.AGE_DAYS ?? 3), day = 86400_000, now = Date.now();
const reply = (o: unknown) => Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: JSON.stringify(o) }], stop_reason: "end_turn", usage: { input_tokens: 2000, output_tokens: 200 } });
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url; const body = init?.body ? JSON.parse(init.body) : null;
  if (url.includes("api.tavily.com")) return Response.json({ usage: { credits: 2 }, results: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ url: `https://www.ft.com/content/${body.query.length}-${i}`, title: `Deal ${body.query} ${i}`, content: "s", raw_content: i === 8 ? "short" : "word ".repeat(800), published_date: new Date(now - AGE * day).toISOString(), score: 0.7 })) });
  if (url.includes("api.anthropic.com")) { const t = body.messages.at(-1).content as string;
    if (t.includes("search queries")) return reply({ queries: ["healthcare m&a uk", "nhs private deals", "pharma acquisition", "medtech merger", "care home buyout"] });
    return reply({ picks: [...t.matchAll(/\[(\d+)\]/g)].map((m) => ({ id: m[1], why: "ok" })), rejected: [] }); }
  return new Response(`<html><body><article>${"word ".repeat(800)}</article></body></html>`, { headers: { "content-type": "text/html" } });
}) as any;
(async () => {
  const { research, newStats, explainShortfall } = await import("../lib/research");
  const st = newStats();
  const s = { topic: "Healthcare M&A", numArticles: 8, daysBack: 1, customUrls: "", tone: "Professional" as const, audience: "business professionals", region: "United Kingdom", search: "tavily" as const };
  const arts = await research(s, [], 8, () => {}, [], st);
  console.log(`== articles ${AGE} days old, Days back 1: found ${arts.length}`);
  console.log("   note:", explainShortfall(st, s, 8));
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
