import "server-only";
import { runScheduledEdition } from "./autorun";
import { nextRun } from "./cadence";
import { SOLO_TEAM, withLimit, withTeam } from "./context";
import { claimSchedule, dueScheduleIds, finishScheduleRun, getScheduleForRun, getTeamRow, upsertTeam } from "./db";

/**
 * Runs schedules. Each run is claimed atomically first, so overlapping ticks, a "Run now"
 * click and an external cron call can never run the same schedule twice at once.
 * A missed run (server restarting at 07:00) runs once on the next tick, then the
 * schedule moves on to its next regular time.
 */

let ticking = false;

async function runOne(id: string, dueOnly: boolean) {
  const now = new Date();
  if (!(await claimSchedule(id, now.toISOString(), dueOnly))) return null;
  const sch = await getScheduleForRun(id);
  if (!sch) return null;
  // Act as the schedule's team for the whole run.
  const row =
    (await getTeamRow(sch.team_id)) ??
    (sch.team_id === SOLO_TEAM ? await upsertTeam({ id: SOLO_TEAM, name: "HANA", approved: true, house: true }) : null);
  const result = row
    ? await withTeam(withLimit(row), sch.editor_email ?? "", () => runScheduledEdition(sch, { manual: !dueOnly }))
    : { status: "failed" as const, message: "This schedule's team no longer exists.", newsletterId: null };
  const ranAt = new Date();
  // Manual runs don't change the regular timetable; scheduled ones move to the next slot.
  const nextRunAt = dueOnly && sch.enabled ? nextRun(sch.cadence, ranAt).toISOString() : null;
  await finishScheduleRun(id, { ...result, nextRunAt, ranAt: ranAt.toISOString() });
  return result;
}

/** Run everything that's due. Returns how many ran. */
export async function runDueSchedules() {
  if (ticking) return 0; // previous tick still working
  ticking = true;
  try {
    let n = 0;
    for (const id of await dueScheduleIds(new Date().toISOString())) {
      if (await runOne(id, true)) n++;
    }
    return n;
  } finally {
    ticking = false;
  }
}

/** "Run now" (the caller has checked the schedule is the signed-in team's): starts in the background. */
export async function runScheduleNow(id: string) {
  const sch = await getScheduleForRun(id);
  if (!sch) return false;
  const stuck = sch.running_since && Date.now() - new Date(sch.running_since).getTime() < 20 * 60_000;
  if (stuck) return false;
  void runOne(id, false).catch((e) => console.error("[schedule] run now failed:", e));
  return true;
}
