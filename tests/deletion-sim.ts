export {};
// Deleting a team or a member (no Clerk): a team's data is erased and nothing else is touched;
// a departing member's schedules pass to another member; HANA's own team can't be deleted.
// Run: NODE_OPTIONS=--conditions=react-server npx tsx tests/deletion-sim.ts
import { createClient } from "@libsql/client";
const file = `/tmp/hana-delete-${Date.now()}.db`;
process.env.DATABASE_URL = `file:${file}`;

let failures = 0;
const check = (label: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : `  -> ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};

(async () => {
  const db = await import("../lib/db");
  const { runWith, withLimit } = await import("../lib/context");
  const as = async <T>(teamId: string, fn: () => Promise<T>) =>
    runWith({ editionId: null, ctx: { team: withLimit((await db.getTeamRow(teamId))!), userId: "u", userEmail: "x@y.z", isAdmin: false, canManageTeam: true } }, fn);
  const cadence = { freq: "daily" as const, time: "07:00", tz: "Europe/London" };
  const recipe = { settings: { topic: "T", numArticles: 5, daysBack: 1, customUrls: "", tone: "Professional" as const, audience: "x", region: "United Kingdom" }, themeId: "hana", editionLabel: "" };

  // Two teams with the same kinds of data, and the house team.
  await db.upsertTeam({ id: "org_house", name: "Mathison", approved: true, house: true });
  for (const id of ["org_acme", "org_beta"]) {
    await db.upsertTeam({ id, name: id, approved: true, house: false });
    await as(id, async () => {
      const list = await db.createList("Readers");
      await db.addSubscribers(list, "a@r.com\nb@r.com");
      await db.unsubscribeByToken((await db.getSubscribers(list)).find((s) => s.email === "a@r.com")!.token);
      await db.deleteList(list); // leaves a suppression
      const list2 = await db.createList("Readers 2");
      await db.addSubscribers(list2, "c@r.com");
      const sid = await db.saveSchedule({ name: "Daily", recipient: "c@r.com, d@r.com", enabled: true, next_run_at: null, cadence, recipe, editor_email: "jo@acme.com" });
      await db.scheduleRecipientTokens(sid, ["c@r.com", "d@r.com"]);
      await db.saveDraft({ settings: recipe.settings, articles: [], title: "T", subject: "S", listId: null } as never);
    });
  }
  await db.upsertMember("org_acme", "user_jo", "jo@acme.com", true);
  await db.upsertMember("org_acme", "user_al", "al@acme.com", true);
  await db.upsertMember("org_beta", "user_jo", "jo@acme.com", true);
  await db.upsertMember("org_beta", "user_kim", "kim@beta.com", true);

  const raw = createClient({ url: `file:${file}` });
  const count = async (team: string) => {
    const q = async (sql: string) => Number((await raw.execute({ sql, args: [team] })).rows[0].n);
    return {
      teams: await q("SELECT COUNT(*) n FROM teams WHERE id = ?"),
      lists: await q("SELECT COUNT(*) n FROM lists WHERE team_id = ?"),
      subscribers: await q("SELECT COUNT(*) n FROM subscribers WHERE list_id IN (SELECT id FROM lists WHERE team_id = ?)"),
      schedules: await q("SELECT COUNT(*) n FROM schedules WHERE team_id = ?"),
      recipients: await q("SELECT COUNT(*) n FROM schedule_recipients WHERE schedule_id IN (SELECT id FROM schedules WHERE team_id = ?)"),
      newsletters: await q("SELECT COUNT(*) n FROM newsletters WHERE team_id = ?"),
      suppressions: await q("SELECT COUNT(*) n FROM suppressions WHERE team_id = ?"),
      members: await q("SELECT COUNT(*) n FROM members WHERE team_id = ?"),
    };
  };
  const before = await count("org_beta");
  check("setup: Beta has data of every kind", Object.values(before).every((n) => n > 0), before);

  // 1. Forget a member who leaves teams that carry on.
  await db.forgetMember("user_jo");
  const eds = (await raw.execute("SELECT team_id, editor_email FROM schedules ORDER BY team_id")).rows.map((r) => `${r.team_id}:${r.editor_email}`);
  check("Jo's schedules pass to another member of each team", eds.join() === "org_acme:al@acme.com,org_beta:kim@beta.com", eds);
  check("Jo's memberships are gone", Number((await raw.execute("SELECT COUNT(*) n FROM members WHERE user_id = 'user_jo'")).rows[0].n) === 0);

  // 2. Delete Acme: everything of Acme's goes, Beta untouched.
  await db.deleteTeamData("org_acme");
  const acme = await count("org_acme");
  check("Acme: every table is empty for the team", Object.values(acme).every((n) => n === 0), acme);
  check("Beta is untouched", JSON.stringify((({ members, ...r }) => r)(await count("org_beta"))) === JSON.stringify((({ members, ...r }) => r)(before)), await count("org_beta"));
  check("no orphaned schedule recipients", Number((await raw.execute("SELECT COUNT(*) n FROM schedule_recipients WHERE schedule_id NOT IN (SELECT id FROM schedules)")).rows[0].n) === 0);

  // 3. The house team is protected.
  let refused = false;
  try {
    await db.deleteTeamData("org_house");
  } catch {
    refused = true;
  }
  check("HANA's own team can't be deleted", refused && (await db.getTeamRow("org_house")) != null);

  console.log(failures ? `\n${failures} FAILED` : "\nall passed");
  process.exit(failures ? 1 : 0);
})();
