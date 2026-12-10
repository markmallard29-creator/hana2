import "server-only";
import { deleteTeamData, forgetMember, getTeamRow } from "./db";

/**
 * Deleting a team or an account, from HANA's own buttons on the Team page. HANA's data goes
 * first, then the Clerk organisation or user, so a failure part-way never leaves data behind
 * for something that no longer exists.
 *
 * Clerk's own "Delete organisation" and "Delete account" buttons would skip HANA's data, so
 * lockClerkSelfDelete switches them off for each team and person as they use HANA.
 */

async function clerk() {
  const { clerkClient } = await import("@clerk/nextjs/server");
  return clerkClient();
}

export async function deleteTeam(teamId: string) {
  await deleteTeamData(teamId);
  await (await clerk()).organizations.deleteOrganization(teamId);
}

export interface AccountPlan {
  /** Teams where this person is the only member: deleted with the account. */
  teamsToDelete: { id: string; name: string }[];
  /** Teams that carry on without them. */
  teamsToLeave: { id: string; name: string }[];
  /** Reasons the account can't be deleted yet. */
  blockers: string[];
}

export async function planAccountDeletion(userId: string): Promise<AccountPlan> {
  const c = await clerk();
  const plan: AccountPlan = { teamsToDelete: [], teamsToLeave: [], blockers: [] };
  const mine = await c.users.getOrganizationMembershipList({ userId, limit: 100 });
  for (const m of mine.data) {
    const org = m.organization;
    const team = await getTeamRow(org.id);
    const all = await c.organizations.getOrganizationMembershipList({ organizationId: org.id, limit: 100 });
    if (team?.house) {
      plan.blockers.push(`${org.name} is HANA's own team, so its admin's account can't be deleted here.`);
    } else if (all.totalCount <= 1) {
      plan.teamsToDelete.push({ id: org.id, name: org.name });
    } else {
      const otherAdmins = all.data.filter((x) => x.role === "org:admin" && x.publicUserData?.userId !== userId);
      if (m.role === "org:admin" && otherAdmins.length === 0) {
        plan.blockers.push(`You're the only admin of ${org.name}. Make another member an admin first, or delete the team.`);
      } else {
        plan.teamsToLeave.push({ id: org.id, name: org.name });
      }
    }
  }
  return plan;
}

export async function deleteAccount(userId: string) {
  const plan = await planAccountDeletion(userId);
  if (plan.blockers.length) throw new Error(plan.blockers.join(" "));
  for (const t of plan.teamsToDelete) await deleteTeam(t.id);
  await forgetMember(userId);
  await (await clerk()).users.deleteUser(userId);
}

const locked = new Set<string>();

/**
 * Turns off Clerk's own delete buttons for this team and this person (once per id per server
 * start), so deleting always goes through HANA's buttons above. Never throws.
 */
export async function lockClerkSelfDelete(orgId: string, userId: string) {
  try {
    const c = await clerk();
    if (!locked.has(orgId)) {
      const org = await c.organizations.getOrganization({ organizationId: orgId });
      if (org.adminDeleteEnabled) await c.organizations.updateOrganization(orgId, { adminDeleteEnabled: false });
      locked.add(orgId);
    }
    if (!locked.has(userId)) {
      const u = await c.users.getUser(userId);
      if (u.deleteSelfEnabled) await c.users.updateUser(userId, { deleteSelfEnabled: false });
      locked.add(userId);
    }
  } catch (e) {
    console.error("[account] couldn't switch off Clerk's own delete buttons:", (e as Error).message);
  }
}
