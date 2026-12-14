import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findAwardAffiliations } from "../dist/calculator/award-affiliations.mjs";

const source = JSON.parse(readFileSync(new URL("../dist/calculator/award-affiliations.json", import.meta.url), "utf8"));

test("matches a confirmed ROR or a unique exact name and country", () => {
  const byRor = findAwardAffiliations({ externalIds: { ror: "https://ror.org/052gg0110" } }, source);
  assert.deepEqual(byRor.map(record => record.person), ["James Maynard", "Peter Ratcliffe"]);
  assert.equal(findAwardAffiliations({ name: "UCL", country: "United Kingdom" }, source)[0].person, "John O’Keefe");
  assert.equal(findAwardAffiliations({ name: "UCL", country: "Belgium" }, source).length, 0);
  assert.equal(findAwardAffiliations({ name: "UCL", country: "United Kingdom", ror: "012a77v79" }, source)[0].person, "Anne L’Huillier");
  assert.deepEqual(findAwardAffiliations({ name: "Delft University of Technology", ror: "02e2c7k09" }, source), []);
});

test("requires a unique institution and counts each person once", () => {
  const [record] = source.institutions;
  const duplicatePerson = { ...record.awards[0], person: record.awards[0].person.toUpperCase() };
  const snapshot = { institutions: [{ ...record, awards: [...record.awards, duplicatePerson] }] };
  assert.equal(findAwardAffiliations({ ror: record.ror }, snapshot).length, record.awards.length);
  snapshot.institutions.push(record);
  assert.deepEqual(findAwardAffiliations({ ror: record.ror }, snapshot), []);
});

test("keeps two public sources for every positive award record", () => {
  assert.match(source.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
  for (const institution of source.institutions) {
    assert.match(institution.ror, /^0[a-z0-9]{8}$/);
    for (const award of institution.awards) {
      assert.equal(new URL(award.affiliationUrl).protocol, "https:");
      const prizeUrl = new URL(award.prizeUrl);
      assert.equal(prizeUrl.protocol, "https:");
      assert.ok(["www.mathunion.org", "www.nobelprize.org"].includes(prizeUrl.hostname));
      assert.ok(Number.isSafeInteger(award.year));
      assert.ok(award.year <= Number(source.checkedAt.slice(0, 4)));
    }
  }
});
