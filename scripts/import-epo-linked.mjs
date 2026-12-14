import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { epoLinkedLicense, epoLinkedSource, fetchEpoLinkedGrants, rorIdPattern, verifiedApplicant } from "./epo-linked.mjs";

const [input, extra] = process.argv.slice(2);
const id = input?.replace(/^https:\/\/ror\.org\//, "");
if (extra || !rorIdPattern.test(id ?? "")) throw new Error("Usage: node scripts/import-epo-linked.mjs <ROR ID>");

// EPO permits occasional reference queries. Repeated bulk imports should use its bulk download.
const ror = await fetch(`https://api.ror.org/v2/organizations/${id}`, {
  signal: AbortSignal.timeout(10000), redirect: "error"
});
if (!ror.ok) throw new Error(`ROR HTTP ${ror.status}`);
const identity = verifiedApplicant(await ror.json(), id);
const result = await fetchEpoLinkedGrants(identity);

const path = fileURLToPath(new URL("../worker/epo-linked-index.json", import.meta.url));
const snapshot = { source: epoLinkedSource, license: epoLinkedLicense, fromYear: 2021, throughYear: 2025, institutions: {} };
try {
  const previous = JSON.parse(readFileSync(path, "utf8"));
  if (previous.source !== snapshot.source || previous.license !== snapshot.license ||
      previous.fromYear !== snapshot.fromYear || previous.throughYear !== snapshot.throughYear ||
      !previous.institutions || Array.isArray(previous.institutions)) throw new TypeError("Invalid existing EPO snapshot.");
  snapshot.institutions = previous.institutions;
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const rorUrl = `https://ror.org/${id}`;
const { name, countryCode } = identity;
snapshot.institutions[rorUrl] = { name, countryCode, ...result };
const temp = `${path}.${process.pid}.tmp`;
writeFileSync(temp, JSON.stringify(snapshot, null, 2) + "\n");
renameSync(temp, path);
const count = new Set(result.records.map(row => row.familyId).filter(Boolean)).size;
console.log(`${name} · ${result.records.length} EP B1 · ${count} DOCDB families (${snapshot.fromYear}–${snapshot.throughYear})`);
