const indexes = new WeakMap();
const regions = new Intl.DisplayNames("en", { type: "region" });
const countryAliases = {
  "turkey": "turkiye", "united states of america": "united states", "republic of korea": "south korea",
  "united kingdom of great britain and northern ireland": "united kingdom", "russian federation": "russia",
  "iran islamic republic of": "iran", "the netherlands": "netherlands", "china mainland": "china",
  "hong kong sar china": "hong kong", "macao sar china": "macao", "macau": "macao"
};

function key(value) {
  return String(value ?? "").normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replaceAll("ı", "i").replaceAll("ß", "ss").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function countryKey(value) {
  const code = String(value ?? "").trim();
  const name = /^[A-Z]{2}$/.test(code) ? regions.of(code) : code;
  const normalized = key(name);
  return Object.hasOwn(countryAliases, normalized) ? countryAliases[normalized] : normalized;
}

function namesOf(value) {
  if (typeof value !== "string") return [];
  return [key(value), key(value.replace(/\s+\([A-Z][A-Z\d.-]{1,14}\)$/u, ""))].filter(Boolean);
}

function rorKey(value) {
  return String(value ?? "").match(/^(?:https:\/\/ror\.org\/)?([a-z0-9]{9})\/?$/u)?.[1];
}

function add(index, key, entry) {
  if (key) index.set(key, index.has(key) && index.get(key) !== entry ? null : entry);
}

function indexSnapshot(snapshot) {
  if (indexes.has(snapshot)) return indexes.get(snapshot);
  const byRor = new Map();
  const byName = new Map();
  if (snapshot.edition === 2026 && snapshot.period === "2021–2024") {
    for (const [id, name, country, ror, publications, fractionalPublications, rate] of snapshot.rows ?? []) {
      const evidence = { rate, publications, fractionalPublications, url: `https://open.leidenranking.com/ranking/2026/university/${id}` };
      const entry = { ror: rorKey(ror), evidence };
      add(byRor, entry.ror, entry);
      for (const nameKey of namesOf(name)) add(byName, `${countryKey(country)}\0${nameKey}`, entry);
    }
  }
  const indexed = { byRor, byName };
  indexes.set(snapshot, indexed);
  return indexed;
}

export function findLeidenCitations(institution, snapshot) {
  if (!snapshot?.rows || !institution) return null;
  const { byRor, byName } = indexSnapshot(snapshot);
  const ror = rorKey(institution.externalIds?.ror ?? institution.ror);
  if (ror && byRor.has(ror)) return byRor.get(ror)?.evidence ?? null;
  const country = countryKey(institution.country || institution.geography?.countryCode);
  if (!country) return null;
  const names = [institution.name, ...(institution.aliases ?? [])].flatMap(namesOf);
  const matches = new Set(names.map(name => byName.get(`${country}\0${name}`)).filter(entry => entry !== undefined));
  if (matches.size !== 1) return null;
  const [match] = matches;
  return !match || (ror && match.ror && ror !== match.ror) ? null : match.evidence;
}
