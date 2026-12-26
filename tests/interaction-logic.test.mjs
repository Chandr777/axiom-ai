import { test } from "node:test";
import assert from "node:assert/strict";
import { revealPercent, evidenceParts } from "../src/interactionLogic.js";
test("comparison position handles touch-sized and desktop layouts without invented data", () => {
  assert.equal(revealPercent(180, 20, 320), 50);
  assert.equal(revealPercent(700, 100, 1200), 50);
  assert.equal(revealPercent(-50, 20, 320), 0);
  assert.equal(revealPercent(500, 20, 320), 100);
  assert.equal(revealPercent(200, 0, 0), 50);
  assert.equal(revealPercent(NaN, 0, 300), 50);
});
test("source highlighting preserves archived answer text and only links recorded domains", () => {
  const text =
    "Axiom AI: axiom-ai.su и www.axiom-ai.su. Другой сайт — example.com.";
  const parts = evidenceParts(text, [
    { url: "https://www.axiom-ai.su/", host: "axiom-ai.su" },
  ]);
  assert.equal(parts.map((p) => p.text).join(""), text);
  assert.deepEqual(
    parts.filter((p) => p.sourceIndex !== null).map((p) => p.text),
    ["Axiom AI", "axiom-ai.su", "www.axiom-ai.su"],
  );
  assert.ok(
    parts
      .filter((p) => p.sourceIndex !== null)
      .every((p) => p.sourceIndex === 0),
  );
});
test("evidence matching rejects unsafe sources, fake suffixes and regex lookalikes", () => {
  const text = "notexample.com exampleXcom example.com";
  const parts = evidenceParts(text, [
    { url: "javascript:alert(1)" },
    { url: "https://example.com/" },
  ]);
  assert.equal(parts.map((p) => p.text).join(""), text);
  assert.deepEqual(
    parts.filter((p) => p.sourceIndex !== null),
    [{ text: "example.com", sourceIndex: 1 }],
  );
  assert.deepEqual(evidenceParts("<script>alert(1)</script>", []), [
    { text: "<script>alert(1)</script>", sourceIndex: null },
  ]);
});
