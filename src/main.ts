import { draw, playChime, readSettings, stopSound, type TextElement } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { fetchLatest, type Vuln } from "./feed.ts";
import { alert, ALERT_CLOSED_MS, ALERT_MS, details, message, overview, RED } from "./screens.ts";
import { isNew, isWatched, loadSeen, saveSeen, seenFrom, type Seen } from "./seen.ts";
import { parseSettings, readValues, type Settings } from "./settings.ts";

const RETRY_MS = [15, 60, 120, 300, 900].map((s) => s * 1000);
/** Beyond this the list can no longer be called current: say so instead. */
const STALE_MS = 24 * 60 * 60 * 1000;
/** After this long without a turn of the wheel, the screen goes back to the newest entry. */
const FOLLOW_AFTER_MS = 60 * 1000;
const REDRAW_MS = 3000;
/** The device drops an app's elements when something else takes the display, without telling the app. */
const RESEND_MS = 10 * 1000;
/** Sending a scrolling title again restarts it, so that is done less often. */
const RESEND_SCROLLING_MS = 60 * 1000;
/** A finished animation does not replay under the same id until its timeout has passed. */
const ALERT_IDS = 2;

const SEARCHING: [string, string] = ["CISA KEV", "Loading..."];

let settings: Settings = parseSettings({});
let vulns: Vuln[] = [];
/** New, watched and not yet marked as read. A subset of `vulns`. */
let unread: Vuln[] = [];
let seen: Seen | undefined;
let updatedAt = 0;
let problem: [string, string] | undefined = SEARCHING;

let picked: string | undefined;
let showDetails = false;

let failures = 0;
let refreshing = false;
let stopped = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let followTimer: ReturnType<typeof setTimeout> | undefined;
let redrawTimer: ReturnType<typeof setTimeout> | undefined;

/** Unread entries that have had their alert since the app started. */
let announced: string[] = [];
let alertWaiting = false;
let alertId = 0;
let alertEndsAt = 0;
let chimed = false;

let drawing = false;
let dirty = false;
/** What the device shows, by element id. Unchanged elements are not sent. */
let shown: Record<string, string> = {};
let drawnAt = 0;

function report(err: unknown) {
  console.error(`${manifest.id}: ${err instanceof Error ? err.message : String(err)}`);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** The entry turned to, otherwise the newest unread one, otherwise the newest. */
function selected(): Vuln | undefined {
  return vulns.find((vuln) => vuln.id === picked) ?? unread[0] ?? vulns[0];
}

function frame(): TextElement[] {
  const vuln = selected();
  if (problem || !vuln) return message(...(problem ?? SEARCHING));
  return showDetails ? details(vuln) : overview(vuln, unread.includes(vuln) ? unread.length : 0);
}

/** Sends the text that changed. */
async function send() {
  const sent: Record<string, string> = {};
  const elements = frame().filter((element) => {
    const key = JSON.stringify(element);
    if (shown[element.id] === key) return false;
    sent[element.id] = key;
    return true;
  });
  if (elements.length === 0) return;
  await draw(elements);
  Object.assign(shown, sent);
  drawnAt = Date.now();
}

/** Brings the display up to date, behind the alert when there is one to play. */
async function present() {
  if (!alertWaiting) return send();

  if (settings.effects) {
    alertId = (alertId + 1) % ALERT_IDS;
    await draw([alert(`alert-${alertId}`)], RED);
    alertEndsAt = Date.now() + ALERT_MS;
  }
  // Only now: an alert refused because another app holds the display is tried again.
  alertWaiting = false;
  if (settings.alertSound) {
    chimed = true;
    playChime().catch(report);
  }
  if (settings.effects) await sleep(ALERT_CLOSED_MS);
  if (!stopped) await send();
}

/** One at a time: whatever changes meanwhile ends up in a single newest frame. */
function paint() {
  if (stopped) return;
  if (drawing) {
    dirty = true;
    return;
  }

  drawing = true;
  dirty = false;
  if (redrawTimer !== undefined) clearTimeout(redrawTimer);
  redrawTimer = undefined;

  present()
    .catch((err) => {
      // Usually a focus session or another app holding the display: put everything back after it.
      report(err);
      shown = {};
      if (stopped) return;
      redrawTimer = setTimeout(() => {
        redrawTimer = undefined;
        paint();
      }, REDRAW_MS);
    })
    .then(() => {
      drawing = false;
      if (dirty) paint();
    });
}

/** Puts the text back if it was dropped. */
function resend() {
  if (drawing || redrawTimer !== undefined || Date.now() < alertEndsAt) return;
  const scrolling = frame().some((element) => element.scroll_rate !== undefined);
  if (scrolling && Date.now() - drawnAt < RESEND_SCROLLING_MS) return;
  shown = {};
  paint();
}

function remember(next: Seen) {
  seen = next;
  try {
    saveSeen(next);
  } catch (err) {
    // Without storage the app still works until it is closed.
    report(err);
  }
}

function take(latest: Vuln[]) {
  vulns = latest;
  // On the first run everything already in the catalogue counts as read.
  if (!seen) remember(seenFrom(latest));
  const baseline = seen!;
  unread = latest.filter((vuln) => isNew(vuln, baseline) && isWatched(vuln, settings.watch));

  const fresh = unread.some((vuln) => !announced.includes(vuln.id));
  announced = unread.map((vuln) => vuln.id);
  if (fresh) {
    alertWaiting = true;
    // The alert opens on the newest entry, not on one turned to earlier.
    picked = undefined;
    showDetails = false;
  }
}

async function refresh() {
  if (refreshing || stopped) return;
  refreshing = true;
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;

  let wait = settings.checkMs;
  try {
    const latest = await fetchLatest();
    if (stopped) return;
    take(latest);
    updatedAt = Date.now();
    problem = undefined;
    failures = 0;
  } catch (err) {
    report(err);
    wait = Math.min(wait, RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]!);
    failures++;
    if (Date.now() - updatedAt > STALE_MS) problem = ["No CISA data", "Check Wi-Fi"];
  } finally {
    refreshing = false;
  }

  if (stopped) return;
  paint();
  timer = setTimeout(() => void refresh(), wait);
}

function scroll(delta: number) {
  const current = selected();
  if (problem || !current) return;
  const to = Math.min(Math.max(vulns.indexOf(current) + delta, 0), vulns.length - 1);
  picked = vulns[to]!.id;
  paint();

  if (followTimer !== undefined) clearTimeout(followTimer);
  followTimer = setTimeout(() => {
    followTimer = undefined;
    picked = undefined;
    paint();
  }, FOLLOW_AFTER_MS);
}

/** OK marks everything as read; with nothing unread it checks the feed now. */
function confirm() {
  if (unread.length > 0) {
    // Stay on the entry being read.
    picked = selected()?.id;
    remember(seenFrom(vulns));
    unread = [];
    announced = [];
    alertWaiting = false;
    scroll(0);
    return;
  }
  if (!refreshing && problem) problem = SEARCHING;
  paint();
  void refresh();
}

async function start() {
  try {
    settings = readValues(await readSettings());
  } catch (err) {
    // The defaults still give a working app.
    report(err);
  }
  try {
    seen = loadSeen();
  } catch (err) {
    report(err);
  }
  await refresh();
}

function main() {
  const resendTimer = setInterval(resend, RESEND_MS);

  const unbind = listen("input", (event) => {
    if (stopped) return;

    if (event.key === "encoder") {
      scroll(event.delta);
    } else if (event.action !== "short") {
      return;
    } else if (event.key === "back") {
      stopped = true;
      clearInterval(resendTimer);
      for (const pending of [timer, redrawTimer, followTimer]) {
        if (pending !== undefined) clearTimeout(pending);
      }
      if (chimed) stopSound().catch(report);
      // The last handle: released only after this handler has returned.
      setTimeout(unbind, 0);
    } else if (event.key === "start") {
      showDetails = !showDetails;
      paint();
    } else {
      confirm();
    }
  });

  paint();
  void start();
}

main();
