import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { rankAt, supportedInterval } from "../dist/ranking-data.mjs";

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const [snapshot, fees] = await Promise.all([read("../dist/calculator/ranking-snapshot.json"), read("../dist/fees.json")]);

test("the shared estimates reproduce all Turkish comparison positions", () => {
  const comparable = new Set(fees.rows.filter(row => row[2].startsWith("Türkiye")).map(row => row[5].school));
  assert.deepEqual(new Set(Object.keys(snapshot.estimates)), comparable);
  for (const estimate of Object.values(snapshot.estimates)) {
    const [min, max] = supportedInterval(snapshot.model, estimate.the.position);
    const score = Math.min(Math.max(estimate.score, min), max);
    const prediction = rankAt(snapshot.model, estimate.the.position, score, true);
    const round = snapshot.model.displayIncrement;
    assert.equal(Math.max(1, Math.round(prediction / round) * round), estimate.rank);
    assert.ok(Math.abs(prediction - estimate.rawRank) <= .001);
  }
});

test("grouped validation distinguishes current coverage and exact ranks", () => {
  assert.equal(snapshot.validation.currentEvidencePeriodValidated, false);
  assert.deepEqual(snapshot.dataPeriod, {articles:[2021, 2024], patents:[2025, 2025]});
  for (const testRun of [snapshot.validation.countryHoldout, snapshot.validation.schoolHoldout, snapshot.validation.turkeyHoldout]) {
    assert.equal(testRun.rubric.count, testRun.theOnly.count);
    assert.equal(testRun.rubric.count, testRun.folds.reduce((count, fold) => count + fold.test, 0));
    assert.equal(testRun.rubric.exactCount + testRun.rubric.bandCount, testRun.rubric.count);
  }
  const heldCountries = snapshot.validation.countryHoldout.folds.flatMap(fold => fold.heldCountries);
  assert.equal(new Set(heldCountries).size, heldCountries.length);
});

test("adjusted band positions stay in their respective official bands", () => {
  for (const [name, [position, min, max]] of Object.entries(snapshot.bandPositions)) {
    assert.ok(position >= min && position <= max, name);
  }
});
