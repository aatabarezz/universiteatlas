import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { historyPoint, historyRadius, overallHistory, parseHistoryRank, rankMidpoint, recentRanks } from "../dist/calculator/history-model.mjs";

const nominalCoverage = 0.8;
const minimumSample = 50;
const maximumGap = 3;

function panelFrom(archives, provider, targetYear) {
  const releases = {};
  const institutions = new Map();
  for (const archive of archives) {
    for (const [edition, rows] of Object.entries(archive.years)) {
      const year = Number(edition);
      if (!Number.isInteger(year) || year > targetYear) continue;
      const source = archive.sources?.[edition];
      const release = releases[year] ??= { source: source?.official ?? source?.url ?? null, ranked: 0, openEnded: 0 };
      for (const row of rows) {
        const rank = parseHistoryRank(row.label);
        const identity = row.id ? `id:${row.id}` : row.slug ? `slug:${row.slug}` : null;
        if (!rank || !identity || (row.scope != null && row.scope !== "overall")) continue;
        release.ranked += 1;
        release.openEnded += Number(rank.high === null);
        if (!institutions.has(identity)) institutions.set(identity, []);
        institutions.get(identity).push({ provider, year, ...rank });
      }
    }
  }
  const panel = [...institutions.values()].map(observations => overallHistory(observations, provider));
  return { releases, panel };
}

function examplesFor(panel, outcomeYear, gap) {
  const examples = [];
  let eligible = 0;
  let openEndedOutcome = 0;
  for (const observations of panel) {
    const basisYear = outcomeYear - gap;
    const prior = observations.filter(row => row.year <= basisYear);
    if (prior[0]?.year !== basisYear || prior[0].high === null) continue;
    eligible += 1;
    const outcome = observations.find(row => row.year === outcomeYear);
    if (!outcome) continue;
    if (outcome.high === null) {
      openEndedOutcome += 1;
      continue;
    }
    examples.push({ prior, gap, outcome });
  }
  return { examples, eligible, openEndedOutcome };
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function summarize(examples, method, relativeRadius) {
  const errors = [];
  const midpointErrors = [];
  const exactErrors = [];
  const covered = [];
  const coveredExact = [];
  const widths = [];
  for (const { prior, gap, outcome } of examples) {
    const point = Math.round(historyPoint(prior, gap, method));
    const exact = outcome.low === outcome.high;
    const error = Math.max(0, outcome.low - point, point - outcome.high);
    errors.push(error);
    midpointErrors.push(Math.abs(rankMidpoint(outcome) - point));
    if (exact) exactErrors.push(error);
    if (relativeRadius === undefined) continue;
    const radius = historyRadius(point, relativeRadius);
    const lower = Math.max(1, point - radius);
    const upper = point + radius;
    const containsBand = Number(lower <= outcome.low && outcome.high <= upper);
    covered.push(containsBand);
    if (exact) coveredExact.push(containsBand);
    widths.push(upper - lower);
  }
  return {
    count: errors.length,
    exactCount: exactErrors.length,
    bandCount: errors.length - exactErrors.length,
    distanceToBandMAE: average(errors),
    midpointMAE: average(midpointErrors),
    exactRankMAE: average(exactErrors),
    ...(relativeRadius !== undefined && {
      fullBandCoverage: average(covered),
      exactCoverage: average(coveredExact),
      meanWidth: average(widths)
    })
  };
}

function chooseMethod(examples) {
  const eligible = examples.filter(example => recentRanks(example.prior).length >= 2);
  const baseline = summarize(eligible, "last");
  const trend = summarize(eligible, "trend");
  const gain = baseline.distanceToBandMAE - trend.distanceToBandMAE;
  const improvesBand = gain >= Math.max(0.5, 0.02 * baseline.distanceToBandMAE);
  const preservesExact = baseline.exactCount < minimumSample || trend.exactRankMAE <= 1.05 * baseline.exactRankMAE;
  const method = eligible.length >= minimumSample && improvesBand && preservesExact ? "trend" : "last";
  return { method, baseline, trend };
}

function calibrate(examples, method) {
  if (examples.length < minimumSample) return null;
  // Use the distance to the far edge so a covered band counts only when both edges fit.
  const residuals = examples.map(({ prior, gap, outcome }) => {
    const point = Math.round(historyPoint(prior, gap, method));
    const distance = Math.max(Math.abs(outcome.low - point), Math.abs(outcome.high - point));
    return distance / Math.max(100, point);
  }).sort((a, b) => a - b);
  return residuals[Math.ceil((residuals.length + 1) * nominalCoverage) - 1];
}

function validateHorizon(panel, years, gap) {
  const [testYear, calibrationYear] = years.slice(-2).reverse();
  const priorYears = years.filter(year => year < calibrationYear && years.includes(year - gap));
  const development = priorYears.flatMap(year => examplesFor(panel, year, gap).examples);
  const tuning = chooseMethod(development);
  const calibration = examplesFor(panel, calibrationYear, gap);
  const relativeRadius = calibrate(calibration.examples, tuning.method);
  const heldout = examplesFor(panel, testYear, gap);
  const supported = heldout.examples.length >= minimumSample && relativeRadius !== null;

  return {
    gap, supported, method: tuning.method, nominalCoverage, relativeRadius,
    tuning: { outcomeYears: priorYears, baseline: tuning.baseline, trend: tuning.trend },
    calibrationYear: calibrationYear ?? null,
    calibrationCount: calibration.examples.length,
    testYear: testYear ?? null,
    testedBasisYear: testYear ? testYear - gap : null,
    eligibleTestCount: heldout.eligible,
    missingOutcomeCount: heldout.eligible - heldout.examples.length - heldout.openEndedOutcome,
    openEndedOutcomeCount: heldout.openEndedOutcome,
    validation: {
      selected: summarize(heldout.examples, tuning.method, relativeRadius ?? undefined),
      baseline: summarize(heldout.examples, "last"),
      trend: summarize(heldout.examples, "trend")
    }
  };
}

export function fitHistoryModel(archives, targetYear = 2027) {
  const providers = {};
  for (const provider of ["QS", "THE"]) {
    if (!archives[provider]?.length) continue;
    const { panel, releases } = panelFrom(archives[provider], provider, targetYear);
    const years = Object.keys(releases).map(Number).sort((a, b) => a - b);
    const horizons = {};
    for (let gap = 1; gap <= maximumGap; gap++) {
      horizons[gap] = validateHorizon(panel, years, gap);
    }
    providers[provider] = { releases, horizons };
  }
  return { version: 1, targetYear, minimumSample, providers };
}

async function run() {
  const { values } = parseArgs({ options: {
    qs: { type: "string", multiple: true },
    the: { type: "string", multiple: true },
    "target-year": { type: "string", default: "2027" },
    out: { type: "string" }
  } });
  const targetYear = Number(values["target-year"]);
  if (!Number.isInteger(targetYear) || !values.qs?.length && !values.the?.length || !values.out) {
    throw new Error("Usage: node scripts/fit-history-model.mjs [--qs archive.json] [--the archive.json] --out model.json");
  }
  const readArchives = async paths => Promise.all((paths ?? []).map(async path => JSON.parse(await readFile(path, "utf8"))));
  const [QS, THE] = await Promise.all([readArchives(values.qs), readArchives(values.the)]);
  const model = fitHistoryModel({ QS, THE }, targetYear);
  await writeFile(values.out, JSON.stringify(model, null, 2) + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await run();
