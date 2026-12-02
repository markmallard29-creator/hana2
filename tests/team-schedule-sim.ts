export {};
// A scheduled run for an unapproved team (demo mode: sample articles, sends logged):
// members get it, strangers are held back, notes go to the schedule's editor, sender is per team.
process.env.DATABASE_URL = `file:/tmp/hana-tsched-${Date.now()}.db`;
(async () => {
  const db = await import("../lib/db");
  const { withLimit, withTeam, runWith } = await import("../lib/context");
  const { runScheduledEdition } = await import("../lib/autorun");
  const logs: string[] = [];
  const orig = console.log;
  console.log = (...a: unknown[]) => { logs.push(a.join(" ")); };
  const t = await db.upsertTeam({ id: "org_acme", name: "Acme Comms", approved: false, house: false });
  await db.updateTeamSettings(t.id, { sender_name: null, reply_to: "jo@acme.com", postal_address: "1 High St, Bath BA1 1AA" });
  await db.upsertMember(t.id, "u_jo", "jo@acme.com");
  await db.upsertMember(t.id, "u_al", "al@acme.com");
  const team = withLimit((await db.getTeamRow(t.id))!);
  const ctx = { team, userId: "u_jo", userEmail: "jo@acme.com", isAdmin: false, canManageTeam: true };
  const id = await runWith({ editionId: null, ctx }, () => db.saveSchedule({ name: "Acme weekly", recipient: "jo@acme.com, al@acme.com, stranger@gmail.com", editor_email: "jo@acme.com", enabled: true, next_run_at: null,
    cadence: { freq: "weekly", day: 1, time: "07:00", tz: "Europe/London" }, recipe: { settings: { topic: "Bath news", numArticles: 5, daysBack: 7, customUrls: "", tone: "Professional", audience: "locals" }, themeId: "hana", editionLabel: "" } }));
  const sch = (await db.getScheduleForRun(id))!;
  const r = await withTeam(team, "jo@acme.com", () => runScheduledEdition(sch));
  console.log = orig;
  console.log("== unapproved team:", r.status, "|", r.message);
  console.log("   sends:", logs.filter((l) => l.startsWith("[demo send]")).join(" || "));
  const { senderFor } = await import("../lib/team");
  console.log("   from:", senderFor(team).from, "| reply-to:", senderFor(team).replyTo);
  const saved = r.newsletterId ? await runWith({ editionId: null, ctx }, () => db.getNewsletter(r.newsletterId!)) : null;
  console.log("   draft saved in Acme's team:", !!saved, "| visible to another team:", !!(r.newsletterId && (await runWith({ editionId: null, ctx: { ...ctx, team: withLimit(await db.upsertTeam({ id: "org_other", name: "Other", approved: false, house: false })) } }, () => db.getNewsletter(r.newsletterId!)))));
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
