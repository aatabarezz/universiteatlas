import assert from "node:assert/strict";
import test from "node:test";
import { epoGrantQuery, parseEpoGrants, verifiedApplicant } from "./epo-linked.mjs";

const id = "012345678";
const ror = {
  id: `https://ror.org/${id}`, status: "active", types: ["education"],
  locations: [{ geonames_details: { country_code: "NL" } }],
  names: [
    { value: "Sample Technical University", types: ["ror_display"] },
    { value: 'University of "Science"', types: ["alias"] },
    { value: "STU", types: ["acronym"] }
  ]
};

function eporow(number, date, family) {
  return { number: { value: number }, date: { value: date }, family: family ? { value: family } : undefined };
}

function bindings(rows) {
  return { head: { vars: ["number", "date", "family"] }, results: { bindings: rows } };
}

test("validates a registry identity and limits original grant retrieval to exact aliases, country and years", () => {
  const profile = verifiedApplicant(ror, id);
  assert.deepEqual(profile.aliases, ["Sample Technical University", 'University of "Science"']);
  const query = epoGrantQuery(profile);
  assert.ok(query.includes(JSON.stringify('University of "Science"')));
  assert.match(query, /p:countryCode "NL"/);
  assert.match(query, /p:publicationKind_B1/);
  assert.match(query, /"2021-01-01".*"2026-01-01"/);
  assert.match(query, /LIMIT 251$/);
  assert.throws(() => verifiedApplicant({ ...ror, status: "inactive" }, id));
  assert.throws(() => verifiedApplicant(ror, "012345679"));
});

test("deduplicates grants and only assigns a family from one consistent official EPO family identifier", () => {
  const family = "http://data.epo.org/linked-data/data/simple-family/9876";
  const first = eporow("3000000", "2023-05-01", family);
  const rows = [first, first, eporow("3000001", "2025-11-01", family),
    eporow("3000002", "2025-11-01", "https://example.org/linked-data/data/simple-family/12"),
    eporow("3000003", "2024-06-01", family),
    eporow("3000003", "2024-06-01", family.replace("9876", "19876"))];
  const output = parseEpoGrants(bindings(rows));
  assert.equal(output.records.length, 4);
  assert.deepEqual(output.records.map(row => row.familyId), ["DOCDB:9876", "DOCDB:9876", undefined, undefined]);
  assert.match(output.records[0].url, /^https:\/\/data\.epo\.org\/.*\/20230501\/patents\/EP3000000NWB1\/document\.html$/);
  assert.equal(output.truncated, false);
  assert.throws(() => parseEpoGrants(bindings([eporow("3000000", "2020-05-01", family)])));
});
