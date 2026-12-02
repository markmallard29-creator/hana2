import { demoResearch as demoMode, resolveSearch } from "@/lib/config";
import { demoArticleFromUrl } from "@/lib/demo";
import { fail, ok, route } from "@/lib/api";
import { spendProblem } from "@/lib/team";
import { articleFromUrl } from "@/lib/research";

export const maxDuration = 60;

/** Turn a pasted URL into an article card (custom URLs and "Add more articles"). */
export const POST = route(async (req: Request) => {
  if (!demoMode) {
    const over = await spendProblem();
    if (over) return fail(over, 402);
  }
  const { url, search } = (await req.json()) as { url: string; search?: string };
  let u: URL;
  try {
    u = new URL(String(url).trim());
    if (!/^https?:$/.test(u.protocol)) throw new Error();
  } catch {
    return fail("That doesn't look like a web address.");
  }
  const article = demoMode ? await demoArticleFromUrl(u.toString()) : await articleFromUrl(u.toString(), resolveSearch(search));
  if (!demoMode && !article.content) {
    return fail(`Couldn't read ${u.hostname}. It may be paywalled or block automated readers.`, 422);
  }
  return ok({ article });
});
