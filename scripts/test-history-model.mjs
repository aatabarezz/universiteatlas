import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { historyForecast, historyPoint, overallHistory, parseHistoryRank } from "../dist/calculator/history-model.mjs";
import { fitHistoryModel } from "./fit-history-model.mjs";

const model = JSON.parse(await readFile(new URL("../dist/calculator/history-model.json", import.meta.url), "utf8"));
const rank = (provider, year, label, extra = {}) => ({ provider, year, ...parseHistoryRank(label), ...extra });

test("overall ranks accept ties and numeric bands and preserve an open upper endpoint", () => {
  assert.deepEqual(parseHistoryRank("#=41"), { low: 41, high: 41 });
  assert.deepEqual(parseHistoryRank("1,001–1,200"), { low: 1001, high: 1200 });
  assert.deepEqual(parseHistoryRank("1501+"), { low: 1501, high: null });
  for (const invalid of ["Reporter", "Asia #201", "Engineering 101–150", "0", "+50", "1,20", "1400–1200", "", null]) {
    assert.equal(parseHistoryRank(invalid), null, invalid);
  }
});

test("scope and provider stay independent and duplicated contradictory editions are excluded", () => {
  const observations = [
    rank("QS", 2027, "150", { scope: "regional" }),
    rank("THE", 2027, "700", { scope: "subject" }),
    rank("QS", 2026, "Reporter"),
    rank("QS", 2025, "601–800"),
    rank("QS", 2025, "702"),
    rank("QS", 2024, "801–1000"),
    rank("QS", 2024, "801–1000"),
    rank("THE", 2026, "1001–1200"),
    rank("QS", 2028, "90")
  ];
  assert.deepEqual(overallHistory(observations, "QS").map(row => row.year), [2028, 2024]);
  const qs = historyForecast(observations, model);
  assert.equal(qs.point, 901);
  assert.equal(qs.basisYear, 2024);
  const the = historyForecast(observations, model, { provider: "THE" });
  assert.equal(the.point, 1101);
  assert.equal(the.basisYear, 2026);
  assert.equal(historyForecast([...observations, rank("QS", 2027, "900")], model), null);
  assert.equal(historyForecast([...observations, rank("QS", 2027, "1401+")], model), null);
});

test("stale archives and open-ended placements are returned as evidence without a numerical projection", () => {
  const fallback = historyForecast([rank("THE", 2024, "801–1000")], model, { provider: "THE" });
  assert.equal(fallback.reason, "unvalidated-horizon");
  assert.equal(fallback.point, null);
  assert.equal(fallback.low, null);
  assert.equal(fallback.high, null);
  const openEnded = historyForecast([rank("QS", 2026, "1401+"), rank("QS", 2025, "1201–1400")], model);
  assert.equal(openEnded.reason, "open-ended-basis");
  assert.equal(openEnded.point, null);
  assert.deepEqual([openEnded.basis.low, openEnded.basis.high], [1401, null]);
  assert.equal(historyForecast([rank("QS", 2027, "Reporter")], model), null);
});

test("older supported projections can extend beyond the current listing endpoint", () => {
  const forecast = historyForecast([rank("QS", 2025, "1201–1400")], model);
  assert.equal(forecast.point, 1301);
  assert.ok(forecast.low < forecast.point);
  assert.ok(forecast.high > 1400);
  assert.equal(forecast.validation.testYear, 2027);
  assert.equal(forecast.validation.validation.selected.exactCount, 686);
});

test("trend shrinks and uses the median yearly change across up to four dated observations", () => {
  const recent = [rank("QS", 2026, 300), rank("QS", 2025, 280), rank("QS", 2024, 260), rank("QS", 2023, 1200)];
  assert.equal(historyPoint(recent, 2, "last"), 300);
  assert.equal(historyPoint(recent, 2, "trend"), 320);
});

test("2027 outcomes affect reported validation but never forecast selection or interval calibration", () => {
  const archive = shift => ({ years: Object.fromEntries([2022, 2023, 2024, 2025, 2026, 2027].map(year => [year,
    Array.from({ length: 75 }, (_, id) => ({ id: `stable-${id}`, slug: `renamed-${year}-${id}`, label: 301 + id * 2 + (year - 2022) * 20 + (year === 2027 ? shift : 0) }))
  ])) });
  const original = fitHistoryModel({ QS: [archive(0)] }).providers.QS.horizons[1];
  const altered = fitHistoryModel({ QS: [archive(300)] }).providers.QS.horizons[1];
  assert.equal(original.method, "trend");
  assert.equal(original.method, altered.method);
  assert.equal(original.relativeRadius, altered.relativeRadius);
  assert.deepEqual(original.tuning, altered.tuning);
  assert.equal(original.validation.selected.count, 75);
  assert.ok(original.validation.selected.exactRankMAE < altered.validation.selected.exactRankMAE);
});

test("published diagnostics keep training, calibration and test editions separate", () => {
  for (const provider of Object.values(model.providers)) {
    for (const result of Object.values(provider.horizons)) {
      assert.ok(result.tuning.outcomeYears.every(year => year < result.calibrationYear));
      assert.ok(result.calibrationYear < result.testYear);
      const selected = result.validation.selected;
      assert.equal(selected.count, selected.exactCount + selected.bandCount);
      assert.equal(result.eligibleTestCount, selected.count + result.openEndedOutcomeCount + result.missingOutcomeCount);
      if (result.supported) {
        assert.ok(result.calibrationCount >= model.minimumSample);
        assert.ok(selected.fullBandCoverage >= 0 && selected.fullBandCoverage <= 1);
      }
    }
  }
});
