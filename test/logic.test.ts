import assert from "node:assert/strict";
import { test } from "node:test";
import { RecordSplitter, toVuln, type Vuln } from "../src/feed.ts";
import { isNew, isWatched, parseSeen, seenFrom } from "../src/seen.ts";
import { parseSettings } from "../src/settings.ts";

function split(text: string, size: number) {
  const records: unknown[] = [];
  const splitter = new RecordSplitter((json) => records.push(JSON.parse(json)));
  for (let i = 0; i < text.length; i += size) splitter.push(text.slice(i, i + size));
  return records;
}

const vuln = (id: string, added: string, title = "Acme Router") => ({ id, added, title }) as Vuln;

test("records split the same whatever the chunk size and whitespace, without the last", () => {
  const list = [
    { cveID: "CVE-1", shortDescription: 'braces } ] , { and "cveID" quoted', cwes: ["CWE-1"] },
    { cveID: "CVE-2", cwes: [] },
    { cveID: "CVE-3", notes: "x" },
  ];
  const feed = { title: "KEV", count: 3, vulnerabilities: list };
  for (const text of [JSON.stringify(feed), JSON.stringify(feed, null, 4)]) {
    for (const size of [1, 7, 64, 9999]) assert.deepEqual(split(text, size), list.slice(0, 2));
  }
});

test("a partial download gives the whole records only", () => {
  const list = Array.from({ length: 5 }, (_, i) => ({ cveID: `CVE-${i}`, product: "p".repeat(50) }));
  const text = JSON.stringify({ vulnerabilities: list }, null, 4);
  for (let end = 0; end < text.length; end += 11) {
    const got = split(text.slice(0, end), 16);
    assert.deepEqual(got, list.slice(0, got.length));
  }
});

test("a foreign response is rejected before it fills the heap", () => {
  assert.throws(() => split("<html>".repeat(5000), 1000));
});

test("titles and kinds do not repeat the vendor", () => {
  const record = { cveID: "CVE-2026-1", dateAdded: "2026-12-30", dueDate: "2027-01-02" };
  const trellix = toVuln({
    ...record,
    vendorProject: "Trellix",
    product: "Trellix HX Console",
    vulnerabilityName: "Trellix HX Console Server-Side Request Forgery Vulnerability",
  });
  assert.equal(trellix?.title, "Trellix HX Console");
  const broadcom = toVuln({
    ...record,
    vendorProject: "Broadcom",
    product: "VMware vCenter",
    vulnerabilityName: "Broadcom VMware vCenter OS Command Injection Vulnerability",
    knownRansomwareCampaignUse: "Known",
  });
  assert.equal(broadcom?.title, "Broadcom VMware vCenter");
  assert.equal(broadcom?.kind, "OS Command Injection");
  assert.equal(broadcom?.ransomware, true);
  assert.equal(toVuln({ cveID: "CVE-1" }), undefined);
});

test("only entries added since the last look are new", () => {
  const before = [vuln("B", "2026-12-30"), vuln("A", "2026-12-30"), vuln("Z", "2026-12-29")];
  const seen = seenFrom(before);
  assert.deepEqual(seen, { date: "2026-12-30", ids: ["B", "A"] });
  for (const old of before) assert.equal(isNew(old, seen), false);
  assert.equal(isNew(vuln("C", "2026-12-30"), seen), true);
  assert.equal(isNew(vuln("D", "2027-01-02"), seen), true);
  // An older entry that moves up when another is withdrawn is not news.
  assert.equal(isNew(vuln("Y", "2026-12-28"), seen), false);
});

test("the watch list matches vendor or product, in any case", () => {
  const { watch } = parseSettings({ watch: " Fortinet, ROUTER ,," });
  assert.deepEqual(watch, ["fortinet", "router"]);
  assert.equal(isWatched(vuln("A", ""), watch), true);
  assert.equal(isWatched(vuln("A", "", "Apple iOS"), watch), false);
  assert.equal(isWatched(vuln("A", "", "Apple iOS"), parseSettings({}).watch), true);
});

test("damaged storage starts afresh", () => {
  assert.equal(parseSeen(null), undefined);
  assert.equal(parseSeen("{"), undefined);
  assert.equal(parseSeen('{"date":1}'), undefined);
  assert.deepEqual(parseSeen('{"date":"2026-12-30","ids":["A"]}'), { date: "2026-12-30", ids: ["A"] });
});
