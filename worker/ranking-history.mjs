function normalizeHistoryName(value) {
  return String(value ?? "").normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replaceAll("ı", "i").replaceAll("ß", "ss").replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^the /, "")
    .replace(/\b(?:university|universitesi|universitat|universite|universita|universidad|universiteit)\b/g, "universite");
}

export function historyCountry(value) {
  const aliases = {
    turkey: "turkiye", tr: "turkiye", ispanya: "spain", japonya: "japan", portekiz: "portugal",
    "guney kore": "south korea", "cin ana karasi": "china", "china mainland": "china",
    "hong kong sar": "hong kong", "hong kong cin oib": "hong kong", "macao sar": "macao",
    "macau sar": "macao", macau: "macao",
    "russian federation": "russia", "palestinian territories": "palestine", "state of palestine": "palestine",
    "brunei darussalam": "brunei", "czech republic": "czechia", "republic of korea": "south korea",
    "korea republic of": "south korea", "united states of america": "united states", usa: "united states", abd: "united states",
    "united kingdom of great britain and northern ireland": "united kingdom", uk: "united kingdom",
    "iran islamic republic of": "iran", "islamic republic of iran": "iran", "viet nam": "vietnam",
    "syrian arab republic": "syria", "republic of moldova": "moldova", "united republic of tanzania": "tanzania"
  };
  const key = normalizeHistoryName(value);
  return Object.hasOwn(aliases, key) ? aliases[key] : key;
}

export function historyNameKeys(names) {
  return [...new Set(names.flatMap(name => {
    if (typeof name !== "string") return [];
    const acronym = name.match(/^(.+\S)\s+\([\p{Lu}][\p{Lu}\d.]{1,14}\)$/u);
    return [normalizeHistoryName(name), acronym ? normalizeHistoryName(acronym[1]) : ""];
  }).filter(key => key.length >= 3))];
}

export function parseHistoryRank(label) {
  if (label === "Reporter") return { low: null, high: null };
  const match = label.match(/^=?(\d+)(?:[–-](\d+)|(\+))?$/u);
  if (!match) return null;
  const low = Number(match[1]);
  const high = match[3] ? null : Number(match[2] ?? match[1]);
  return low > 0 && (high === null || high >= low) ? { low, high } : null;
}

function addToIndex(index, key, group) {
  const matches = index.get(key) ?? [];
  matches.push(group);
  index.set(key, matches);
}

export function createRankingHistory(archive) {
  const { years, sources, providers } = archive;
  const indexes = Object.fromEntries(Object.entries(providers).map(([provider, groups]) => {
    const byName = new Map();
    const bySlug = new Map();
    for (const group of groups) {
      for (const name of group.names) addToIndex(byName, `${group.country}\0${name}`, group);
      for (const slug of group.slugs) addToIndex(bySlug, slug, group);
    }
    return [provider, { byName, bySlug }];
  }));

  return function rankingHistory(institution) {
    const keys = historyNameKeys([institution.name, ...(institution.aliases ?? [])]);
    const country = historyCountry(institution.country);
    const observations = Object.entries(indexes).flatMap(([provider, { byName, bySlug }]) => {
      const slug = institution.rankingProfiles?.[provider];
      const direct = bySlug.get(slug)?.filter(group => !group.country || !country || group.country === country);
      const candidates = direct?.length === 1 ? direct : [...new Set(keys.flatMap(key => byName.get(`${country}\0${key}`) ?? []))];
      if (candidates.length !== 1 || (!country && direct?.length !== 1)) return [];
      return years.flatMap((year, index) => {
        const label = candidates[0].labels[index];
        const rank = label && parseHistoryRank(label);
        return rank ? [{ provider, year, label, ...rank, url: sources[provider][year] }] : [];
      });
    });
    return { years, sources, observations };
  };
}
