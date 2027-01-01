import type { AnimationElement, TextElement } from "@shared/device";
import alertPath from "./animations/alert.anim";
import type { Vuln } from "./feed.ts";

const WHITE = "#FFFFFFFF";
const GREY = "#A0A0A0FF";
const AMBER = "#FFB000FF";
export const RED = "#FF3020FF";

/** Rows for two lines of the "small" font, whose capitals sit 2 px below the element's top. */
const TOP = 0;
const BOTTOM = 7;
const LEFT = 1;
const RIGHT = 71;

/** A line this long is certain to fit the 70 px between the margins; a longer one scrolls. */
const FITS = 11;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The display draws printable ASCII only and rejects an empty string. */
function clean(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, "") || " ";
}

function left(id: string, y: number, text: string, color: string): TextElement {
  return { id, type: "text", x: LEFT, y, align: "top_left", font: "small", color, text: clean(text) };
}

function right(id: string, y: number, text: string, color: string): TextElement {
  return { id, type: "text", x: RIGHT, y, align: "top_right", font: "small", color, text: clean(text) };
}

function title(text: string): TextElement {
  const element = left("title", TOP, text, WHITE);
  if (element.text.length > FITS) {
    element.width = RIGHT - LEFT;
    element.scroll_rate = 900;
    element.scroll_start_delay = 2000;
    element.scroll_repeat_delay = 2000;
  }
  return element;
}

/** "2026-12-31" becomes "31 Dec". */
export function shortDate(date: string): string {
  const month = MONTHS[Number(date.slice(5, 7)) - 1];
  return month ? `${Number(date.slice(8, 10))} ${month}` : "";
}

/** Every screen fills the same ids, so each one fully replaces the last. */
function screen(a: TextElement, c: string, d: string, detail: string, side: string): TextElement[] {
  return [a, left("line", BOTTOM, c, detail), right("line-right", BOTTOM, d, side)];
}

/** What is affected, its CVE number, and when it was added or how many are unread. */
export function overview(vuln: Vuln, unread: number): TextElement[] {
  return screen(
    title(vuln.title),
    // Without "CVE-", which does not fit beside the date.
    vuln.id.replace(/^CVE-/, ""),
    unread > 0 ? `${Math.min(unread, 99)} NEW` : shortDate(vuln.added),
    vuln.ransomware ? RED : AMBER,
    unread > 0 ? RED : GREY,
  );
}

/** What kind of flaw it is, and CISA's deadline for fixing it. */
export function details(vuln: Vuln): TextElement[] {
  const due = shortDate(vuln.due);
  return screen(
    title(vuln.kind || vuln.title),
    due ? `Due ${due}` : "No due date",
    vuln.ransomware ? "RANSOM" : "",
    AMBER,
    RED,
  );
}

export function message(first: string, second: string): TextElement[] {
  return screen(left("title", TOP, first, WHITE), second, "", GREY, GREY);
}

/** From the start of the alert until it covers the display and the text can change unseen. */
export const ALERT_CLOSED_MS = 1000;
/** How long the alert plays; see scripts/make_animations.py. */
export const ALERT_MS = 3000;

export function alert(id: string): AnimationElement {
  return {
    id,
    type: "animation",
    x: 0,
    y: 0,
    align: "top_left",
    path: alertPath,
    section: "alert",
    loop: false,
    z_index: 100,
    timeout: 4,
  };
}
