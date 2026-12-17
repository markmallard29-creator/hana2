import "server-only";
import type { Client } from "@libsql/client";
import { createClient as createRemoteClient } from "@libsql/client/web";
import { randomBytes, randomUUID } from "node:crypto";
import type { Draft } from "./types";
import { currentTeam } from "./context";

/** The signed-in team's id. Throws when nobody is signed in, so no query runs unscoped. */
async function tid() {
  return (await currentTeam()).id;
}

/**
 * Storage is plain SQLite via libsql: a local file in dev, Turso in production.
 * Tables are created on first use, so there is no migration step to run.
 *
 * Remote databases use the pure-fetch client (@libsql/client/web), so production
 * never needs libsql's native binary, which serverless bundlers often drop.
 */

export class SetupError extends Error {
  readonly setup = true;
}

/** Serverless hosts (Netlify/Vercel/Lambda): the disk is read-only, so a hosted database is required. */
export const onServerless = !!(process.env.NETLIFY || process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
/** Railway: a normal server, but its disk is wiped on every deploy unless a volume is attached. */
export const onRailway = !!(process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);
const railwayVolume = (process.env.RAILWAY_VOLUME_MOUNT_PATH || "").trim();
/** Render: also a normal server; data must live on a persistent disk (we expect it at /var/data). */
export const onRender = process.env.RENDER === "true";
export const RENDER_DISK = (process.env.DATA_DIR || "/var/data").trim();
async function renderDiskReady() {
  const { existsSync } = await import("node:fs");
  return existsSync(RENDER_DISK);
}

/** Which storage the app will use, for the setup page. */
export function storageKind() {
  const url = (process.env.DATABASE_URL || "").trim();
  if (url && !url.startsWith("file:")) return "Hosted database (Turso)";
  if (onRailway) return railwayVolume ? `Railway volume (${railwayVolume}/hana.db)` : "None: attach a Railway volume";
  if (onRender) return `Render disk (${RENDER_DISK}/hana.db)`;
  if (onServerless) return "None: set DATABASE_URL";
  return `Local file (${url || "file:./data/hana.db"})`;
}

let client: Client | null = null;
let ready: Promise<void> | null = null;

async function getClient(): Promise<Client> {
  if (client) return client;
  const url = (process.env.DATABASE_URL || "").trim();
  const authToken = (process.env.DATABASE_AUTH_TOKEN || "").trim() || undefined;

  if (!url || url.startsWith("file:")) {
    if (onServerless) {
      throw new SetupError(
        "DATABASE_URL isn't set to a hosted database. On Netlify/Vercel the disk is read-only, so set DATABASE_URL (libsql://…) and DATABASE_AUTH_TOKEN from Turso, then redeploy.",
      );
    }
    let fileUrl = url || "file:./data/hana.db";
    if (onRailway && !url) {
      if (!railwayVolume) {
        throw new SetupError(
          "No Railway volume is attached, so your lists and newsletters would be wiped on every deploy. In Railway, right-click the project canvas → Volume → attach it to this service with mount path /app/data, then redeploy.",
        );
      }
      fileUrl = `file:${railwayVolume.replace(/\/$/, "")}/hana.db`;
    }
    if (onRender && !url) {
      if (!(await renderDiskReady())) {
        throw new SetupError(
          `No persistent disk found at ${RENDER_DISK}, so your lists and newsletters would be wiped on every deploy. In Render, open this service → Disks → Add disk with mount path ${RENDER_DISK} (1 GB is plenty).`,
        );
      }
      fileUrl = `file:${RENDER_DISK.replace(/\/$/, "")}/hana.db`;
    }
    const { mkdirSync } = await import("node:fs");
    const { dirname } = await import("node:path");
    mkdirSync(dirname(fileUrl.slice("file:".length)), { recursive: true });
    const { createClient } = await import("@libsql/client");
    client = createClient({ url: fileUrl });
    return client;
  }
  if (!/^(libsql|https|wss?):\/\//.test(url)) {
    throw new SetupError(`DATABASE_URL should start with libsql:// (got "${url.slice(0, 12)}…").`);
  }
  if (!authToken && /turso\.io/.test(url)) {
    throw new SetupError("DATABASE_AUTH_TOKEN is missing. Create one with: turso db tokens create <db-name>");
  }
  client = createRemoteClient({ url, authToken });
  return client;
}

async function db() {
  const c = await getClient();
  if (!ready) {
    ready = c
      .batch(
        [
          `CREATE TABLE IF NOT EXISTS lists (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`,
          `CREATE TABLE IF NOT EXISTS subscribers (
            id TEXT PRIMARY KEY,
            list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
            email TEXT NOT NULL COLLATE NOCASE,
            name TEXT,
            token TEXT NOT NULL UNIQUE,
            unsubscribed_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE (list_id, email)
          )`,
          `CREATE TABLE IF NOT EXISTS newsletters (
            id TEXT PRIMARY KEY,
            status TEXT NOT NULL DEFAULT 'draft',
            topic TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL DEFAULT '',
            subject TEXT NOT NULL DEFAULT '',
            data TEXT NOT NULL,
            html TEXT,
            list_id TEXT,
            recipients INTEGER,
            sent_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`,
          `CREATE TABLE IF NOT EXISTS usage_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            edition_id TEXT,
            provider TEXT NOT NULL,
            kind TEXT NOT NULL,
            model TEXT,
            units REAL NOT NULL DEFAULT 0,
            unit_label TEXT NOT NULL,
            cost_usd REAL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`,
          `CREATE TABLE IF NOT EXISTS schedules (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            recipe TEXT NOT NULL,
            cadence TEXT NOT NULL,
            recipient TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            next_run_at TEXT,
            last_run_at TEXT,
            last_status TEXT,
            last_message TEXT,
            last_newsletter_id TEXT,
            running_since TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`,
          `CREATE TABLE IF NOT EXISTS schedule_recipients (
            schedule_id TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE,
            token TEXT NOT NULL UNIQUE,
            unsubscribed_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (schedule_id, email)
          )`,
          `CREATE TABLE IF NOT EXISTS teams (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            approved INTEGER NOT NULL DEFAULT 0,
            house INTEGER NOT NULL DEFAULT 0,
            edition_limit INTEGER,
            sender_name TEXT,
            reply_to TEXT,
            postal_address TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`,
          `CREATE TABLE IF NOT EXISTS members (
            team_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE,
            verified INTEGER NOT NULL DEFAULT 0,
            last_seen TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (team_id, user_id)
          )`,
          `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`,
          // Opt-outs that outlive the list or schedule they came from (see suppressOptOuts).
          `CREATE TABLE IF NOT EXISTS suppressions (
            team_id TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE,
            source TEXT,
            unsubscribed_at TEXT NOT NULL,
            PRIMARY KEY (team_id, email)
          )`,
          `CREATE INDEX IF NOT EXISTS usage_by_edition ON usage_events (edition_id)`,
          `CREATE INDEX IF NOT EXISTS usage_by_time ON usage_events (created_at)`,
        ],
        "write",
      )
      .then(() => migrate(c))
      .then(() => pinScheduleEngines(c))
      .catch((e: Error) => {
        ready = null; // don't cache a failure; retry on the next request
        client = null;
        throw new SetupError(`Couldn't connect to the database: ${e.message}`);
      });
  }
  await ready;
  return c;
}

/**
 * Schema 2 (accounts): every newsletter, list, schedule and usage row belongs to a team.
 * Rows from before accounts go to the built-in "solo" team, which the owner's team claims
 * on their first sign-in (claimSoloData). Lists are rebuilt so names are unique per team
 * rather than across the whole database, following SQLite's documented table-rebuild
 * steps with foreign keys off, so subscribers aren't touched.
 */
async function migrate(c: Client) {
  const v = Number((await c.execute("SELECT value FROM meta WHERE key = 'schema'")).rows[0]?.value ?? 1);
  if (v >= 2) return;
  const cols = async (t: string) => (await c.execute(`PRAGMA table_info(${t})`)).rows.map((r) => String(r.name));
  const stmts: string[] = [];
  for (const t of ["newsletters", "schedules", "usage_events"]) {
    if (!(await cols(t)).includes("team_id")) stmts.push(`ALTER TABLE ${t} ADD COLUMN team_id TEXT`);
    stmts.push(`UPDATE ${t} SET team_id = 'solo' WHERE team_id IS NULL`);
  }
  if (!(await cols("schedules")).includes("editor_email")) stmts.push("ALTER TABLE schedules ADD COLUMN editor_email TEXT");
  const rebuildLists = !(await cols("lists")).includes("team_id");
  if (rebuildLists) {
    stmts.push(
      `CREATE TABLE lists_v2 (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        name TEXT NOT NULL COLLATE NOCASE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (team_id, name)
      )`,
      "INSERT INTO lists_v2 (id, team_id, name, created_at) SELECT id, 'solo', name, created_at FROM lists",
      "DROP TABLE lists",
      "ALTER TABLE lists_v2 RENAME TO lists",
    );
  }
  stmts.push(
    "CREATE INDEX IF NOT EXISTS newsletters_by_team ON newsletters (team_id)",
    "CREATE INDEX IF NOT EXISTS schedules_by_team ON schedules (team_id)",
    "CREATE INDEX IF NOT EXISTS usage_by_team ON usage_events (team_id, created_at)",
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('schema', '2')",
  );
  // Foreign keys must be off while the lists table is swapped (a PRAGMA can't change inside a transaction).
  const fk = Number((await c.execute("PRAGMA foreign_keys")).rows[0]?.foreign_keys ?? 0) === 1;
  if (fk && rebuildLists) await c.execute("PRAGMA foreign_keys = OFF");
  try {
    const before = Number((await c.execute("SELECT COUNT(*) AS n FROM subscribers")).rows[0].n);
    await c.batch(stmts, "write");
    const after = Number((await c.execute("SELECT COUNT(*) AS n FROM subscribers")).rows[0].n);
    if (after !== before) console.error(`[db] subscriber count changed during migration: ${before} -> ${after}`);
  } finally {
    if (fk && rebuildLists) await c.execute("PRAGMA foreign_keys = ON");
  }
}

/**
 * Exa became the default engine on 8 Dec 2026 (it was Tavily). Schedules that existed then
 * and never chose an engine keep Tavily, so a running schedule (and its Exa top-ups) doesn't
 * change under its readers. Runs once; schedules made later follow the new default.
 */
async function pinScheduleEngines(c: Client) {
  const done = (await c.execute("SELECT value FROM meta WHERE key = 'schedule_engines_pinned'")).rows[0];
  if (done) return;
  await c.batch(
    [
      `UPDATE schedules SET recipe = json_set(recipe, '$.settings.search', 'tavily')
         WHERE json_valid(recipe) AND json_type(recipe, '$.settings') = 'object'
           AND json_extract(recipe, '$.settings.search') IS NULL`,
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('schedule_engines_pinned', datetime('now'))",
    ],
    "write",
  );
}

// ---------- Teams ----------

export interface TeamRow {
  id: string;
  name: string;
  approved: boolean;
  /** The owner's own team: sends as EMAIL_FROM with SENDER_ADDRESS unless its settings say otherwise. */
  house: boolean;
  /** Editions a month; null = the default (free allowance until approved, unlimited after). */
  edition_limit: number | null;
  sender_name: string | null;
  reply_to: string | null;
  postal_address: string | null;
  created_at: string;
}

function toTeam(x: Record<string, unknown>): TeamRow {
  const str = (k: string) => (x[k] == null || x[k] === "" ? null : String(x[k]));
  return {
    id: String(x.id),
    name: String(x.name),
    approved: Number(x.approved) === 1,
    house: Number(x.house) === 1,
    edition_limit: x.edition_limit == null ? null : Number(x.edition_limit),
    sender_name: str("sender_name"),
    reply_to: str("reply_to"),
    postal_address: str("postal_address"),
    created_at: String(x.created_at),
  };
}

export async function getTeamRow(id: string): Promise<TeamRow | null> {
  const c = await db();
  const r = await c.execute({ sql: "SELECT * FROM teams WHERE id = ?", args: [id] });
  return r.rows[0] ? toTeam(r.rows[0] as unknown as Record<string, unknown>) : null;
}

export async function upsertTeam(t: { id: string; name: string; approved: boolean; house: boolean }): Promise<TeamRow> {
  const c = await db();
  await c.execute({
    sql: `INSERT INTO teams (id, name, approved, house) VALUES (?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
    args: [t.id, t.name, t.approved ? 1 : 0, t.house ? 1 : 0],
  });
  return (await getTeamRow(t.id))!;
}

export async function updateTeamSettings(id: string, s: { sender_name: string | null; reply_to: string | null; postal_address: string | null }) {
  const c = await db();
  await c.execute({
    sql: "UPDATE teams SET sender_name = ?, reply_to = ?, postal_address = ? WHERE id = ?",
    args: [s.sender_name, s.reply_to, s.postal_address, id],
  });
}

export async function renameTeam(id: string, name: string) {
  const c = await db();
  await c.execute({ sql: "UPDATE teams SET name = ? WHERE id = ?", args: [name, id] });
}

/** Admin: approve a team (lifts the members-only rule) and set its monthly editions (null = default). */
export async function setTeamAccess(id: string, approved: boolean, editionLimit: number | null) {
  const c = await db();
  await c.execute({ sql: "UPDATE teams SET approved = ?, edition_limit = ? WHERE id = ?", args: [approved ? 1 : 0, editionLimit, id] });
}

/** A member's address, and whether Clerk had verified it (only verified addresses can be admins). */
export async function getMember(teamId: string, userId: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT email, verified, last_seen FROM members WHERE team_id = ? AND user_id = ?", args: [teamId, userId] });
  const x = r.rows[0];
  if (!x) return null;
  // Note activity at most hourly, so ordinary requests don't write.
  if (Date.now() - new Date(`${String(x.last_seen).replace(" ", "T")}Z`).getTime() > 3600_000) {
    await c.execute({ sql: "UPDATE members SET last_seen = datetime('now') WHERE team_id = ? AND user_id = ?", args: [teamId, userId] });
  }
  return { email: String(x.email), verified: Number(x.verified) === 1 };
}

export async function upsertMember(teamId: string, userId: string, email: string, verified = true) {
  const c = await db();
  await c.execute({
    sql: `INSERT INTO members (team_id, user_id, email, verified) VALUES (?, ?, ?, ?)
          ON CONFLICT (team_id, user_id) DO UPDATE SET email = excluded.email, verified = excluded.verified, last_seen = datetime('now')`,
    args: [teamId, userId, email.toLowerCase(), verified ? 1 : 0],
  });
}

/** Verified addresses of a team's members who have signed in at least once. */
export async function teamMemberEmails(teamId: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT email FROM members WHERE team_id = ? AND verified = 1", args: [teamId] });
  return r.rows.map((x) => String(x.email).toLowerCase());
}

/**
 * Erases everything a team holds in HANA: email lists and their readers, opt-out records,
 * newsletters, schedules and their recipients, members and the team's settings. Cost rows
 * in usage_events stay (they hold no personal data). HANA's own team can't be deleted.
 */
export async function deleteTeamData(teamId: string) {
  const c = await db();
  const t = await getTeamRow(teamId);
  if (t?.house || teamId === "solo") throw new Error("HANA's own team can't be deleted.");
  await c.batch(
    [
      "DELETE FROM subscribers WHERE list_id IN (SELECT id FROM lists WHERE team_id = ?)",
      "DELETE FROM lists WHERE team_id = ?",
      "DELETE FROM schedule_recipients WHERE schedule_id IN (SELECT id FROM schedules WHERE team_id = ?)",
      "DELETE FROM schedules WHERE team_id = ?",
      "DELETE FROM newsletters WHERE team_id = ?",
      "DELETE FROM suppressions WHERE team_id = ?",
      "DELETE FROM members WHERE team_id = ?",
      "DELETE FROM teams WHERE id = ?",
    ].map((sql) => ({ sql, args: [teamId] })),
    "write",
  );
}

/**
 * A person deleting their account: removes their membership records. Schedules they edited
 * in teams that carry on are handed to another member who has signed in (most recently active
 * first), so the editor's copy and failure notes don't go to a reader instead.
 */
export async function forgetMember(userId: string) {
  const c = await db();
  const mine = await c.execute({ sql: "SELECT team_id, email FROM members WHERE user_id = ?", args: [userId] });
  const stmts: { sql: string; args: (string | null)[] }[] = [];
  for (const m of mine.rows) {
    const team = String(m.team_id);
    const other = await c.execute({
      sql: `SELECT email FROM members WHERE team_id = ? AND user_id != ?
            ORDER BY verified DESC, last_seen DESC LIMIT 1`,
      args: [team, userId],
    });
    stmts.push({
      sql: "UPDATE schedules SET editor_email = ? WHERE team_id = ? AND lower(editor_email) = lower(?)",
      args: [other.rows[0] ? String(other.rows[0].email) : null, team, String(m.email)],
    });
  }
  stmts.push({ sql: "DELETE FROM members WHERE user_id = ?", args: [userId] });
  await c.batch(stmts, "write");
}

/**
 * Moves everything from before accounts ("solo") into the owner's team, once. The team
 * becomes the house team and is approved. Returns true if it claimed anything.
 */
export async function claimSoloData(teamId: string) {
  const c = await db();
  const done = (await c.execute("SELECT value FROM meta WHERE key = 'solo_claimed_by'")).rows[0];
  if (done) return false;
  const solo = await getTeamRow("solo");
  await c.batch(
    [
      { sql: "UPDATE newsletters SET team_id = ? WHERE team_id = 'solo'", args: [teamId] },
      { sql: "UPDATE lists SET team_id = ? WHERE team_id = 'solo'", args: [teamId] },
      { sql: "UPDATE schedules SET team_id = ? WHERE team_id = 'solo'", args: [teamId] },
      { sql: "UPDATE usage_events SET team_id = ? WHERE team_id = 'solo'", args: [teamId] },
      {
        sql: `UPDATE teams SET approved = 1, house = 1,
                sender_name = COALESCE(sender_name, ?), reply_to = COALESCE(reply_to, ?), postal_address = COALESCE(postal_address, ?)
              WHERE id = ?`,
        args: [solo?.sender_name ?? null, solo?.reply_to ?? null, solo?.postal_address ?? null, teamId],
      },
      { sql: "INSERT INTO meta (key, value) VALUES ('solo_claimed_by', ?)", args: [teamId] },
    ],
    "write",
  );
  return true;
}

const SEARCH_PROVIDERS = "('tavily', 'exa', 'firecrawl')";
const MONTH_START = "strftime('%Y-%m-01 00:00:00', 'now')";

/**
 * Editions researched this month: distinct newsletters with a search. Searches with no
 * newsletter id (rare) count once per minute.
 */
export async function editionsThisMonth(teamId: string) {
  const c = await db();
  const r = await c.execute({
    sql: `SELECT COUNT(DISTINCT COALESCE(edition_id, 'none:' || substr(created_at, 1, 16))) AS n FROM usage_events
          WHERE team_id = ? AND provider IN ${SEARCH_PROVIDERS} AND created_at >= ${MONTH_START}`,
    args: [teamId],
  });
  return Number(r.rows[0]?.n ?? 0);
}

/** Has this newsletter already been researched this month (so more searches don't count again)? */
export async function editionCounted(teamId: string, editionId: string) {
  const c = await db();
  const r = await c.execute({
    sql: `SELECT 1 FROM usage_events WHERE team_id = ? AND edition_id = ? AND provider IN ${SEARCH_PROVIDERS}
          AND created_at >= ${MONTH_START} LIMIT 1`,
    args: [teamId, editionId],
  });
  return r.rows.length > 0;
}

/** What a team's searches, AI calls and emails have cost since the 1st. */
export async function teamSpendThisMonth(teamId: string) {
  const c = await db();
  const r = await c.execute({
    sql: `SELECT SUM(COALESCE(cost_usd, 0)) AS usd FROM usage_events WHERE team_id = ? AND created_at >= ${MONTH_START}`,
    args: [teamId],
  });
  return Number(r.rows[0]?.usd ?? 0);
}

export interface TeamStats extends TeamRow {
  members: string[];
  editions: number;
  spendUsd: number;
  newsletters: number;
  schedules: number;
}

/** Admin page: every team with this month's editions and spend. */
export async function listTeamsWithStats(): Promise<TeamStats[]> {
  const c = await db();
  const r = await c.execute(`
    SELECT t.*,
      (SELECT COUNT(DISTINCT COALESCE(edition_id, 'none:' || substr(created_at, 1, 16))) FROM usage_events u
        WHERE u.team_id = t.id AND u.provider IN ${SEARCH_PROVIDERS} AND u.created_at >= ${MONTH_START}) AS editions,
      (SELECT SUM(COALESCE(cost_usd, 0)) FROM usage_events u WHERE u.team_id = t.id AND u.created_at >= ${MONTH_START}) AS spend,
      (SELECT COUNT(*) FROM newsletters n WHERE n.team_id = t.id) AS newsletters,
      (SELECT COUNT(*) FROM schedules s WHERE s.team_id = t.id) AS schedules,
      (SELECT group_concat(email, ', ') FROM members m WHERE m.team_id = t.id) AS member_emails
    FROM teams t ORDER BY t.created_at DESC`);
  return r.rows.map((x) => ({
    ...toTeam(x as unknown as Record<string, unknown>),
    members: x.member_emails ? String(x.member_emails).split(", ") : [],
    editions: Number(x.editions ?? 0),
    spendUsd: Number(x.spend ?? 0),
    newsletters: Number(x.newsletters ?? 0),
    schedules: Number(x.schedules ?? 0),
  }));
}

// ---------- Lists ----------

export interface ListRow {
  id: string;
  name: string;
  active: number;
  total: number;
}

export async function getLists(): Promise<ListRow[]> {
  const c = await db();
  const r = await c.execute(`
    SELECT l.id, l.name,
      COUNT(s.id) AS total,
      SUM(CASE WHEN s.id IS NOT NULL AND s.unsubscribed_at IS NULL THEN 1 ELSE 0 END) AS active
    FROM lists l LEFT JOIN subscribers s ON s.list_id = l.id
    WHERE l.team_id = ?
    GROUP BY l.id ORDER BY l.name COLLATE NOCASE`, [await tid()]);
  return r.rows.map((x) => ({
    id: String(x.id),
    name: String(x.name),
    total: Number(x.total ?? 0),
    active: Number(x.active ?? 0),
  }));
}

export async function createList(name: string) {
  const c = await db();
  const id = randomUUID();
  await c.execute({ sql: "INSERT INTO lists (id, team_id, name) VALUES (?, ?, ?)", args: [id, await tid(), name.trim()] });
  return id;
}

export async function renameList(id: string, name: string) {
  const c = await db();
  await c.execute({ sql: "UPDATE lists SET name = ? WHERE id = ? AND team_id = ?", args: [name.trim(), id, await tid()] });
}

/** Does this list belong to the signed-in team? */
async function ownsList(listId: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT 1 FROM lists WHERE id = ? AND team_id = ?", args: [listId, await tid()] });
  return r.rows.length > 0;
}

/**
 * Opt-outs must survive deleting the list or schedule they were made on, or removing the
 * reader from it: otherwise typing the address in again would start emailing someone who
 * unsubscribed. Before such a delete, each opted-out address is copied into the team's
 * suppressions, and any list or schedule of that team it is added to later starts out
 * unsubscribed. Only the address, where it came from and when are kept.
 */
const SUPPRESS_LIST_SQL = `INSERT INTO suppressions (team_id, email, source, unsubscribed_at)
  SELECT l.team_id, s.email, l.name, s.unsubscribed_at FROM subscribers s JOIN lists l ON l.id = s.list_id
  WHERE s.unsubscribed_at IS NOT NULL AND %WHERE%
  ON CONFLICT (team_id, email) DO NOTHING`;

/** When this team's reader opted out of a list or schedule that has since been deleted, else null. */
const SUPPRESSED_AT = (teamSql: string) =>
  `(SELECT unsubscribed_at FROM suppressions WHERE team_id = ${teamSql} AND email = ?)`;

export async function deleteList(id: string) {
  const c = await db();
  if (!(await ownsList(id))) return;
  await c.batch(
    [
      { sql: SUPPRESS_LIST_SQL.replace("%WHERE%", "s.list_id = ?"), args: [id] },
      { sql: "DELETE FROM subscribers WHERE list_id = ?", args: [id] },
      { sql: "DELETE FROM lists WHERE id = ?", args: [id] },
    ],
    "write",
  );
}

export interface SubscriberRow {
  id: string;
  email: string;
  name: string | null;
  token: string;
  unsubscribed_at: string | null;
}

export async function getSubscribers(listId: string, activeOnly = false): Promise<SubscriberRow[]> {
  const c = await db();
  if (!(await ownsList(listId))) return [];
  const r = await c.execute({
    sql: `SELECT id, email, name, token, unsubscribed_at FROM subscribers
          WHERE list_id = ? ${activeOnly ? "AND unsubscribed_at IS NULL" : ""}
          ORDER BY email`,
    args: [listId],
  });
  return r.rows.map((x) => ({
    id: String(x.id),
    email: String(x.email),
    name: x.name == null ? null : String(x.name),
    token: String(x.token),
    unsubscribed_at: x.unsubscribed_at == null ? null : String(x.unsubscribed_at),
  }));
}

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;

/** Accepts "a@b.com", "Name <a@b.com>", or CSV lines "email,name". */
export function parseRecipients(raw: string) {
  const out: { email: string; name: string | null }[] = [];
  const invalid: string[] = [];
  for (const line of raw.split(/[\n;]+/)) {
    const t = line.trim();
    if (!t) continue;
    let email = "";
    let name: string | null = null;
    const angle = t.match(/^(.*)<([^>]+)>\s*$/);
    if (angle) {
      email = angle[2].trim();
      name = angle[1].replace(/["',]/g, "").trim() || null;
    } else {
      const parts = t.split(/[,\t]/).map((p) => p.trim().replace(/^"|"$/g, ""));
      const e = parts.find((p) => EMAIL_RE.test(p));
      if (e) {
        email = e;
        name = parts.filter((p) => p && p !== e).join(" ") || null;
      } else email = t;
    }
    if (EMAIL_RE.test(email)) out.push({ email: email.toLowerCase(), name });
    else if (!/^email\b/i.test(t)) invalid.push(t); // ignore a CSV header row
  }
  return { valid: out, invalid };
}

export async function addSubscribers(listId: string, raw: string) {
  const c = await db();
  if (!(await ownsList(listId))) throw new Error("That email list no longer exists.");
  const { valid, invalid } = parseRecipients(raw);
  let added = 0;
  let existing = 0;
  const optedOut: string[] = [];
  for (const s of valid) {
    const prev = await c.execute({
      sql: "SELECT unsubscribed_at FROM subscribers WHERE list_id = ? AND email = ?",
      args: [listId, s.email],
    });
    if (prev.rows[0]) {
      // Never silently re-subscribe someone who opted out.
      if (prev.rows[0].unsubscribed_at != null) optedOut.push(s.email);
      else existing++;
      continue;
    }
    const ins = await c.execute({
      sql: `INSERT INTO subscribers (id, list_id, email, name, token, unsubscribed_at)
            VALUES (?, ?, ?, ?, ?, ${SUPPRESSED_AT("(SELECT team_id FROM lists WHERE id = ?)")})
            RETURNING unsubscribed_at`,
      args: [randomUUID(), listId, s.email, s.name, randomBytes(18).toString("base64url"), listId, s.email],
    });
    // Opted out of a list or schedule this team has since deleted: kept, but never emailed.
    if (ins.rows[0]?.unsubscribed_at != null) optedOut.push(s.email);
    else added++;
  }
  return { added, existing, optedOut, invalid };
}

export async function removeSubscriber(id: string) {
  const c = await db();
  const team = await tid();
  await c.batch(
    [
      { sql: SUPPRESS_LIST_SQL.replace("%WHERE%", "s.id = ? AND l.team_id = ?"), args: [id, team] },
      {
        sql: "DELETE FROM subscribers WHERE id = ? AND list_id IN (SELECT id FROM lists WHERE team_id = ?)",
        args: [id, team],
      },
    ],
    "write",
  );
}

/** Looks up a list subscriber's token, or else a scheduled-edition recipient's. */
export async function subscriberByToken(token: string) {
  const c = await db();
  let r = await c.execute({
    sql: `SELECT s.email, s.unsubscribed_at, l.name AS list_name FROM subscribers s
          JOIN lists l ON l.id = s.list_id WHERE s.token = ?`,
    args: [token],
  });
  if (!r.rows[0]) {
    r = await c.execute({
      sql: `SELECT r.email, r.unsubscribed_at, COALESCE(sc.name, 'this newsletter') AS list_name
            FROM schedule_recipients r LEFT JOIN schedules sc ON sc.id = r.schedule_id WHERE r.token = ?`,
      args: [token],
    });
  }
  const x = r.rows[0];
  return x
    ? { email: String(x.email), listName: String(x.list_name), unsubscribed: x.unsubscribed_at != null }
    : null;
}

export async function unsubscribeByToken(token: string) {
  const c = await db();
  for (const table of ["subscribers", "schedule_recipients"]) {
    const r = await c.execute({
      sql: `UPDATE ${table} SET unsubscribed_at = COALESCE(unsubscribed_at, datetime('now'))
            WHERE token = ? RETURNING email`,
      args: [token],
    });
    if (r.rows[0]) return String(r.rows[0].email);
  }
  return null;
}

// ---------- Newsletters ----------

export interface NewsletterRow {
  id: string;
  status: "draft" | "sent";
  topic: string;
  title: string;
  subject: string;
  recipients: number | null;
  sent_at: string | null;
  updated_at: string;
  list_name: string | null;
  cost_usd: number | null;
  step: number | null;
  article_count: number;
  schedule_name: string | null;
}

export async function listNewsletters(): Promise<NewsletterRow[]> {
  const c = await db();
  const r = await c.execute(`
    SELECT n.id, n.status, n.topic, n.title, n.subject, n.recipients, n.sent_at, n.updated_at, l.name AS list_name,
      (SELECT SUM(cost_usd) FROM usage_events u WHERE u.edition_id = n.id) AS cost_usd,
      json_extract(n.data, '$.step') AS step,
      json_array_length(n.data, '$.articles') AS article_count,
      json_extract(n.data, '$.scheduleName') AS schedule_name
    FROM newsletters n LEFT JOIN lists l ON l.id = n.list_id
    WHERE n.team_id = ?
    ORDER BY COALESCE(n.sent_at, n.updated_at) DESC LIMIT 200`, [await tid()]);
  return r.rows.map((x) => ({
    id: String(x.id),
    status: String(x.status) as "draft" | "sent",
    topic: String(x.topic),
    title: String(x.title),
    subject: String(x.subject),
    recipients: x.recipients == null ? null : Number(x.recipients),
    sent_at: x.sent_at == null ? null : String(x.sent_at),
    updated_at: String(x.updated_at),
    list_name: x.list_name == null ? null : String(x.list_name),
    cost_usd: x.cost_usd == null ? null : Number(x.cost_usd),
    step: x.step == null ? null : Number(x.step),
    article_count: Number(x.article_count ?? 0),
    schedule_name: x.schedule_name == null ? null : String(x.schedule_name),
  }));
}

/**
 * Full article text is only needed until an article is summarised, so it's dropped
 * from ready articles but kept for the rest, letting a reopened draft carry on summarising.
 */
function slim(d: Draft): Draft {
  return { ...d, articles: d.articles.map(({ content, ...a }) => (a.status === "ready" ? a : { ...a, content })) };
}

export async function saveDraft(d: Draft): Promise<string> {
  const c = await db();
  const id = d.id || randomUUID();
  const data = JSON.stringify({ ...slim(d), id });
  await c.execute({
    sql: `INSERT INTO newsletters (id, team_id, topic, title, subject, data, list_id)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET topic = excluded.topic, title = excluded.title,
            subject = excluded.subject, data = excluded.data, list_id = excluded.list_id,
            updated_at = datetime('now')
          WHERE newsletters.status = 'draft' AND newsletters.team_id = excluded.team_id`,
    args: [id, await tid(), d.settings.topic, d.title, d.subject, data, d.listId],
  });
  return id;
}

/** Public "view in browser" page: a sent newsletter's HTML, whichever team it belongs to. */
export async function sentNewsletterHtml(id: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT html FROM newsletters WHERE id = ? AND status = 'sent' AND html IS NOT NULL", args: [id] });
  return r.rows[0] ? String(r.rows[0].html) : null;
}

export async function getNewsletter(id: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT * FROM newsletters WHERE id = ? AND team_id = ?", args: [id, await tid()] });
  const x = r.rows[0];
  if (!x) return null;
  return {
    id: String(x.id),
    status: String(x.status) as "draft" | "sent",
    draft: JSON.parse(String(x.data)) as Draft,
    html: x.html == null ? null : String(x.html),
    sent_at: x.sent_at == null ? null : String(x.sent_at),
  };
}

/** Atomically move a draft to 'sending' so a double-click can't send twice. */
export async function claimForSending(id: string) {
  const c = await db();
  const r = await c.execute({
    sql: "UPDATE newsletters SET status = 'sending' WHERE id = ? AND status = 'draft' AND team_id = ?",
    args: [id, await tid()],
  });
  return r.rowsAffected === 1;
}

export async function releaseClaim(id: string) {
  const c = await db();
  await c.execute({ sql: "UPDATE newsletters SET status = 'draft' WHERE id = ? AND status = 'sending' AND team_id = ?", args: [id, await tid()] });
}

export async function markSent(id: string, html: string, listId: string, recipients: number) {
  const c = await db();
  await c.execute({
    sql: `UPDATE newsletters SET status = 'sent', html = ?, list_id = ?, recipients = ?,
            sent_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND team_id = ?`,
    args: [html, listId, recipients, id, await tid()],
  });
}

export async function deleteNewsletter(id: string) {
  const c = await db();
  await c.execute({ sql: "DELETE FROM newsletters WHERE id = ? AND team_id = ?", args: [id, await tid()] });
}

export async function duplicateNewsletter(id: string) {
  const n = await getNewsletter(id);
  if (!n) return null;
  // Keep the recipe (settings, theme, list), not last edition's content.
  const d = n.draft;
  return saveDraft({
    settings: d.settings,
    themeId: d.themeId,
    editionLabel: bumpEdition(d.editionLabel),
    listId: d.listId,
    articles: [],
    title: "",
    intro: "",
    execSummary: [],
    subject: "",
  });
}

/** "Edition 57" -> "Edition 58". Anything without a trailing number is kept as is. */
export function bumpEdition(label: string) {
  return (label || "").replace(/(\d+)(\D*)$/, (_, n, tail) => `${Number(n) + 1}${tail}`);
}

/** Used by /setup to check the connection. */
export async function checkDb(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await db();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ---------- Cost meter ----------

export async function insertUsage(e: {
  editionId: string | null;
  teamId: string | null;
  provider: string;
  kind: string;
  model?: string;
  units: number;
  unitLabel: string;
  costUsd: number | null;
}) {
  const c = await db();
  await c.execute({
    sql: `INSERT INTO usage_events (edition_id, team_id, provider, kind, model, units, unit_label, cost_usd)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [e.editionId, e.teamId, e.provider, e.kind, e.model ?? null, e.units, e.unitLabel, e.costUsd],
  });
}

export interface UsageLine {
  provider: string;
  kind: string;
  model: string | null;
  calls: number;
  units: number;
  unitLabel: string;
  costUsd: number;
  unpriced: number; // calls whose price we don't know
}

export interface UsageReport {
  totalUsd: number;
  calls: number;
  unpriced: number;
  lines: UsageLine[];
}

function toReport(rows: Record<string, unknown>[]): UsageReport {
  const lines = rows.map((x) => ({
    provider: String(x.provider),
    kind: String(x.kind),
    model: x.model == null ? null : String(x.model),
    calls: Number(x.calls),
    units: Number(x.units ?? 0),
    unitLabel: String(x.unit_label),
    costUsd: Number(x.cost ?? 0),
    unpriced: Number(x.unpriced ?? 0),
  }));
  return {
    totalUsd: lines.reduce((a, l) => a + l.costUsd, 0),
    calls: lines.reduce((a, l) => a + l.calls, 0),
    unpriced: lines.reduce((a, l) => a + l.unpriced, 0),
    lines,
  };
}

const GROUPED = `SELECT provider, kind, model, unit_label, COUNT(*) AS calls, SUM(units) AS units,
    SUM(COALESCE(cost_usd, 0)) AS cost, SUM(CASE WHEN cost_usd IS NULL THEN 1 ELSE 0 END) AS unpriced
  FROM usage_events`;

export async function usageForEdition(editionId: string): Promise<UsageReport> {
  const c = await db();
  const r = await c.execute({
    sql: `${GROUPED} WHERE edition_id = ? AND team_id = ? GROUP BY provider, kind, model, unit_label ORDER BY cost DESC`,
    args: [editionId, await tid()],
  });
  return toReport(r.rows as unknown as Record<string, unknown>[]);
}

/** Spend since the first of this month (UTC). */
export async function usageThisMonth(): Promise<UsageReport> {
  const c = await db();
  const r = await c.execute({
    sql: `${GROUPED} WHERE team_id = ? AND created_at >= ${MONTH_START} GROUP BY provider, kind, model, unit_label ORDER BY cost DESC`,
    args: [await tid()],
  });
  return toReport(r.rows as unknown as Record<string, unknown>[]);
}

// ---------- Schedules ----------
// Times are stored as ISO strings ("2026-11-23T07:00:00.000Z") so they compare correctly as text.

export interface Recipe {
  settings: Draft["settings"];
  themeId: string;
  editionLabel: string;
  /**
   * Send each edition to a beehiiv publication's subscribers at a set time (house team only).
   * The run itself happens at the schedule's time, which must be earlier.
   */
  beehiiv?: { publicationId: string; sendTime: string };
}

export interface ScheduleRow {
  id: string;
  name: string;
  recipe: Recipe;
  cadence: import("./cadence").Cadence;
  recipient: string;
  enabled: boolean;
  next_run_at: string | null;
  last_run_at: string | null;
  last_status: "sent" | "skipped" | "failed" | null;
  last_message: string | null;
  last_newsletter_id: string | null;
  running_since: string | null;
  team_id: string;
  /** Who set it up: gets the editor's copy and problem notes. */
  editor_email: string | null;
  /** Addresses on this schedule that used its unsubscribe link (filled by listSchedules). */
  optedOut?: string[];
}

function toSchedule(x: Record<string, unknown>): ScheduleRow {
  return {
    id: String(x.id),
    name: String(x.name),
    recipe: JSON.parse(String(x.recipe)),
    cadence: JSON.parse(String(x.cadence)),
    recipient: String(x.recipient),
    enabled: Number(x.enabled) === 1,
    next_run_at: x.next_run_at == null ? null : String(x.next_run_at),
    last_run_at: x.last_run_at == null ? null : String(x.last_run_at),
    last_status: x.last_status == null ? null : (String(x.last_status) as ScheduleRow["last_status"]),
    last_message: x.last_message == null ? null : String(x.last_message),
    last_newsletter_id: x.last_newsletter_id == null ? null : String(x.last_newsletter_id),
    running_since: x.running_since == null ? null : String(x.running_since),
    team_id: String(x.team_id ?? "solo"),
    editor_email: x.editor_email == null ? null : String(x.editor_email),
  };
}

export async function listSchedules(): Promise<ScheduleRow[]> {
  const c = await db();
  const team = await tid();
  const r = await c.execute({ sql: "SELECT * FROM schedules WHERE team_id = ? ORDER BY created_at", args: [team] });
  const out = await c.execute({
    sql: `SELECT schedule_id, email FROM schedule_recipients WHERE unsubscribed_at IS NOT NULL
          AND schedule_id IN (SELECT id FROM schedules WHERE team_id = ?)`,
    args: [team],
  });
  const suppressed = new Set(
    (await c.execute({ sql: "SELECT email FROM suppressions WHERE team_id = ?", args: [team] })).rows.map((o) =>
      String(o.email).toLowerCase(),
    ),
  );
  return r.rows.map((x) => {
    const row = toSchedule(x as unknown as Record<string, unknown>);
    const gone = new Set(out.rows.filter((o) => String(o.schedule_id) === row.id).map((o) => String(o.email)));
    for (const e of row.recipient.split(",").map((v) => v.trim().toLowerCase()).filter(Boolean)) {
      if (suppressed.has(e)) gone.add(e);
    }
    row.optedOut = [...gone];
    return row;
  });
}

/**
 * Unsubscribe tokens for a schedule's readers, created the first time each address is sent to.
 * An address that unsubscribed stays unsubscribed even if it's typed into the schedule again.
 */
export async function scheduleRecipientTokens(scheduleId: string, emails: string[]) {
  const c = await db();
  const out = new Map<string, { token: string; unsubscribed: boolean }>();
  for (const email of emails) {
    await c.execute({
      sql: `INSERT INTO schedule_recipients (schedule_id, email, token, unsubscribed_at)
            VALUES (?, ?, ?, ${SUPPRESSED_AT("(SELECT team_id FROM schedules WHERE id = ?)")})
            ON CONFLICT (schedule_id, email) DO NOTHING`,
      args: [scheduleId, email, randomBytes(18).toString("base64url"), scheduleId, email],
    });
    const r = await c.execute({
      sql: "SELECT token, unsubscribed_at FROM schedule_recipients WHERE schedule_id = ? AND email = ?",
      args: [scheduleId, email],
    });
    out.set(email, { token: String(r.rows[0].token), unsubscribed: r.rows[0].unsubscribed_at != null });
  }
  return out;
}

export async function scheduleOptOuts(scheduleId: string) {
  const c = await db();
  const r = await c.execute({
    sql: `SELECT email FROM schedule_recipients WHERE schedule_id = ? AND unsubscribed_at IS NOT NULL
          UNION SELECT email FROM suppressions WHERE team_id = (SELECT team_id FROM schedules WHERE id = ?)`,
    args: [scheduleId, scheduleId],
  });
  return r.rows.map((x) => String(x.email));
}

/** One of the signed-in team's schedules. */
export async function getSchedule(id: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT * FROM schedules WHERE id = ? AND team_id = ?", args: [id, await tid()] });
  return r.rows[0] ? toSchedule(r.rows[0] as unknown as Record<string, unknown>) : null;
}

/** For the scheduler only (it runs every team's schedules). */
export async function getScheduleForRun(id: string) {
  const c = await db();
  const r = await c.execute({ sql: "SELECT * FROM schedules WHERE id = ?", args: [id] });
  return r.rows[0] ? toSchedule(r.rows[0] as unknown as Record<string, unknown>) : null;
}

export async function saveSchedule(s: {
  id?: string;
  name: string;
  recipe: Recipe;
  cadence: import("./cadence").Cadence;
  recipient: string;
  enabled: boolean;
  next_run_at: string | null;
  editor_email?: string | null;
}) {
  const c = await db();
  const id = s.id || randomUUID();
  const r = await c.execute({
    sql: `INSERT INTO schedules (id, team_id, name, recipe, cadence, recipient, enabled, next_run_at, editor_email)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET name = excluded.name, recipe = excluded.recipe, cadence = excluded.cadence,
            recipient = excluded.recipient, enabled = excluded.enabled, next_run_at = excluded.next_run_at,
            editor_email = COALESCE(excluded.editor_email, schedules.editor_email), updated_at = datetime('now')
          WHERE schedules.team_id = excluded.team_id`,
    args: [id, await tid(), s.name, JSON.stringify(s.recipe), JSON.stringify(s.cadence), s.recipient, s.enabled ? 1 : 0, s.next_run_at, s.editor_email ?? null],
  });
  if (r.rowsAffected !== 1) throw new Error("That schedule no longer exists.");
  return id;
}

export async function deleteSchedule(id: string) {
  const c = await db();
  const team = await tid();
  const owned = await c.execute({ sql: "SELECT 1 FROM schedules WHERE id = ? AND team_id = ?", args: [id, team] });
  if (!owned.rows[0]) return;
  await c.batch(
    [
      {
        sql: `INSERT INTO suppressions (team_id, email, source, unsubscribed_at)
              SELECT sc.team_id, r.email, sc.name, r.unsubscribed_at
              FROM schedule_recipients r JOIN schedules sc ON sc.id = r.schedule_id
              WHERE r.schedule_id = ? AND r.unsubscribed_at IS NOT NULL
              ON CONFLICT (team_id, email) DO NOTHING`,
        args: [id],
      },
      { sql: "DELETE FROM schedule_recipients WHERE schedule_id = ?", args: [id] },
      { sql: "DELETE FROM schedules WHERE id = ? AND team_id = ?", args: [id, team] },
    ],
    "write",
  );
}

/** A run counts as stuck (and can be retried) after this long. */
const STALE_MS = 20 * 60_000;

/** Atomically mark a schedule as running. Returns false if it's already running. */
export async function claimSchedule(id: string, nowIso: string, dueOnly: boolean) {
  const c = await db();
  const stale = new Date(new Date(nowIso).getTime() - STALE_MS).toISOString();
  const r = await c.execute({
    sql: `UPDATE schedules SET running_since = ?
          WHERE id = ? AND (running_since IS NULL OR running_since < ?)
          ${dueOnly ? "AND enabled = 1 AND next_run_at IS NOT NULL AND next_run_at <= ?" : ""}`,
    args: dueOnly ? [nowIso, id, stale, nowIso] : [nowIso, id, stale],
  });
  return r.rowsAffected === 1;
}

export async function dueScheduleIds(nowIso: string) {
  const c = await db();
  const r = await c.execute({
    sql: "SELECT id FROM schedules WHERE enabled = 1 AND next_run_at IS NOT NULL AND next_run_at <= ? ORDER BY next_run_at",
    args: [nowIso],
  });
  return r.rows.map((x) => String(x.id));
}

export async function finishScheduleRun(
  id: string,
  r: { status: "sent" | "skipped" | "failed"; message: string; newsletterId: string | null; nextRunAt: string | null; ranAt: string },
) {
  const c = await db();
  await c.execute({
    sql: `UPDATE schedules SET running_since = NULL, last_run_at = ?, last_status = ?, last_message = ?,
            last_newsletter_id = COALESCE(?, last_newsletter_id), next_run_at = COALESCE(?, next_run_at)
          WHERE id = ?`,
    args: [r.ranAt, r.status, r.message, r.newsletterId, r.nextRunAt, id],
  });
}

/**
 * The latest edition a schedule made, whichever team it belongs to. Only for public pages
 * that show a configured publication's own schedule (the GeoRisk sign-up page).
 */
export async function latestScheduleEdition(scheduleId: string): Promise<{ draft: Draft; createdAt: string } | null> {
  const c = await db();
  const r = await c.execute({
    sql: `SELECT data, created_at FROM newsletters WHERE json_extract(data, '$.scheduleId') = ? ORDER BY created_at DESC LIMIT 1`,
    args: [scheduleId],
  });
  const x = r.rows[0];
  return x ? { draft: JSON.parse(String(x.data)) as Draft, createdAt: String(x.created_at) } : null;
}

/** House-team schedules that send to a beehiiv publication (for public pages). */
export async function schedulesForPublication(publicationId: string): Promise<ScheduleRow[]> {
  const c = await db();
  const r = await c.execute({
    sql: `SELECT s.* FROM schedules s JOIN teams t ON t.id = s.team_id
          WHERE t.house = 1 AND json_extract(s.recipe, '$.beehiiv.publicationId') = ? ORDER BY s.created_at`,
    args: [publicationId],
  });
  return r.rows.map((x) => toSchedule(x as unknown as Record<string, unknown>));
}
