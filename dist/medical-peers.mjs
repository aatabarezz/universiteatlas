export const entryRouteLabels = {
  direct: "Liseden giriş",
  "prior-university": "Önceki üniversite eğitimiyle giriş",
  unknown: "Giriş yolu teyit bekliyor",
};

const verifiedRoutes = ["direct", "prior-university"];

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return sorted.length ? (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2 : null;
}

function summarizeSchools(records) {
  const feesBySchool = new Map();
  for (const row of records) {
    const school = row[5].school;
    const fees = feesBySchool.get(school) ?? [];
    fees.push(row[1]);
    feesBySchool.set(school, fees);
  }
  const schoolMedians = [...feesBySchool.values()].map(median);
  return { count: schoolMedians.length, feeCount: records.length, median: median(schoolMedians), schoolMedians };
}

export function medicalBenchmark(rows, localCategory, medicineCategory) {
  const local = [];
  const foreign = [];
  for (const row of rows) {
    const [, fee, category, , areas, info] = row;
    if (!Number.isFinite(fee) || fee < 0 || !info?.school || info.listOnly) continue;
    if (category === localCategory && areas?.includes("medicine")) local.push(row);
    if (category === medicineCategory) foreign.push(row);
  }

  const byRecord = new Map();
  const groups = verifiedRoutes.map(route => {
    const localRecords = local.filter(row => row[5].entryRoute === route);
    const foreignRecords = foreign.filter(row => row[5].entryRoute === route);
    const localSummary = summarizeSchools(localRecords);
    const foreignSummary = summarizeSchools(foreignRecords);
    const peerMedian = foreignSummary.median;
    const localAbove = peerMedian === null
      ? null : localSummary.schoolMedians.filter(fee => fee > peerMedian).length;
    for (const row of localRecords) {
      byRecord.set(row, {
        route, peerCount: foreignSummary.count, peerFeeCount: foreignSummary.feeCount, peerMedian,
        premium: peerMedian > 0 ? (row[1] / peerMedian - 1) * 100 : null,
      });
    }
    return {
      route, localCount: localSummary.count, localFeeCount: localSummary.feeCount, localMedian: localSummary.median,
      foreignCount: foreignSummary.count, foreignFeeCount: foreignSummary.feeCount, foreignMedian: peerMedian, localAbove,
    };
  });

  const unknownRoute = row => !verifiedRoutes.includes(row[5].entryRoute);
  const unmatched = { local: local.filter(unknownRoute).length, foreign: foreign.filter(unknownRoute).length };
  for (const row of local.filter(unknownRoute)) {
    byRecord.set(row, { route: "unknown", peerCount: 0, peerFeeCount: 0, peerMedian: null, premium: null });
  }
  return { byRecord, groups, unmatched };
}
