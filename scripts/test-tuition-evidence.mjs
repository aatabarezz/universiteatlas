import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { attachTuitionEvidence } from "../dist/fee-data.mjs";
import { exportTables } from "../dist/excel.mjs";

const release = path => JSON.parse(readFileSync(new URL(`../dist/${path}`, import.meta.url), "utf-8"));
const { rows } = release("fees.json");
const { records } = release("tuition-provenance.json");
const ranking = release("calculator/ranking-snapshot.json");
const localCategory = "Türkiye · yerel YKS";
const medicalCategory = "Tıp ve diş hekimliği";

test("binds source records by observation, preserving each chart value", () => {
  const enriched = attachTuitionEvidence(rows, records);
  assert.deepEqual(enriched.map(row => row.slice(0, 5)), rows.map(row => row.slice(0, 5)));
  assert.ok(enriched.every(row => /^https?:\/\//u.test(row[5].tuition.sourceUrl)));
  assert.ok(enriched.every(row => row[5].tuition.academicYear && Number.isFinite(row[5].tuition.amount) &&
    Number.isFinite(row[5].tuition.fxUsdPerUnit)));
  assert.ok(enriched.every(row => ["direct", "prior-university"].includes(row[5].entryRoute)));
  assert.throws(() => attachTuitionEvidence([rows[1], rows[0]], records.slice(0, 2)), /eşleşmiyor/u);
});

test("exports the same estimate, tuition proof and same-route peer count", () => {
  const enriched = attachTuitionEvidence(rows, records);
  const originalRanks = new Map(enriched.map(row => [row[5].school, row[0]]));
  const inView = enriched.filter(row => row[2] === medicalCategory || row[4]?.includes("medicine"))
    .map(row => [row[0] ?? ranking.estimates[row[5].school].rank, ...row.slice(1)]);
  const book = exportTables({
    rows: inView, originalRanks, ranking, rankReferences: ranking.rankReferences,
    areas: [{ id: "medicine", name: "Hekimlik", category: medicalCategory }],
    axisMode: "qs-rubric", scope: "all", localCategory, medicalCategory, showTurkey: true
  });
  const school = "İstanbul Nişantaşı Üniversitesi";
  const quote = book.programRows.find(row => row[0] === school);
  assert.equal(quote[3], ranking.estimates[school].rank);
  assert.equal(quote[10], 3_740_000);
  assert.equal(quote[17], "Liseden giriş");
  assert.ok(quote[21] > 0);
  assert.match(quote[24], /osym\.gov\.tr/u);
  assert.match(book.view, new RegExp(ranking.version, "u"));
});
