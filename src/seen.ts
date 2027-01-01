import type { Vuln } from "./feed.ts";

/**
 * What the user has already been shown: the latest date, and the entries of that date. CISA adds
 * entries under the current date, so anything new is dated later, or the same and not listed.
 */
export type Seen = { date: string; ids: string[] };

const STORE_KEY = "seen";

export function seenFrom(vulns: Vuln[]): Seen {
  let date = "";
  for (const { added } of vulns) if (added > date) date = added;
  return { date, ids: vulns.filter((vuln) => vuln.added === date).map((vuln) => vuln.id) };
}

export function isNew(vuln: Vuln, seen: Seen): boolean {
  return vuln.added > seen.date || (vuln.added === seen.date && !seen.ids.includes(vuln.id));
}

export function isWatched(vuln: Vuln, watch: string[]): boolean {
  const title = vuln.title.toLowerCase();
  return watch.length === 0 || watch.some((name) => title.includes(name));
}

export function parseSeen(text: string | null): Seen | undefined {
  if (!text) return undefined;
  try {
    const { date, ids } = JSON.parse(text) as Partial<Seen>;
    return typeof date === "string" && Array.isArray(ids) ? { date, ids } : undefined;
  } catch {
    return undefined;
  }
}

export function loadSeen(): Seen | undefined {
  return parseSeen(localStorage.getItem(STORE_KEY));
}

/** Rewrites flash, so it is called only on the first run and when the user marks entries as read. */
export function saveSeen(seen: Seen) {
  localStorage.setItem(STORE_KEY, JSON.stringify(seen));
}
