import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findLeidenCitations } from "../dist/calculator/leiden-citations.mjs";

const snapshot = JSON.parse(readFileSync(new URL("../dist/calculator/leiden-citations.json", import.meta.url), "utf-8"));

test("joins the official Open Edition by ROR or exact country and institutional name", () => {
  const evidence = {
    rate: .137, publications: 18_727, fractionalPublications: 8_788,
    url: "https://open.leidenranking.com/ranking/2026/university/482"
  };
  assert.deepEqual(findLeidenCitations({ externalIds: { ror: "https://ror.org/02e2c7k09" } }, snapshot), evidence);
  assert.deepEqual(findLeidenCitations({ name: "Delft University of Technology", country: "NL" }, snapshot), evidence);
  assert.deepEqual(findLeidenCitations({ name: "TU Delft", aliases: ["Delft University of Technology"], country: "The Netherlands" }, snapshot), evidence);
  assert.equal(findLeidenCitations({ name: "Delft University of Technology", country: "Belgium" }, snapshot), null);
  assert.equal(findLeidenCitations({ name: "Delft University of Technology", country: "NL", ror: "012345678" }, snapshot), null);
});

test("does not infer results from ambiguous names or contradictory supplied aliases", () => {
  const sample = {
    edition: 2026, period: "2021–2024", rows: [
      [1, "Same University", "Netherlands", "000000001", 400, 200, .1],
      [2, "Same University", "Netherlands", "000000002", 400, 200, .2],
      [3, "Independent University", "Netherlands", null, 100, 50, .3],
    ]
  };
  assert.equal(findLeidenCitations({ name: "Same University", country: "Netherlands" }, sample), null);
  assert.equal(findLeidenCitations({ name: "Same University", country: "Netherlands", ror: "000000002" }, sample)?.rate, .2);
  assert.equal(findLeidenCitations({ name: "Independent University", aliases: ["Same University"], country: "Netherlands" }, sample), null);
  assert.equal(findLeidenCitations({ name: "Independent University", country: "Netherlands" }, sample)?.rate, .3);
});
