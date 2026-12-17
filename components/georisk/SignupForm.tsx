"use client";

import { useState } from "react";

/** The GeoRisk sign-up box: hands the address to beehiiv, which emails a confirmation link. */
export function SignupForm({ id, open, sendTime }: { id: string; open: boolean; sendTime: string }) {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState(""); // honeypot: hidden from people
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!open || state === "sending") return;
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site: "georisk", email, company }),
      });
      const b = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(b.error || "Sorry, that didn't work. Please try again.");
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <div role="status" className="rounded-md border border-[#2E3D5A] bg-[#121B2E] px-[18px] py-4 text-base leading-relaxed text-[#E6EAF1]">
        Nearly there. Check your inbox at <strong>{email}</strong> and click the confirmation link. Your first brief arrives at {sendTime} the
        morning after.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2.5" noValidate={false}>
      <label htmlFor={`${id}-email`} className="sr-only">
        Work email
      </label>
      <input
        id={`${id}-email`}
        type="email"
        required
        autoComplete="email"
        placeholder="you@company.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={!open}
        className="h-[52px] min-w-0 flex-[1_1_260px] rounded-md border border-[#2E3D5A] bg-[#121B2E] px-4 text-base text-[#F4F6FA] placeholder:text-[#7D8AA0] focus:border-[#F5A524] focus:outline-none focus:ring-2 focus:ring-[#F5A524]/40 disabled:opacity-60"
      />
      <div aria-hidden="true" className="absolute left-[-9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-company`}>Company</label>
        <input id={`${id}-company`} tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
      </div>
      <button
        type="submit"
        disabled={!open || state === "sending"}
        className="h-[52px] rounded-md bg-[#F5A524] px-6 text-base font-semibold text-[#0B1220] hover:bg-[#FFC861] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {state === "sending" ? "Subscribing…" : open ? "Subscribe" : "Opening soon"}
      </button>
      {state === "error" && (
        <p role="alert" className="m-0 w-full text-sm text-[#FFB4A8]">
          {error}
        </p>
      )}
    </form>
  );
}
