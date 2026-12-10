"use client";
import { useEffect } from "react";
import { useClerk } from "@clerk/nextjs";

/** After an account is deleted, end the browser's Clerk session so it doesn't linger. */
export function SignOutNow() {
  const { signOut } = useClerk();
  useEffect(() => {
    signOut().catch(() => {});
  }, [signOut]);
  return null;
}
