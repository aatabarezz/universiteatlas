import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const mime = {
  ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".png": "image/png", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
};
const assets = {};
for (const entry of readdirSync(dist, { withFileTypes: true, recursive: true })) {
  if (!entry.isFile()) continue;
  const filename = join(entry.parentPath, entry.name);
  const route = relative(dist, filename).split("\\").join("/");
  const type = mime[extname(filename)];
  if (!type || route.startsWith("server/") || route.startsWith(".")) continue;
  const binary = !type.includes("charset");
  assets[`/${route}`] = [type, readFileSync(filename, binary ? "base64" : "utf8"), binary];
}
const directory = JSON.parse(assets["/calculator/institutions.json"][1]);
const publicationArchive = JSON.parse(assets["/calculator/articles.json"][1]);
const identities = Object.fromEntries(directory.schools.map(({id, name, country, domain, aliases, geography, externalIds, the, qs}) =>
  [id, {
    name, country, domain, aliases, countryCode: geography?.countryCode, state: geography?.region, ror: externalIds?.ror,
    openalex: externalIds?.openalex?.match(/(?:^|\/)(I\d+)$/)?.[1] ?? publicationArchive[id]?.[1],
    rankingProfiles: {
      THE: the?.url?.match(/^https:\/\/www\.timeshighereducation\.com\/world-university-rankings\/([a-z\d-]+)\/?$/i)?.[1],
      QS: qs?.url?.match(/^https:\/\/www\.topuniversities\.com\/universities\/([a-z\d-]+)\/?$/i)?.[1]
    }
  }]));
const historyPath = join(root, "worker/ranking-history-index.json");
const historyArchive = existsSync(historyPath) ? readFileSync(historyPath, "utf8") : "null";
const epoPath = join(root, "worker/epo-linked-index.json");
const epoIndex = existsSync(epoPath) ? readFileSync(epoPath, "utf8") : "null";
const campusSeedPath = join(root, "worker/campus-seeds.json");
const campusSeeds = existsSync(campusSeedPath) ? readFileSync(campusSeedPath, "utf8") : "{}";

function moduleSource(filename, method) {
  const source = readFileSync(join(root, "worker", filename), "utf8")
    .replace(/^export\s+(?=(async\s+)?function\s)/gm, "");
  return `const ${method} = (() => {\n${source}\nreturn ${method};\n})();\n`;
}

const output = join(dist, "server/index.js");
const source = `const assets = ${JSON.stringify(assets)};\nconst identities = ${JSON.stringify(identities)};\n`
  + `const grantIndex = ${readFileSync(join(root, "worker/grant-index.json"), "utf8")};\n`
  + `const epoLinkedIndex = ${epoIndex};\n`
  + `const campusSeedIndex = ${campusSeeds};\n`
  + moduleSource("campus.mjs", "campusSources") + moduleSource("patents.mjs", "patentRecords")
  + moduleSource("ops-provider.mjs", "queryOps") + moduleSource("odp-provider.mjs", "queryOdp")
  + moduleSource("openalex.mjs", "queryOpenAlexArticles")
  + moduleSource("ror-identity.mjs", "resolveRorProfile")
  + moduleSource("ranking-history.mjs", "createRankingHistory")
  + `const rankingHistoryArchive = ${historyArchive};\n`
  + "const lookupRankingHistory = rankingHistoryArchive && createRankingHistory(rankingHistoryArchive);\n"
  + readFileSync(join(root, "worker/index.mjs"), "utf8");
const revision = createHash("sha256").update(source).digest("hex").slice(0, 12);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `const revision = "${revision}";\n${source}`);
