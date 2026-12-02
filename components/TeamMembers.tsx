"use client";
import { OrganizationProfile } from "@clerk/nextjs";

/** Clerk's members and invitations screen for the current team. */
export function TeamMembers() {
  return <OrganizationProfile routing="hash" appearance={{ elements: { rootBox: "w-full", cardBox: "w-full max-w-none shadow-none border border-gray-200" } }} />;
}
