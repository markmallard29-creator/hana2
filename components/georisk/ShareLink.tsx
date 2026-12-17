"use client";

import { useState } from "react";

/** "Copy link" for sharing GeoRisk with a colleague. */
export function ShareLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: the address is on screen to copy by hand */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="h-12 rounded-md border border-[#2E3D5A] bg-[#121B2E] px-5 text-[15px] font-semibold text-[#E6EAF1] hover:border-[#F5A524]"
    >
      <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
    </button>
  );
}
