export {};
// Accounts and teams, simulated (no Clerk): upgrading a pre-accounts database, isolation between
// two teams, the owner claiming the old data, and the guardrails (allowance, members only, sender).
import { createClient } from "@libsql/client";
const file = `/tmp/hana-teams-${Date.now()}.db`;
process.env.DATABASE_URL = `file:${file}`;
process.env.EMAIL_FROM = "HANA <newsletter@hana.news>";
process.env.SENDER_ADDRESS = "Sutherland House, Clifton Park, Bristol BS8 3BP";
process.env.TEST_EMAIL = "mark@mathison.ai";
const check = (label: string, ok: boolean, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` | ${extra}` : ""}`); if (!ok) process.exitCode = 1; };

(async () => {
  // 1. A database as it was before accounts (schema 1), with foreign keys on.
  const old = createClient({ url: `file:${file}` });
  await old.execute("PRAGMA foreign_keys = ON");
  await old.batch([
    `CREATE TABLE lists (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE subscribers (id TEXT PRIMARY KEY, list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE, email TEXT NOT NULL COLLATE NOCASE, name TEXT, token TEXT NOT NULL UNIQUE, unsubscribed_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (list_id, email))`,
    `CREATE TABLE newsletters (id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'draft', topic TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, html TEXT, list_id TEXT, recipients INTEGER, sent_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE usage_events (id INTEGER PRIMARY KEY AUTOINCREMENT, edition_id TEXT, provider TEXT NOT NULL, kind TEXT NOT NULL, model TEXT, units REAL NOT NULL DEFAULT 0, unit_label TEXT NOT NULL, cost_usd REAL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE schedules (id TEXT PRIMARY KEY, name TEXT NOT NULL, recipe TEXT NOT NULL, cadence TEXT NOT NULL, recipient TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, next_run_at TEXT, last_run_at TEXT, last_status TEXT, last_message TEXT, last_newsletter_id TEXT, running_since TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE schedule_recipients (schedule_id TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE, token TEXT NOT NULL UNIQUE, unsubscribed_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (schedule_id, email))`,
    `INSERT INTO lists (id, name) VALUES ('L1', 'Media Morph')`,
    ...Array.from({ length: 5 }, (_, i) => `INSERT INTO subscribers (id, list_id, email, token) VALUES ('S${i}', 'L1', 'exec${i}@corp.com', 'tok${i}')`),
    `INSERT INTO newsletters (id, topic, data) VALUES ('11111111-1111-4111-8111-111111111111', 'Media', '{"settings":{"topic":"Media"},"articles":[]}')`,
    `INSERT INTO schedules (id, name, recipe, cadence, recipient) VALUES ('SCH1', 'Healthcare M&A', '{"settings":{"topic":"x"}}', '{"freq":"daily","time":"07:00","tz":"Europe/London"}', 'sam@alphahelix.com')`,
    `INSERT INTO usage_events (edition_id, provider, kind, units, unit_label, cost_usd) VALUES ('11111111-1111-4111-8111-111111111111', 'tavily', 'search', 2, 'credits', 0.016)`,
  ], "write");
  old.close();

  const db = await import("../lib/db");
  const { runWith, withLimit } = await import("../lib/context");
  const team = await import("../lib/team");
  const as = async <T>(t: import("../lib/db").TeamRow, email: string, fn: () => Promise<T>, edition: string | null = null) =>
    runWith({ editionId: edition, ctx: { team: withLimit((await db.getTeamRow(t.id))!), userId: "u", userEmail: email, isAdmin: false, canManageTeam: true } }, fn);

  // 2. Upgrade: the first query runs the migration.
  const A = await db.upsertTeam({ id: "org_mark", name: "Mathison", approved: false, house: false });
  const raw = createClient({ url: `file:${file}` });
  const q = async (sql: string) => (await raw.execute(sql)).rows;
  check("migration keeps every subscriber", Number((await q("SELECT COUNT(*) n FROM subscribers"))[0].n) === 5);
  check("old rows go to the built-in team", (await q("SELECT DISTINCT team_id t FROM newsletters UNION SELECT DISTINCT team_id FROM lists UNION SELECT DISTINCT team_id FROM schedules"))
    .every((r) => r.t === "solo"));
  check("schema recorded as 2", (await q("SELECT value FROM meta WHERE key='schema'"))[0]?.value === "2");

  // 3. The owner's first sign-in claims the old data (once), and their team becomes the approved house team.
  check("owner claims old data", await db.claimSoloData(A.id));
  check("claim happens only once", !(await db.claimSoloData("org_other")));
  const mark = (await db.getTeamRow(A.id))!;
  check("owner's team is approved, house", mark.approved && mark.house);
  await db.upsertMember(A.id, "u_mark", "mark@mathison.ai");
  const aLists = await as(mark, "mark@mathison.ai", () => db.getLists());
  check("owner sees Media Morph and its 5 subscribers", aLists.length === 1 && aLists[0].active === 5);
  check("owner sees old schedule", (await as(mark, "mark@mathison.ai", () => db.listSchedules())).length === 1);
  check("owner sees old cost", (await as(mark, "mark@mathison.ai", () => db.usageThisMonth())).totalUsd > 0);

  // 4. A second team, signed up from outside: sees nothing of Mark's, can't touch it.
  const B = await db.upsertTeam({ id: "org_acme", name: "Acme Comms", approved: false, house: false });
  await db.upsertMember(B.id, "u_jo", "jo@acme.com");
  const asB = <T>(fn: () => Promise<T>, ed: string | null = null) => as(B, "jo@acme.com", fn, ed);
  check("B sees no newsletters", (await asB(() => db.listNewsletters())).length === 0);
  check("B sees no lists", (await asB(() => db.getLists())).length === 0);
  check("B can't open Mark's newsletter", (await asB(() => db.getNewsletter("11111111-1111-4111-8111-111111111111"))) === null);
  check("B can't read Mark's subscribers", (await asB(() => db.getSubscribers("L1"))).length === 0);
  await asB(() => db.deleteList("L1"));
  await asB(() => db.removeSubscriber("S0"));
  await asB(() => db.deleteNewsletter("11111111-1111-4111-8111-111111111111"));
  await asB(() => db.deleteSchedule("SCH1"));
  check("B's deletes did nothing to Mark's data", Number((await q("SELECT COUNT(*) n FROM subscribers"))[0].n) === 5 && (await q("SELECT 1 FROM lists WHERE id='L1'")).length === 1
    && (await q("SELECT 1 FROM newsletters")).length === 1 && (await q("SELECT 1 FROM schedules")).length === 1);
  await asB(() => db.saveDraft({ id: "11111111-1111-4111-8111-111111111111", settings: { topic: "HIJACK" } as never, articles: [], title: "x", intro: "", execSummary: [], subject: "", themeId: "hana", editionLabel: "", listId: null }));
  check("B can't overwrite Mark's draft by reusing its id", (await q("SELECT topic FROM newsletters"))[0].topic === "Media");
  let threw = false;
  try { await asB(() => db.saveSchedule({ id: "SCH1", name: "x", recipe: { settings: { topic: "x" } } as never, cadence: { freq: "daily", time: "07:00", tz: "Europe/London" }, recipient: "a@b.com", enabled: true, next_run_at: null })); } catch { threw = true; }
  check("B can't overwrite Mark's schedule", threw && (await q("SELECT name FROM schedules"))[0].name === "Healthcare M&A");
  check("same list name allowed in another team", !!(await asB(() => db.createList("Media Morph"))));
  let dup = false;
  try { await asB(() => db.createList("media morph")); } catch { dup = true; }
  check("names still unique within a team", dup);
  check("B can't see Mark's usage", (await asB(() => db.usageThisMonth())).totalUsd === 0 && (await asB(() => db.usageForEdition("11111111-1111-4111-8111-111111111111"))).calls === 0);
  check("signed out (accounts on): queries refuse", await runWith({ editionId: null, ctx: null }, () => db.listNewsletters()).then(() => false, (e) => /Not signed in/.test(e.message)));

  // 5. Guardrails for B (unapproved).
  const tB = withLimit((await db.getTeamRow(B.id))!);
  check("free allowance is 10", tB.limit === 10);
  for (let i = 0; i < 10; i++) {
    await db.insertUsage({ editionId: `ed-${i}`, teamId: B.id, provider: "tavily", kind: "search", units: 2, unitLabel: "credits", costUsd: 0.016 });
    await db.insertUsage({ editionId: `ed-${i}`, teamId: B.id, provider: "tavily", kind: "search", units: 2, unitLabel: "credits", costUsd: 0.016 });
  }
  check("10 editions counted (not 20 searches)", (await db.editionsThisMonth(B.id)) === 10);
  check("11th edition refused", !!(await asB(() => team.allowanceProblem(), "ed-new")));
  check("more searches on an edition already counted are fine", (await asB(() => team.allowanceProblem(), "ed-3")) === null);
  check("members only: stranger blocked", (await team.blockedRecipients(tB, ["jo@acme.com", "stranger@gmail.com"])).join() === "stranger@gmail.com");
  check("sender for B", team.senderFor(tB).from === '"Acme Comms via HANA" <newsletter@hana.news>', team.senderFor(tB).from);
  check("B must add a postal address before emailing readers", !!team.postalAddressProblem(tB));
  const tMark = withLimit(mark);
  check("Mark's team: no limit, sends as before", tMark.limit === null && team.senderFor(tMark).from === "HANA <newsletter@hana.news>" && team.senderFor(tMark).postalAddress.startsWith("Sutherland"));
  check("Mark's team never held back over a missing postal address", team.postalAddressProblem({ ...tMark, postal_address: null }) === null);
  check("Mark's team can email anyone", (await team.blockedRecipients(tMark, ["sam@alphahelix.com"])).length === 0);
  await db.insertUsage({ editionId: "ed-x", teamId: B.id, provider: "anthropic", kind: "summary", units: 1, unitLabel: "tokens", costUsd: 3.5 });
  check("spend backstop stops summaries too", !!(await asB(() => team.spendProblem())));
  await db.setTeamAccess(B.id, true, null);
  const tB2 = withLimit((await db.getTeamRow(B.id))!);
  await db.upsertMember(B.id, "u_fake", "fake@acme.com", false);
  check("unverified addresses don't count as members", !(await db.teamMemberEmails(B.id)).includes("fake@acme.com") && (await db.getMember(B.id, "u_fake"))?.verified === false);
  check("after approval: no limit, anyone, no spend cap", tB2.limit === null && (await team.blockedRecipients(tB2, ["stranger@gmail.com"])).length === 0 && (await team.spendProblem(tB2)) === null);
  const stats = await db.listTeamsWithStats();
  check("admin page stats", stats.find((s) => s.id === B.id)!.editions === 10 && stats.find((s) => s.id === A.id)!.newsletters === 1, JSON.stringify(stats.map((s) => [s.name, s.editions, s.members])));
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
