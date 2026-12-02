import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { FREE_EDITIONS, currentContext } from "@/lib/context";
import { listTeamsWithStats, setTeamAccess } from "@/lib/db";
import { formatUsd } from "@/lib/format";

export const dynamic = "force-dynamic";

/** HANA admins (ADMIN_EMAILS): approve teams and set their monthly editions. */
export default async function Admin() {
  const ctx = await currentContext();
  if (!ctx.isAdmin) notFound();
  const teams = await listTeamsWithStats();

  async function update(form: FormData) {
    "use server";
    if (!(await currentContext()).isAdmin) throw new Error("Not allowed");
    const id = String(form.get("id"));
    const raw = String(form.get("limit") ?? "").trim();
    const limit = raw === "" ? null : Math.max(0, Math.round(Number(raw)));
    await setTeamAccess(id, form.get("approved") === "on", Number.isFinite(limit as number) ? limit : null);
    revalidatePath("/admin");
  }

  return (
    <main className="mx-auto max-w-[1250px] px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Teams</h1>
      <p className="mt-1 text-gray-500">
        New teams get {FREE_EDITIONS()} editions a month and can only email their own members. Approve a team to let it email readers;
        leave the limit blank for the default (approved: no limit).
      </p>
      <div className="mt-8 overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-left text-[15px]">
          <thead className="bg-gray-50 text-sm text-gray-500">
            <tr>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Members</th>
              <th className="px-4 py-3">This month</th>
              <th className="px-4 py-3">Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {teams.map((t) => (
              <tr key={t.id} className="align-top">
                <td className="px-4 py-4">
                  <div className="font-medium">{t.name}{t.house ? " (yours)" : ""}</div>
                  <div className="text-xs text-gray-400">
                    since {t.created_at.slice(0, 10)} · {t.newsletters} newsletters · {t.schedules} schedules
                  </div>
                </td>
                <td className="px-4 py-4 text-sm text-gray-600">{t.members.join(", ") || "-"}</td>
                <td className="px-4 py-4 text-sm">
                  {t.editions} edition{t.editions === 1 ? "" : "s"} · {formatUsd(t.spendUsd)}
                </td>
                <td className="px-4 py-4">
                  <form action={update} className="flex flex-wrap items-center gap-3 text-sm">
                    <input type="hidden" name="id" value={t.id} />
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="approved" defaultChecked={t.approved} /> Approved
                    </label>
                    <label className="flex items-center gap-2">
                      Editions/month
                      <input name="limit" type="number" min={0} defaultValue={t.edition_limit ?? ""} placeholder={t.approved ? "no limit" : String(FREE_EDITIONS())}
                        className="w-24 rounded-md border border-gray-300 px-2 py-1" />
                    </label>
                    <button className="rounded-md border border-gray-300 px-3 py-1 hover:bg-gray-50">Save</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
