import { fail, ok, route } from "@/lib/api";
import { getSchedule } from "@/lib/db";
import { runScheduleNow } from "@/lib/scheduler";

type Ctx = { params: Promise<{ id: string }> };

/** Run a schedule now, in the background. Its regular timetable is unchanged. */
export const POST = route(async (_req: Request, { params }: Ctx) => {
  const sch = await getSchedule((await params).id); // only the signed-in team's own schedules
  if (!sch) return fail("Not found", 404);
  const started = await runScheduleNow(sch.id);
  return started ? ok({ started: true }, 202) : fail("It's already running, or the schedule no longer exists.", 409);
});
