import { TaskChooseOrganization } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { clerkOn } from "@/lib/context";

/** After sign-up: everyone works in a team, so pick one you've been invited to or name your own. */
export default function ChooseTeam() {
  if (!clerkOn) redirect("/");
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold">Set up your team</h1>
      <p className="mt-2 text-gray-600">
        Everything in HANA belongs to a team, so colleagues can share newsletters, lists and schedules. Working alone? Give your
        team your own or your company&apos;s name.
      </p>
      <div className="mt-8">
        <TaskChooseOrganization redirectUrlComplete="/" />
      </div>
    </main>
  );
}
