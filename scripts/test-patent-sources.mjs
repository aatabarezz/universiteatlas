import assert from "node:assert/strict";
import test from "node:test";
import { patentRecords } from "../worker/patents.mjs";

const institution = { name: "Example Research University", countryCode: "TR" };
const noOps = { status: "not-configured", records: [] };
const noOdp = { status: "not_configured", records: [] };
const href = office => ({ EP: "https://register.epo.org/", US: "https://data.uspto.gov/", TR: "https://www.turkpatent.gov.tr/" })[office];
const grant = (id, office, familyId, date = "2023-05-17") => ({ id, office, familyId, date, url: href(office) });
const index = records => ({ records, applicants: { "example research university": records.map((_, position) => position) } });
const live = (ops, odp) => ({ ops: Promise.resolve(ops), odp: Promise.resolve(odp) });

test("uses one DOCDB family across offices and years, without counting unknown or conflicting families", async () => {
  const archive = index([
    grant("US12345678B2", "US", "DOCDB:41"),
    grant("EP1234567B1", "EP", "DOCDB:9"),
    grant("EP9876543B1", "EP", "DOCDB:12", "2020-03-12"),
  ]);
  const ops = {
    status: "verified-partial",
    coveredOffices: ["EP", "TR", "US"],
    officeResults: { EP: {status: "capped"}, TR: {status: "searched"}, US: {status: "searched"} },
    records: [
      grant("TR202312345B", "TR", "DOCDB:41", "2025-10-10"),
      grant("EP1234567B1", "EP", "DOCDB:10"),
      grant("EP7654321B1", "EP", "DOCDB:11"),
    ],
  };
  const odp = { status: "partial", records: [grant("US12345678", "US", null), grant("US12348765", "US", null)] };
  const output = await patentRecords(institution, archive, live(ops, odp));
  assert.equal(output.count, 2);
  assert.equal(output.documentCount, 5);
  assert.deepEqual(output.years, [2023, 2025]);
  assert.deepEqual(output.coverage.find(row => row.office === "US").via, ["DOCDB", "ODP"]);
  assert.equal(output.coverage.find(row => row.office === "EP").status, "partial");
  assert.equal(output.complete, false);
  assert.deepEqual(output.records.map(row => row.id), ["US12345678B2", "EP1234567B1"]);
  assert.equal(JSON.stringify(output).includes("TR202312345"), false);
});

test("keeps a usable US result when OPS is unavailable", async () => {
  const output = await patentRecords(institution, index([]), {
    ops: Promise.reject(new Error("mock upstream failure")),
    odp: Promise.resolve({ status: "partial", records: [grant("US12345678", "US", null)] })
  });
  assert.equal(output.documentCount, 1);
  assert.equal(output.count, null);
  assert.equal(output.coverage.find(row => row.office === "US").status, "partial");
  assert.equal(output.coverage.find(row => row.office === "TR").status, "unavailable");
});

test("keeps archive coverage visible when credentials are missing, without reporting zero families", async () => {
  const output = await patentRecords(institution, index([]), live(noOps, noOdp));
  assert.equal(output.count, null);
  assert.equal(output.documentCount, 0);
  assert.equal(output.complete, false);
  assert.ok(output.coverage.every(entry => entry.status === "not_configured"));
});
