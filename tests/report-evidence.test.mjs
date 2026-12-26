import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  summarizeAnswers,
  sourceFrequency,
  compareAvailability,
  createPromptBrief,
} from "../src/reportAnalytics.js";
const read = (name) =>
  JSON.parse(readFileSync("public/research/" + name, "utf8"));
const archive = JSON.parse(readFileSync("private/geo-ai-pilot-v1-chatgpt.json", "utf8"));
const before = read("axiom-technical-baseline-2026-11-15.json");
const after = read("axiom-technical-followup-2026-11-15.json");
test("real report metrics match the archived observations, with branded queries separate", () => {
  const u = summarizeAnswers(archive.observations, "unbranded");
  const b = summarizeAnswers(archive.observations, "branded");
  assert.deepEqual(
    [u.answered, u.mentions, u.citations, u.mentionRate],
    [10, 0, 0, 0],
  );
  assert.deepEqual(
    [b.answered, b.mentions, b.citations, b.mentionRate],
    [2, 2, 2, 100],
  );
});
test("failed observations are excluded, empty groups do not produce 0 percent", () => {
  const m = summarizeAnswers(
    [{ queryType: "unbranded", status: "error", brandMention: false }],
    "unbranded",
  );
  assert.equal(m.answered, 0);
  assert.equal(m.excluded, 1);
  assert.equal(m.mentionRate, null);
});
test("source frequency counts distinct answer appearances and rejects unsafe protocols", () => {
  const o = {
    queryType: "unbranded",
    status: "answered",
    displayedSources: [
      { url: "https://www.example.com/a" },
      { url: "https://example.com/b" },
      { url: "javascript:alert(1)" },
    ],
  };
  assert.deepEqual(sourceFrequency([o, o, { ...o, status: "error" }]), [
    { host: "example.com", answers: 2 },
  ]);
});
test("technical before/after compares identical URL sets and confirms six recoveries", () => {
  const rows = compareAvailability(before, after);
  assert.equal(rows.length, 17);
  assert.equal(rows.filter((r) => r.recovered).length, 6);
  assert.equal(rows.filter((r) => r.before === 200).length, 11);
  assert.equal(rows.filter((r) => r.after === 200).length, 17);
  assert.throws(() =>
    compareAvailability(before, { results: after.results.slice(1) }),
  );
});
test("brief builder produces five unbranded questions and one brand accuracy question", () => {
  const p = createPromptBrief({
    brand: "Example Brand",
    niche: "CRM",
    region: "Москва",
    audience: "b2b",
  });
  assert.equal(p.length, 6);
  assert.equal(p.filter((q) => q.type === "unbranded").length, 5);
  assert.ok(p.slice(0, 5).every((q) => !q.text.includes("Example Brand")));
  assert.match(p[5].text, /Example Brand/);
  assert.match(p[0].text, /Москва/);
});
test("blank and long brief fields are bounded, source archive text remains unmodified", () => {
  const p = createPromptBrief({
    brand: " ",
    niche: "a".repeat(500),
    region: "",
    audience: "local",
  });
  assert.match(p[0].text, /клиента локального бизнеса/);
  assert.match(p[0].text, /Россия/);
  assert.ok(!p[0].text.includes("a".repeat(101)));
  assert.match(p[5].text, /ваш бренд/);
});

test("report PDFs are served with PDF content type and actual PDF bytes", async () => {
  const { default: app } = await import("../worker/index.js");
  for (const name of ["visibility", "technical"]) {
    const r = await app.fetch(
      new Request(`https://site.test/reports/axiom-${name}-report.pdf`),
      {},
      { waitUntil() {} },
    );
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("Content-Type"), "application/pdf");
    assert.equal(
      new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)),
      "%PDF-",
    );
  }
});
test("direct technical report links receive matching pre-rendered content", async () => {
  const { default: app } = await import("../worker/index.js");
  const r = await app.fetch(
    new Request("https://site.test/report?view=technical"),
    {},
    { waitUntil() {} },
  );
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /class="technical-stage"/);
  assert.doesNotMatch(html, /class="report-counts"/);
});
