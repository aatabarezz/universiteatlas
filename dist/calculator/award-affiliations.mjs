function normalize(value) {
  return String(value ?? "").normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replaceAll("ı", "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function rorId(value) {
  return String(value ?? "").match(/^(?:https:\/\/ror\.org\/)?(0[a-z0-9]{8})\/?$/i)?.[1]?.toLowerCase();
}

function matchesNameAndCountry(record, institution) {
  const code = institution.geography?.countryCode ?? institution.countryCode;
  const country = normalize(institution.country).replace(/^the /, "");
  if (code ? code.toUpperCase() !== record.countryCode : !country || !record.countries.some(name => normalize(name) === country)) {
    return false;
  }
  const names = new Set([institution.name, ...(institution.aliases ?? [])].map(normalize));
  return record.names.some(name => names.has(normalize(name)));
}

export function findAwardAffiliations(institution, snapshot) {
  const id = rorId(institution.externalIds?.ror ?? institution.ror);
  const matches = (snapshot?.institutions ?? []).filter(record => id
    ? rorId(record.ror) === id
    : matchesNameAndCountry(record, institution));
  if (matches.length !== 1) return [];

  const people = new Map();
  for (const record of matches[0].awards) {
    const person = normalize(record.person);
    if (person && !people.has(person)) people.set(person, record);
  }
  return [...people.values()];
}
