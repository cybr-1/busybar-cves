import { withTimeout } from "./net.ts";

/** One entry of CISA's Known Exploited Vulnerabilities (KEV) catalogue, as far as it is used here. */
export type Vuln = {
  id: string;
  /** Vendor and product, without repeating the vendor. */
  title: string;
  /** What kind of flaw it is, e.g. "OS Command Injection". */
  kind: string;
  /** Dates are YYYY-MM-DD, which also sort as text. */
  added: string;
  due: string;
  ransomware: boolean;
};

type KevRecord = {
  cveID?: string;
  vendorProject?: string;
  product?: string;
  vulnerabilityName?: string;
  dateAdded?: string;
  dueDate?: string;
  knownRansomwareCampaignUse?: string;
};

/**
 * CISA's own mirror of the catalogue. Unlike cisa.gov it answered range requests when checked, and
 * that matters: the file is about 2 MB, newest entries first, and the app's heap is 128 KiB.
 */
const FEED = "https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json";
/** About 27 entries. The most CISA had added on one day when this was written, in 2025-26, was 22. */
const RANGE_BYTES = 48 * 1024;
export const MAX_VULNS = 30;

const TIMEOUT_MS = 30000;
const KEY = '"cveID"';
/** Far above a real record (about 2.5 KB): text this long without one is not the expected format. */
const MAX_PENDING = 16384;
const DECODE_BLOCK = 256;
const MAX_TEXT = 100;

/** The feed is plain ASCII, with everything else escaped. */
function decode(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += DECODE_BLOCK) {
    text += String.fromCharCode.apply(null, bytes.subarray(i, i + DECODE_BLOCK) as unknown as number[]);
  }
  return text;
}

/**
 * Splits the response into records as it arrives, so that only one is in memory as an object.
 * The last record is held back until the next one begins: a partial download ends in the middle of one.
 */
export class RecordSplitter {
  private pending = "";
  private started = false;
  private readonly onRecord: (json: string) => void;

  constructor(onRecord: (json: string) => void) {
    this.onRecord = onRecord;
  }

  push(text: string) {
    this.pending += text;
    for (;;) {
      // A quote inside a value is escaped, so this only matches the key itself.
      const next = this.pending.indexOf(KEY, this.started ? KEY.length + 1 : 0);
      if (next < 0) break;
      if (this.started) {
        const end = this.pending.lastIndexOf("}", next);
        this.onRecord(`{${this.pending.slice(0, end + 1)}`);
      }
      // Kept from the key onwards; the brace before it is put back above.
      this.pending = this.pending.slice(next);
      this.started = true;
    }
    if (this.pending.length > MAX_PENDING) throw new Error("unexpected response");
  }
}

function makeTitle(vendor: string, product: string): string {
  return product.toLowerCase().startsWith(vendor.toLowerCase()) ? product : `${vendor} ${product}`.trim();
}

/** The catalogue's name is "<vendor> <product> <kind> Vulnerability", with some variation in the first part. */
function makeKind(name: string, vendor: string, product: string): string {
  let kind = name;
  for (const part of [vendor, product]) {
    if (part && kind.toLowerCase().startsWith(`${part.toLowerCase()} `)) kind = kind.slice(part.length + 1);
  }
  return kind.replace(/\s+Vulnerability$/i, "");
}

export function toVuln(record: KevRecord): Vuln | undefined {
  const { cveID, dateAdded } = record;
  if (!cveID || !dateAdded || !/^\d{4}-\d\d-\d\d$/.test(dateAdded)) return undefined;
  const vendor = record.vendorProject?.trim() ?? "";
  const product = record.product?.trim() ?? "";
  return {
    id: cveID,
    title: makeTitle(vendor, product).slice(0, MAX_TEXT),
    kind: makeKind(record.vulnerabilityName?.trim() ?? "", vendor, product).slice(0, MAX_TEXT),
    added: dateAdded,
    due: record.dueDate ?? "",
    ransomware: record.knownRansomwareCampaignUse === "Known",
  };
}

/** The latest entries, newest first. */
export function fetchLatest(): Promise<Vuln[]> {
  return withTimeout(TIMEOUT_MS, async (expired) => {
    const res = await fetch(FEED, { headers: { Range: `bytes=0-${RANGE_BYTES - 1}` } });
    if (!res.body) throw new Error(`feed: HTTP ${res.status}`);

    const reader = res.body.getReader();
    const vulns: Vuln[] = [];
    try {
      // 200 would be the whole 2 MB file.
      if (res.status !== 206) throw new Error(`feed: HTTP ${res.status}`);
      const splitter = new RecordSplitter((json) => {
        const vuln = toVuln(JSON.parse(json) as KevRecord);
        if (vuln && vulns.length < MAX_VULNS) vulns.push(vuln);
      });
      for (;;) {
        const { done, value } = await reader.read();
        if (expired()) throw new Error("timed out");
        if (done) break;
        splitter.push(decode(value));
      }
      if (vulns.length === 0) throw new Error("feed: no entries");
    } catch (err) {
      reader.cancel().catch(() => {});
      throw err;
    }
    return vulns;
  });
}
