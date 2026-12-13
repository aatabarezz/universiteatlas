import assert from "node:assert/strict";
import test from "node:test";
import { createRankingHistory, historyNameKeys, parseHistoryRank } from "../worker/ranking-history.mjs";

const years = [2027, 2026, 2025, 2024];
const sources = {
  QS: Object.fromEntries(years.map(year => [year, `https://www.topuniversities.com/world-university-rankings/${year}`])),
  THE: Object.fromEntries(years.map(year => [year, `https://www.timeshighereducation.com/world-university-rankings/${year}/world-ranking`]))
};
const lookup = createRankingHistory({
  years, sources, providers: {
    QS: [{ country: "turkiye", names: historyNameKeys(["Örnek Üniversitesi"]), slugs: ["ornek-universitesi"],
      labels: [null, "=299", "501-600", null] }],
    THE: [
      { country: "turkiye", names: historyNameKeys(["Example University", "Örnek Üniversitesi"]), slugs: ["example-university"],
        labels: ["801–1000", "Reporter", "1501+", null] },
      { country: "united states", names: historyNameKeys(["Example University"]), slugs: ["example-university-usa"],
        labels: ["1", null, null, null] },
      { country: "united states", names: historyNameKeys(["Second Example University", "Example University"]), slugs: ["second-example-university"],
        labels: ["2", null, null, null] }
    ]
  }
});

test("returns historical QS, THE bands, open bounds, and Reporter status in separate editions", () => {
  const found = lookup({ name: "Örnek Üniversitesi", country: "Turkey" });
  assert.deepEqual(found, { years, sources, observations: [
    { provider: "QS", year: 2026, label: "=299", low: 299, high: 299, url: sources.QS[2026] },
    { provider: "QS", year: 2025, label: "501-600", low: 501, high: 600, url: sources.QS[2025] },
    { provider: "THE", year: 2027, label: "801–1000", low: 801, high: 1000, url: sources.THE[2027] },
    { provider: "THE", year: 2026, label: "Reporter", low: null, high: null, url: sources.THE[2026] },
    { provider: "THE", year: 2025, label: "1501+", low: 1501, high: null, url: sources.THE[2025] }
  ] });
});

test("requires country and unique exact identity unless a verified provider profile selects the match", () => {
  const name = "Example University";
  assert.deepEqual(lookup({ name }).observations, []);
  assert.deepEqual(lookup({ name, country: "United States" }).observations, []);
  assert.deepEqual(lookup({ name: "Example University London", country: "Türkiye" }).observations, []);
  assert.equal(lookup({ name, country: "United States", rankingProfiles: { THE: "second-example-university" } }).observations[0].label, "2");
  assert.equal(lookup({ name, country: "Türkiye", rankingProfiles: { THE: "second-example-university" } }).observations[0].label, "801–1000");
});

test("recognizes university names with a trailing abbreviation and rejects reversed or invalid bands", () => {
  assert.deepEqual(historyNameKeys(["Örnek Üniversitesi (ÖÜ)"]), ["ornek universite ou", "ornek universite"]);
  assert.deepEqual(historyNameKeys(["Örnek Üniversitesi (Ankara)"]), ["ornek universite ankara"]);
  assert.equal(parseHistoryRank("1000–801"), null);
  assert.equal(parseHistoryRank("0"), null);
  assert.equal(parseHistoryRank("Unranked"), null);
});
