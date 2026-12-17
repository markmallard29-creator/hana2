import "server-only";
import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { config, demoResearch as demoMode, demoSend } from "./config";
import { currentTeam } from "./context";
import { saveDraft, scheduleRecipientTokens, type ScheduleRow } from "./db";
import { demoArticleFromUrl, demoCompose, demoResearch, demoSummarise } from "./demo";
import { renderEmail, renderFragment } from "./email";
import { createPost, sendSlot } from "./beehiiv";
import { formatRunTime } from "./cadence";
import { listEmails, splitEmails } from "./format";
import { resendEmailUsd } from "./pricing";
import { allowanceProblem, blockedRecipients, postalAddressProblem, senderFor } from "./team";
import { articleFromUrl, compose, explainShortfall, newStats, research, summarise, topUpEngine } from "./research";
import type { Article, Draft } from "./types";
import { recordUsage, withEdition } from "./usage";

/**
 * One unattended edition: the same six steps as the wizard, with no one checking it.
 * The result goes to the schedule's addresses (up to 20, each sent its own copy so nobody sees
 * the others), never to a list, and is saved as a draft so it can be edited, copied into beehiiv
 * or sent on from HANA.
 *
 * It runs as the schedule's team (the scheduler sets that up): the team's allowance, sender
 * name, reply-to and postal address apply, and until the team is approved only its members
 * are emailed.
 *
 * The editor (whoever set the schedule up; for older schedules TEST_EMAIL) gets the copy with
 * the "Open in HANA" banner, plus any "no edition" or failure notes, even when they aren't on
 * the schedule. Everyone else is a reader: a clean edition with an unsubscribe link and
 * List-Unsubscribe headers, and nothing at all once they've unsubscribed.
 *
 * A schedule with beehiiv settings (house team only) also creates a beehiiv post for that
 * publication's subscribers, set to go out at its send time. "Run now" only makes a beehiiv
 * draft, so a test never reaches subscribers; neither does a run more than two hours late.
 */

export interface RunResult {
  status: "sent" | "skipped" | "failed";
  message: string;
  newsletterId: string | null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Message {
  to: string;
  html: string;
  headers?: Record<string, string>;
}

/** Each address gets its own copy, in one Resend batch call so the rate limit isn't an issue. */
async function sendEmails(messages: Message[], subject: string, kind: string) {
  if (!messages.length) return;
  if (demoSend) {
    console.log(`[demo send] ${kind} to ${messages.map((m) => m.to).join(", ")}: ${subject}`);
    return;
  }
  const resend = new Resend(config.resendKey);
  const { from, replyTo } = senderFor(await currentTeam());
  const one = (m: Message) => ({ from, to: m.to, subject, html: m.html, headers: m.headers, replyTo });
  const { error } =
    messages.length === 1 ? await resend.emails.send(one(messages[0])) : await resend.batch.send(messages.map(one));
  if (error) throw new Error(`Resend: ${error.message}`);
  const per = resendEmailUsd();
  await recordUsage({ provider: "resend", kind, units: messages.length, unitLabel: "emails", costUsd: per == null ? null : per * messages.length });
}

/** A note to the editor only. */
async function sendNote(to: string | undefined, subject: string, html: string) {
  if (to) await sendEmails([{ to, html }], subject, "schedule notice");
}

/** Plain note for runs that didn't produce an edition. */
function noticeHtml(title: string, body: string, link?: { href: string; text: string }) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#F3F4F6;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E5E7EB;padding:28px 32px;">
<h1 style="margin:0 0 12px;font-size:20px;color:#111827;">${esc(title)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">${esc(body)}</p>
${link ? `<p style="margin:0;"><a href="${esc(link.href)}" style="color:#3B63E4;font-weight:600;">${esc(link.text)}</a></p>` : ""}
</div></body></html>`;
}

async function summariseAll(articles: Article[], s: Draft["settings"]) {
  const out: Article[] = [];
  let i = 0;
  const worker = async () => {
    for (;;) {
      const a = articles[i++];
      if (!a) return;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = demoMode ? await demoSummarise(a, s) : await summarise(a, s);
          out.push({ ...a, title: r.headline || a.title, summary: r.summary, status: "ready", content: undefined });
          break;
        } catch {
          /* one retry, then drop the article */
        }
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  // keep the research order
  const order = new Map(articles.map((a, k) => [a.id, k]));
  return out.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}

export async function runScheduledEdition(sch: ScheduleRow, opts: { manual?: boolean } = {}): Promise<RunResult> {
  const newsletterId = randomUUID();
  const s = sch.recipe.settings;
  const settingsUrl = `${config.appUrl}/schedules`;
  const recipients = splitEmails(sch.recipient).valid;

  return withEdition(newsletterId, async () => {
    const team = await currentTeam();
    const editor =
      splitEmails(sch.editor_email ?? "").valid[0] ??
      (team.house && config.testEmail ? splitEmails(config.testEmail).valid[0] : undefined) ??
      recipients[0];
    try {
      // 0. Within the team's allowance?
      const over = await allowanceProblem(team);
      if (over) {
        await sendNote(editor, `HANA: no edition this time for "${sch.name}"`, noticeHtml(`No edition this time: ${sch.name}`, over, { href: settingsUrl, text: "Open schedules" }));
        return { status: "skipped" as const, message: over, newsletterId: null };
      }

      // 1. Research (plus any fixed URLs in the recipe)
      const urls = (s.customUrls || "").split(/[\s,]+/).filter((u) => /^https?:\/\//i.test(u));
      const st = newStats();
      const [found, ...custom] = await Promise.all([
        demoMode ? demoResearch(s, urls) : research(s, urls, s.numArticles, () => {}, [], st),
        ...urls.map((u) => (demoMode ? demoArticleFromUrl(u) : articleFromUrl(u)).catch(() => null)),
      ]);
      // Tavily came up short: fill the gap from Exa automatically (nobody is there to ask).
      const exa = demoMode ? null : topUpEngine(s);
      if (exa && found.length < s.numArticles) {
        const have = [...urls, ...found.map((a) => a.url)];
        try {
          found.push(...(await research({ ...s, search: exa }, have, s.numArticles - found.length, () => {}, have)));
        } catch (e) {
          console.warn(`[schedule ${sch.id}] Exa top-up failed:`, (e as Error).message);
        }
      }
      const candidates = [...custom.filter((a): a is Article => !!a && (demoMode || !!a.content)), ...found];

      // 2. Summarise
      const articles = await summariseAll(candidates, s);
      const needed = Math.min(3, s.numArticles);
      if (articles.length < needed) {
        const msg = `Only found ${articles.length} good article${articles.length === 1 ? "" : "s"} in the last ${s.daysBack} day${s.daysBack === 1 ? "" : "s"} (needs at least ${needed}), so nothing was sent.`;
        await sendNote(
          editor,
          `HANA: no edition this time for "${sch.name}"`,
          noticeHtml(`No edition this time: ${sch.name}`, `${msg} ${explainShortfall(st, s, needed) || "Try more days back or a broader topic."}`, { href: settingsUrl, text: "Edit the schedule" }),
        );
        return { status: "skipped" as const, message: msg, newsletterId: null };
      }

      // 3. Title, subject, summary bullets, intro
      const parts = ["title", "subject", "execSummary", "intro"] as const;
      const c = demoMode ? await demoCompose(articles, s) : await compose(articles, s, [...parts]);

      // 4. Save it as a draft you can open, edit and forward
      const draft: Draft = {
        id: newsletterId,
        settings: s,
        articles,
        title: c.title || s.topic,
        intro: c.intro || "",
        execSummary: c.execSummary ?? [],
        subject: c.subject || c.title || s.topic,
        themeId: sch.recipe.themeId,
        editionLabel: sch.recipe.editionLabel,
        listId: null,
        step: 4,
        scheduleId: sch.id,
        scheduleName: sch.name,
      };
      await saveDraft(draft);

      // 4b. beehiiv: the post that goes to the publication's subscribers. A failure here stops
      // the run, so the editor's note says so rather than a heads-up for a post that doesn't exist.
      const bh = sch.recipe.beehiiv;
      let beehiivDone: { text: string; summary: string } | null = null;
      if (bh) {
        if (!team.house) throw new Error("Sending through beehiiv is only available to the house team");
        const slot = opts.manual ? { at: null, late: false } : sendSlot(bh.sendTime, sch.cadence.tz);
        const asDraft = !!opts.manual || slot.late;
        const post = await createPost({
          publicationId: bh.publicationId,
          title: draft.title,
          subtitle: draft.execSummary.slice(0, 3).map((x) => x.heading).join(" · "),
          html: renderFragment({
            title: draft.title,
            intro: draft.intro,
            execSummary: draft.execSummary,
            articles: draft.articles,
            themeId: draft.themeId,
            editionLabel: draft.editionLabel,
          }),
          subject: draft.subject,
          previewText: draft.execSummary[0]?.text || draft.intro.slice(0, 150),
          status: asDraft ? "draft" : "confirmed",
          sendAt: slot.at,
        });
        const at = slot.at ? formatRunTime(slot.at.toISOString(), sch.cadence.tz).split(", ").pop() : null;
        beehiivDone = opts.manual
          ? { summary: "saved as a draft in beehiiv (Run now never sends to subscribers)", text: "Test run: saved as a draft in beehiiv, not sent to subscribers. Open beehiiv to look at it:" }
          : slot.late
            ? { summary: `saved as a draft in beehiiv: it ran too late for the ${bh.sendTime} send`, text: `This ran too late for the ${bh.sendTime} send, so it's a draft in beehiiv. Send it from beehiiv if it's still useful:` }
            : at
              ? { summary: `scheduled in beehiiv for ${at}`, text: `Goes to subscribers through beehiiv at ${at}. To stop it, unschedule the post in beehiiv before then:` }
              : { summary: "sent through beehiiv straight away (it ran late)", text: "This ran a little late, so beehiiv is sending it to subscribers now:" };
        console.log(`[schedule ${sch.id}] beehiiv post ${post.id}: ${beehiivDone.summary}`);
      }

      // 5. Email it: the editor's copy has the banner; readers get a clean copy they can unsubscribe from
      const open = `${config.appUrl}/new?id=${newsletterId}`;
      const base = {
        title: draft.title,
        intro: draft.intro,
        execSummary: draft.execSummary,
        articles: draft.articles,
        themeId: draft.themeId,
        editionLabel: draft.editionLabel,
        senderAddress: senderFor(team).postalAddress,
      };
      // Readers the team may email: members only until it's approved, and only with a postal address.
      const notAllowed = await blockedRecipients(team, recipients.filter((r) => r !== editor), [editor ?? ""]);
      const noAddress = postalAddressProblem(team);
      const held = noAddress ? recipients.filter((r) => r !== editor) : notAllowed;
      const readers = recipients.filter((r) => r !== editor && !held.includes(r));
      const tokens = await scheduleRecipientTokens(sch.id, readers);
      const messages: Message[] = [];
      if (recipients.includes(editor!)) {
        messages.push({
          to: editor!,
          html: renderEmail({
            ...base,
            notice: beehiivDone
              ? { text: `${sch.name}. ${beehiivDone.text}`, href: "https://app.beehiiv.com/posts", linkText: "Open beehiiv" }
              : { text: `Your scheduled HANA edition (${sch.name}). Review, edit or copy it into beehiiv:`, href: open, linkText: "Open in HANA" },
          }),
        });
      }
      const optedOut: string[] = [];
      for (const r of readers) {
        const t = tokens.get(r)!;
        if (t.unsubscribed) {
          optedOut.push(r);
          continue;
        }
        messages.push({
          to: r,
          html: renderEmail({ ...base, listName: sch.name, unsubscribeUrl: `${config.appUrl}/unsubscribe/${t.token}` }),
          headers: {
            "List-Unsubscribe": `<${config.appUrl}/api/unsubscribe?token=${t.token}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });
      }
      const heldWhy = held.length ? (noAddress ? "no postal address in Team settings" : "not team members yet; the team isn't approved") : "";
      if (!messages.length && beehiivDone) {
        return { status: "sent" as const, message: `${articles.length} articles, ${beehiivDone.summary}`, newsletterId };
      }
      if (!messages.length) {
        const msg = optedOut.length
          ? `Everyone on this schedule has unsubscribed (${listEmails(optedOut)}), so nothing was sent.`
          : `Nothing was sent: ${listEmails(held)} ${held.length === 1 ? "is" : "are"} held back (${heldWhy}).`;
        return { status: "skipped" as const, message: msg, newsletterId };
      }
      await sendEmails(messages, draft.subject, "scheduled email");
      const notes = [optedOut.length && `not ${listEmails(optedOut)}: unsubscribed`, held.length && `held back ${listEmails(held)}: ${heldWhy}`].filter(Boolean);
      return {
        status: "sent" as const,
        message: `${beehiivDone ? `${articles.length} articles, ${beehiivDone.summary}; emailed` : `Sent ${articles.length} articles to`} ${listEmails(messages.map((m) => m.to))}${notes.length ? ` (${notes.join("; ")})` : ""}`,
        newsletterId,
      };
    } catch (e) {
      const msg = (e as Error).message || "Unknown error";
      console.error(`[schedule ${sch.id}]`, msg);
      // Tell the editor, unless it's the email itself that's failing.
      if (!/^Resend:/.test(msg)) {
        await sendNote(
          editor,
          `HANA: scheduled edition failed for "${sch.name}"`,
          noticeHtml(`Scheduled edition failed: ${sch.name}`, `HANA couldn't build this edition: ${msg}. It will try again at the next scheduled time.`, {
            href: settingsUrl,
            text: "Open schedules",
          }),
        ).catch(() => {});
      }
      return { status: "failed" as const, message: msg, newsletterId: null };
    }
  });
}
