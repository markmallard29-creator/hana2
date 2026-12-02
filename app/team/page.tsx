import { revalidatePath } from "next/cache";
import { clerkOn, currentContext } from "@/lib/context";
import { renameTeam, updateTeamSettings } from "@/lib/db";
import { allowanceSummary, senderFor } from "@/lib/team";
import { TeamMembers } from "@/components/TeamMembers";

export const dynamic = "force-dynamic";

const clean = (v: FormDataEntryValue | null, max: number) => {
  const s = String(v ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
  return s || null;
};

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  let ctx = await currentContext();

  // Keep the team's name in step with Clerk (it's renamed there).
  if (clerkOn) {
    const { clerkClient } = await import("@clerk/nextjs/server");
    try {
      const org = await (await clerkClient()).organizations.getOrganization({ organizationId: ctx.team.id });
      if (org.name !== ctx.team.name) {
        await renameTeam(ctx.team.id, org.name);
        ctx = { ...ctx, team: { ...ctx.team, name: org.name } };
      }
    } catch {
      /* keep the stored name */
    }
  }
  const { team, canManageTeam } = ctx;
  const allowance = await allowanceSummary(team);
  const sender = senderFor(team);

  async function save(form: FormData) {
    "use server";
    const c = await currentContext();
    if (!c.canManageTeam) throw new Error("Only a team admin can change these settings.");
    const replyTo = clean(form.get("reply_to"), 200);
    if (replyTo && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(replyTo)) {
      const { redirect } = await import("next/navigation");
      redirect("/team?error=reply");
    }
    await updateTeamSettings(c.team.id, {
      sender_name: clean(form.get("sender_name"), 60),
      reply_to: replyTo,
      postal_address: clean(form.get("postal_address"), 200),
    });
    revalidatePath("/team");
    const { redirect } = await import("next/navigation");
    redirect("/team?saved=1");
  }

  return (
    <main className="mx-auto max-w-[1000px] px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">{team.name}</h1>
      <p className="mt-1 text-gray-500">Everything in HANA belongs to this team: newsletters, email lists, schedules and costs.</p>

      <section className="mt-8 rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold">Plan</h2>
        <p className="mt-2 text-gray-700">
          {team.house ? "HANA's own team. " : team.approved ? "Approved. " : "Free trial. "}
          {allowance.limit == null
            ? `No monthly limit. ${allowance.used} edition${allowance.used === 1 ? "" : "s"} researched this month.`
            : `${allowance.used} of ${allowance.limit} editions used this month (${allowance.left} left; resets on the 1st).`}
        </p>
        {!team.approved && (
          <p className="mt-2 text-sm text-amber-800">
            Until your team is approved, HANA only emails your team&apos;s members (people who have signed in to it). To send to readers,
            email {process.env.ADMIN_CONTACT || "the HANA team"} to ask for approval.
          </p>
        )}
      </section>

      <section className="mt-6 rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold">How your emails look</h2>
        <p className="mt-1 text-sm text-gray-500">
          Readers see: <strong className="text-gray-800">{sender.from}</strong>
          {sender.replyTo ? <> · replies go to {sender.replyTo}</> : null}
        </p>
        {saved && <p className="mt-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">Saved.</p>}
        {error === "reply" && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">The reply-to address doesn&apos;t look like an email address.</p>}
        <form action={save} className="mt-5 grid gap-5 md:grid-cols-2">
          <label className="block">
            <span className="text-[15px] font-medium">Sender name</span>
            <input name="sender_name" defaultValue={team.sender_name ?? ""} placeholder={team.name} disabled={!canManageTeam}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 disabled:bg-gray-50" />
            <span className="mt-1 block text-xs text-gray-500">{team.house ? "Shown as the sender." : 'Shown as "Name via HANA".'}</span>
          </label>
          <label className="block">
            <span className="text-[15px] font-medium">Replies go to</span>
            <input name="reply_to" type="email" defaultValue={team.reply_to ?? ""} placeholder="you@yourcompany.com" disabled={!canManageTeam}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 disabled:bg-gray-50" />
          </label>
          <label className="block md:col-span-2">
            <span className="text-[15px] font-medium">Postal address</span>
            <input name="postal_address" defaultValue={team.postal_address ?? ""} placeholder="Street, town, postcode" disabled={!canManageTeam}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 disabled:bg-gray-50" />
            <span className="mt-1 block text-xs text-gray-500">
              In every email&apos;s footer. Required before you email readers, so they know who sent it.
              {team.house && !team.postal_address && sender.postalAddress ? ` Currently ${sender.postalAddress} (from SENDER_ADDRESS).` : ""}
            </span>
          </label>
          <div className="md:col-span-2">
            {canManageTeam ? (
              <button className="rounded-md bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark">Save</button>
            ) : (
              <p className="text-sm text-gray-500">Only a team admin can change these.</p>
            )}
          </div>
        </form>
      </section>

      {clerkOn && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">Members</h2>
          <TeamMembers />
        </section>
      )}
    </main>
  );
}
