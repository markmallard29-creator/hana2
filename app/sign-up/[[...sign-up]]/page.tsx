import { SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { clerkOn } from "@/lib/context";

export default function SignUpPage() {
  if (!clerkOn) redirect("/login");
  return (
    <main className="flex flex-col items-center px-6 py-16">
      <SignUp />
      <p className="mt-6 max-w-sm text-center text-sm text-gray-500">
        How we use your details:{" "}
        <a href="/privacy" className="text-brand-dark underline">privacy notice</a>.
      </p>
    </main>
  );
}
