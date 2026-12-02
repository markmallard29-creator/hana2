import { SignIn } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { clerkOn } from "@/lib/context";

export default function SignInPage() {
  if (!clerkOn) redirect("/login");
  return (
    <main className="flex justify-center px-6 py-16">
      <SignIn />
    </main>
  );
}
