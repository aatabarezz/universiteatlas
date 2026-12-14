const registry = "https://api.ror.org/v2/organizations";
const rorId = /^https:\/\/ror\.org\/([0-9a-z]{9})$/;

function identityKey(value) {
  return String(value ?? "").normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replaceAll("ı", "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function countryKey(value) {
  const country = identityKey(value).replace(/^the /, "");
  return { turkey: "turkiye", "united states of america": "united states",
    "russian federation": "russia", "czech republic": "czechia", "republic of korea": "south korea" }[country] ?? country;
}

function asEducation(record) {
  return record?.status === "active" && record.types?.includes("education") && rorId.test(record.id);
}

function matchesProfile(profile, record) {
  const country = countryKey(profile.country);
  const knownNames = new Set([profile.name, ...(profile.aliases ?? [])].map(identityKey).filter(name => name.length >= 5));
  return record.names?.some(name => knownNames.has(identityKey(name.value))) && record.locations?.some(({geonames_details: location}) =>
    profile.countryCode ? location?.country_code === profile.countryCode : country && countryKey(location?.country_name) === country);
}

export async function resolveRorProfile(profile, suppliedRor, fetcher = (...args) => globalThis.fetch(...args)) {
  if (profile?.ror && profile.domain && profile.aliases?.length) return profile;
  const identifier = profile ? profile.ror?.match(rorId)?.[1] : suppliedRor;
  const needsSearch = profile && !identifier;
  if (!needsSearch && !/^[0-9a-z]{9}$/.test(identifier ?? "")) return profile;
  try {
    const url = needsSearch ? `${registry}?${new URLSearchParams({query: profile.name})}` : `${registry}/${identifier}`;
    const upstream = await fetcher(url, { signal: AbortSignal.timeout(4500), redirect: "manual" });
    if (!upstream.ok) return profile;
    const payload = await upstream.json();
    const records = needsSearch ? payload.items ?? [] : [payload];
    const matches = new Map(records.filter(record => asEducation(record) && (needsSearch
      ? matchesProfile(profile, record) : record.id === `https://ror.org/${identifier}`)).map(record => [record.id, record]));
    if (matches.size !== 1) return profile;
    const [record] = matches.values();
    const names = record.names?.map(name => name.value).filter(Boolean) ?? [];
    const location = record.locations?.[0]?.geonames_details;
    return {
      ...profile,
      name: profile?.name ?? record.names?.find(name => name.types?.includes("ror_display"))?.value ?? names[0],
      aliases: [...new Set([...(profile?.aliases ?? []), ...names])],
      domain: profile?.domain ?? record.links?.find(link => link.type === "website")?.value ?? record.domains?.[0],
      country: profile?.country ?? location?.country_name,
      countryCode: profile?.countryCode ?? location?.country_code,
      state: profile?.state ?? location?.country_subdivision_name,
      ror: record.id
    };
  } catch {
    return profile;
  }
}
