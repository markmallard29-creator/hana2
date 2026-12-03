import { NextResponse } from "next/server";
import { publicUrl } from "@/lib/public-url";

export async function POST(req: Request) {
  const res = NextResponse.redirect(publicUrl(req, "/login"), 303);
  res.cookies.delete("hana_auth");
  return res;
}
