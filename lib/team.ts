import "server-only";
import { config } from "./config";
import { currentContext, currentEditionId, type Team } from "./context";
import { editionCounted, editionsThisMonth, teamMemberEmails, teamSpendThisMonth } from "./db";

/**
 * Guardrails for open sign-up, and how each team's email looks.
 *
 * - Free allowance: a team that isn't approved gets FREE_EDITIONS_PER_MONTH (10) editions a
 *   month; an edition is a newsletter that's been researched, so "find more" and top-ups on
 *   the same newsletter don't count again. The admin can set any team's limit.
 * - Members only: until approved, a team can email only its own members (people who have
 *   signed in to that team), so nobody can use HANA's domain to email strangers.
 * - Sender: other teams send as "Their Team via HANA" <newsletter@hana.news>, with their own
 *   reply-to and postal address. The owner's (house) team keeps EMAIL_FROM.
 */

/** Unapproved teams also stop at this much spend a month, whatever it went on (a backstop). */
export const FREE_SPEND_USD = () => Number(process.env.FREE_SPEND_USD_PER_MONTH) || 3;

/** For the paid routes outside research (summaries, titles, topic help, reading a pasted link). */
export async function spendProblem(team?: Team): Promise<string | null> {
  const t = team ?? (await currentContext()).team;
  if (t.approved) return null;
  if ((await teamSpendThisMonth(t.id)) < FREE_SPEND_USD()) return null;
  return "Your team has reached its free usage for this month. Ask HANA to approve your team for more, or wait until the 1st.";
}

export async function allowanceProblem(team?: Team): Promise<string | null> {
  const t = team ?? (await currentContext()).team;
  const spend = await spendProblem(t);
  if (spend) return spend;
  if (t.limit == null) return null;
  const edition = currentEditionId();
  if (edition && (await editionCounted(t.id, edition))) return null;
  const used = await editionsThisMonth(t.id);
  if (used < t.limit) return null;
  return t.approved
    ? `Your team has used its ${t.limit} editions for this month. Ask HANA to raise the limit, or wait until the 1st.`
    : `Your team has used its ${t.limit} free editions for this month. Ask HANA to approve your team for more, or wait until the 1st.`;
}

export async function allowanceSummary(team: Team) {
  const used = await editionsThisMonth(team.id);
  return { used, limit: team.limit, left: team.limit == null ? null : Math.max(0, team.limit - used) };
}

/**
 * Which of these addresses this team may not email yet. Empty once the team is approved.
 * `extra` is anyone else allowed (the signed-in user, a schedule's editor).
 */
export async function blockedRecipients(team: Team, addresses: string[], extra: string[] = []): Promise<string[]> {
  if (team.approved) return [];
  const ok = new Set([...(await teamMemberEmails(team.id)), ...extra.map((e) => e.toLowerCase())]);
  return addresses.filter((a) => !ok.has(a.toLowerCase()));
}

export function membersOnlyMessage(blocked: string[]) {
  const shown = blocked.slice(0, 3).join(", ") + (blocked.length > 3 ? ` and ${blocked.length - 3} more` : "");
  return `Until your team is approved, HANA only emails your team's members (people who have signed in to it). Not yet allowed: ${shown}. Invite them to your team, or ask HANA to approve it.`;
}

function addressOf(from: string) {
  return from.match(/<([^>]+)>/)?.[1] ?? from.trim();
}
const clean = (s: string) => s.replace(/["<>\r\n]/g, "").trim().slice(0, 60);

/** From, reply-to and footer address for this team's emails. */
export function senderFor(team: Team) {
  const addr = addressOf(config.emailFrom);
  if (team.house) {
    return {
      from: team.sender_name ? `"${clean(team.sender_name)}" <${addr}>` : config.emailFrom,
      replyTo: team.reply_to || config.emailReplyTo || undefined,
      postalAddress: team.postal_address || config.senderAddress || "",
    };
  }
  return {
    from: `"${clean(team.sender_name || team.name)} via HANA" <${addr}>`,
    replyTo: team.reply_to || undefined,
    postalAddress: team.postal_address || "",
  };
}

/**
 * Other teams' emails to readers need their postal address in the footer. The owner's own
 * team is exempt, so existing sends never stop over it (it uses SENDER_ADDRESS when set).
 */
export function postalAddressProblem(team: Team) {
  return team.house || senderFor(team).postalAddress
    ? null
    : "Add your postal address in Team settings first: emails to readers must say who sent them and where they're based.";
}
