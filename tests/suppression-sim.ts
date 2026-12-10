export {};
// Opt-outs outlive the list or schedule they were made on: delete it (or remove the reader),
// type the address in again, and it must start out unsubscribed.
// Run: NODE_OPTIONS=--conditions=react-server npx tsx tests/suppression-sim.ts
process.env.DATABASE_URL = `file:/tmp/hana-suppress-${Date.now()}.db`;

let failures = 0;
const check = (label: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : `  -> ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};

(async () => {
  const db = await import("../lib/db");
  const cadence = { freq: "daily" as const, time: "07:00", tz: "Europe/London" };
  const recipe = { settings: { topic: "Test", numArticles: 5, daysBack: 1, customUrls: "", tone: "Professional" as const, audience: "x", region: "United Kingdom" }, themeId: "hana", editionLabel: "" };
  const tokenOf = async (listId: string, email: string) => (await db.getSubscribers(listId)).find((s) => s.email === email)!;

  // 1. List deleted after a reader unsubscribed.
  const aId = await db.createList("Weekly A");
  await db.addSubscribers(aId, "sam@alphahelix.com\njo@client.com");
  await db.unsubscribeByToken((await tokenOf(aId, "sam@alphahelix.com")).token);
  await db.deleteList(aId);
  const bId = await db.createList("Weekly B");
  const r1 = await db.addSubscribers(bId, "Sam@AlphaHelix.com\njo@client.com\nnew@client.com");
  check("re-adding an opted-out address to a new list reports it as opted out", r1.optedOut.join() === "sam@alphahelix.com" && r1.added === 2, r1);
  check("...and it is never in the send list", !(await db.getSubscribers(bId, true)).some((s) => s.email === "sam@alphahelix.com"));
  check("jo, who never unsubscribed, is added normally", (await db.getSubscribers(bId, true)).some((s) => s.email === "jo@client.com"));

  // 2. Reader removed by hand after unsubscribing.
  await db.unsubscribeByToken((await tokenOf(bId, "new@client.com")).token);
  await db.removeSubscriber((await tokenOf(bId, "new@client.com")).id);
  const r2 = await db.addSubscribers(bId, "new@client.com");
  check("removing an opted-out reader and adding them back keeps them opted out", r2.optedOut.join() === "new@client.com" && r2.added === 0, r2);

  // 3. Removing a reader who never unsubscribed leaves no suppression.
  await db.removeSubscriber((await tokenOf(bId, "jo@client.com")).id);
  const r3 = await db.addSubscribers(bId, "jo@client.com");
  check("removing a subscribed reader and adding them back works", r3.added === 1 && r3.optedOut.length === 0, r3);

  // 4. Schedule deleted after a reader unsubscribed.
  const s1 = await db.saveSchedule({ name: "Healthcare M&A", recipient: "pat@fund.com, lee@fund.com", enabled: true, next_run_at: null, cadence, recipe });
  const t1 = await db.scheduleRecipientTokens(s1, ["pat@fund.com", "lee@fund.com"]);
  await db.unsubscribeByToken(t1.get("pat@fund.com")!.token);
  await db.deleteSchedule(s1);
  check("deleting a schedule removes it", (await db.getSchedule(s1)) == null);
  const s2 = await db.saveSchedule({ name: "Healthcare M&A v2", recipient: "pat@fund.com, lee@fund.com", enabled: true, next_run_at: null, cadence, recipe });
  check("a new schedule shows the opted-out reader before its first send", (await db.scheduleOptOuts(s2)).includes("pat@fund.com"));
  const listed = (await db.listSchedules()).find((x) => x.id === s2)!;
  check("...and so does the schedules list", listed.optedOut!.join() === "pat@fund.com", listed.optedOut);
  const t2 = await db.scheduleRecipientTokens(s2, ["pat@fund.com", "lee@fund.com"]);
  check("at send time the opted-out reader is skipped", t2.get("pat@fund.com")!.unsubscribed && !t2.get("lee@fund.com")!.unsubscribed, Object.fromEntries(t2));

  // 5. Opt-outs from a list also carry to schedules, and the other way round.
  const s3 = await db.saveSchedule({ name: "Other", recipient: "sam@alphahelix.com", enabled: true, next_run_at: null, cadence, recipe });
  const t3 = await db.scheduleRecipientTokens(s3, ["sam@alphahelix.com"]);
  check("an opt-out from a deleted list also applies to the team's schedules", t3.get("sam@alphahelix.com")!.unsubscribed);
  const r5 = await db.addSubscribers(bId, "pat@fund.com");
  check("an opt-out from a deleted schedule also applies to the team's lists", r5.optedOut.join() === "pat@fund.com", r5);

  console.log(failures ? `\n${failures} FAILED` : "\nall passed");
  process.exit(failures ? 1 : 0);
})();
