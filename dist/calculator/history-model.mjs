const providers = new Set(["QS", "THE"]);

export function parseHistoryRank(label) {
  const rank = String(label ?? "").trim().replace(/^#?\s*=?\s*/, "").replaceAll(/[–—−]/g, "-");
  const digits = "([1-9]\\d*|[1-9]\\d{0,2}(?:,\\d{3})+)";
  const match = rank.match(new RegExp(`^${digits}\\s*(?:(\\+)|(?:-\\s*${digits}))?$`));
  if (!match) return null;
  const [low, high] = [match[1], match[3] ?? match[1]].map(value => Number(value.replaceAll(",", "")));
  if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || high < low) return null;
  return { low, high: match[2] ? null : high };
}

export function overallHistory(observations, provider) {
  const years = new Map();
  for (const row of observations ?? []) {
    if (row?.provider !== provider || (row.scope != null && row.scope !== "overall")) continue;
    const { year, low, high } = row;
    if (!Number.isInteger(year) || !Number.isSafeInteger(low) || low < 1) continue;
    if (high !== null && (!Number.isSafeInteger(high) || high < low)) continue;
    if (years.has(year)) {
      const existing = years.get(year);
      if (existing?.low !== low || existing?.high !== high) years.set(year, null);
      continue;
    }
    years.set(year, row);
  }
  return [...years.values()].filter(Boolean).sort((a, b) => b.year - a.year);
}

export function rankMidpoint(rank) {
  return rank.low + (rank.high - rank.low) / 2;
}

export function recentRanks(prior) {
  return prior.filter(row => row.high !== null && prior[0].year - row.year <= 3).slice(0, 4);
}

export function historyPoint(prior, gap, method) {
  const last = rankMidpoint(prior[0]);
  if (method !== "trend") return last;
  const recent = recentRanks(prior);
  if (recent.length < 2) return last;
  const slopes = recent.slice(1).map((older, index) => {
    const newer = recent[index];
    return (rankMidpoint(newer) - rankMidpoint(older)) / (newer.year - older.year);
  });
  slopes.sort((a, b) => a - b);
  const middle = Math.floor(slopes.length / 2);
  const medianChange = (slopes[middle] + slopes[Math.ceil(slopes.length / 2) - 1]) / 2;
  return Math.max(1, last + 0.5 * gap * medianChange);
}

export function historyRadius(point, relativeRadius) {
  return Math.ceil(relativeRadius * Math.max(100, point));
}

export function historyForecast(observations, model, { provider = "QS", targetYear = 2027 } = {}) {
  if (!providers.has(provider) || !Number.isInteger(targetYear)) return null;
  const sameProvider = overallHistory(observations, provider);
  if (sameProvider.some(row => row.year === targetYear)) return null;
  const prior = sameProvider.filter(row => row.year < targetYear);
  const basis = prior[0];
  if (!basis) return null;

  const gap = targetYear - basis.year;
  const validation = model?.targetYear === targetYear ? model.providers?.[provider]?.horizons?.[gap] : null;
  const result = { provider, targetYear, basisYear: basis.year, basis, gap, point: null, low: null, high: null, validation: validation ?? null, model: null };
  if (basis.high === null) return { ...result, reason: "open-ended-basis" };
  if (!validation?.supported) return { ...result, reason: "unvalidated-horizon" };

  const method = validation.method === "trend" && recentRanks(prior).length >= 2 ? "trend" : "last";
  const point = Math.round(historyPoint(prior, gap, method));
  const radius = historyRadius(point, validation.relativeRadius);
  return {
    ...result,
    point,
    low: Math.max(1, point - radius),
    high: point + radius,
    model: method,
    reason: null
  };
}
