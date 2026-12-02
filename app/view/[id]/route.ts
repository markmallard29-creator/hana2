import { sentNewsletterHtml } from "@/lib/db";

/** Public "view in browser" page for sent newsletters. Drafts are not exposed. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const html = await sentNewsletterHtml((await params).id);
  if (!html) return new Response("Not found", { status: 404 });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
