/** US dollars, with more precision for the small amounts per edition. */
export function formatUsd(n: number) {
  if (n === 0) return "$0.00";
  if (n < 0.01) return "<$0.01";
  return `$${n.toFixed(n < 1 ? 3 : 2)}`;
}

export const MAX_SCHEDULE_RECIPIENTS = 20;
const ADDRESS_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;

/**
 * Splits a schedule's "Email it to" value into addresses. Accepts commas, semicolons,
 * spaces or new lines between them. Lower-cases and drops duplicates, keeping the order,
 * because the first address is the one that gets "no edition" and failure notes.
 */
export function splitEmails(raw: string) {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const part of (raw || "").split(/[\s,;]+/)) {
    const t = part.trim().replace(/^<|>$/g, "");
    if (!t) continue;
    if (!ADDRESS_RE.test(t)) invalid.push(t);
    else if (!valid.includes(t.toLowerCase())) valid.push(t.toLowerCase());
  }
  return { valid, invalid };
}

/** "a, b and c" for messages. */
export function listEmails(addresses: string[]) {
  if (addresses.length <= 1) return addresses[0] ?? "";
  return `${addresses.slice(0, -1).join(", ")} and ${addresses.at(-1)}`;
}
