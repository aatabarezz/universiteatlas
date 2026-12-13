const searchEndpoint = "https://api.uspto.gov/api/v1/patent/applications/search";
const grantStart = "2021-01-01";
const grantEnd = "2025-12-31";
const pageSize = 25;
const maxPages = 3;
const maxResponseBytes = 768 * 1024;
const timeoutMs = 7000;
const maxPerPageMs = 2600;
const countryLabels = ["en", "tr"].map(language =>
  new Intl.DisplayNames([language], { type: "region", fallback: "none" }));

const usStates = new Map(Object.entries({
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
  ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan",
  MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
  OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  AS: "American Samoa", GU: "Guam", MP: "Northern Mariana Islands",
  PR: "Puerto Rico", VI: "U.S. Virgin Islands",
}));

function normalizedName(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replaceAll("ı", "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function countryCode(value) {
  const normalized = normalizedName(value);
  if (!normalized) return null;
  if (["usa", "u s", "u s a", "abd", "united states of america"].includes(normalized)) return "US";
  if (["turkey", "turkiye", "republic of turkiye", "republic of turkey"].includes(normalized)) return "TR";
  if (/^[a-z]{2}$/.test(normalized)) {
    const code = normalized.toUpperCase();
    return countryLabels[0].of(code) ? code : null;
  }
  for (let first = 65; first <= 90; first++) {
    for (let second = 65; second <= 90; second++) {
      const code = String.fromCharCode(first, second);
      if (countryLabels.some(labels => normalizedName(labels.of(code)) === normalized)) return code;
    }
  }
  return null;
}

function stateCode(value) {
  const normalized = normalizedName(value);
  const code = normalized.replace(/^us /, "").toUpperCase();
  if (usStates.has(code)) return code;
  for (const [state, label] of usStates) {
    if (normalizedName(label) === normalized) return state;
  }
  return null;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function institutionalAliases(institution) {
  const officialVariants = [
    institution?.name, institution?.atlas?.name,
    ...asArray(institution?.patentAliases), ...asArray(institution?.aliases),
  ];
  const canonicalNames = new Set();
  const phrases = [];
  for (const name of officialVariants) {
    if (typeof name !== "string" || name.length > 180) continue;
    const key = normalizedName(name);
    if (key.length < 8 || !key.includes(" ")) continue;
    const phrase = name.normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
    canonicalNames.add(key);
    for (const variant of [phrase, key]) {
      if (!phrases.some(existing => existing.toLowerCase() === variant.toLowerCase())) phrases.push(variant);
    }
    if (canonicalNames.size === 8) break;
  }
  return { canonicalNames, phrases };
}

function geoMatches(applicant, expectedCountry, expectedState) {
  const declaredCountry = countryCode(applicant.countryCode) ?? countryCode(applicant.countryName);
  if (expectedCountry && declaredCountry && expectedCountry !== declaredCountry) return false;
  const addresses = asArray(applicant.correspondenceAddressBag).map(address => ({
    country: countryCode(address?.countryCode) ?? countryCode(address?.countryName),
    state: stateCode(address?.geographicRegionCode) ?? stateCode(address?.geographicRegionName),
  }));
  const specifiedCountries = addresses.map(address => address.country).filter(Boolean);
  if (expectedCountry && !declaredCountry && specifiedCountries.length &&
    !specifiedCountries.includes(expectedCountry)) return false;
  const specifiedStates = addresses
    .filter(address => !address.country || address.country === "US")
    .map(address => address.state).filter(Boolean);
  return !expectedState || !specifiedStates.length || specifiedStates.includes(expectedState);
}

function confirmedGrantDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < grantStart || value > grantEnd) return null;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function grantRecord(row, aliases, expectedCountry, expectedState) {
  const data = row?.applicationMetaData;
  if (!data) return null;
  const typeCode = normalizedName(data.applicationTypeCode);
  const typeName = normalizedName(data.applicationTypeLabelName);
  if ((typeCode && typeCode !== "utl") || (typeName && typeName !== "utility") ||
    (!typeCode && !typeName)) return null;
  const date = confirmedGrantDate(data.grantDate);
  const number = String(data.patentNumber ?? "").trim();
  if (!date || !/^[1-9]\d{6,7}$/.test(number)) return null;
  const entries = asArray(data.applicantBag);
  const applicants = entries.length ? entries : [{ applicantNameText: data.firstApplicantName }];
  const applicant = applicants.find(record =>
    aliases.has(normalizedName(record?.applicantNameText)) && geoMatches(record, expectedCountry, expectedState));
  if (!applicant) return null;
  return {
    id: "US" + number,
    office: "US",
    date,
    familyId: null,
    applicant: applicant.applicantNameText.trim(),
    url: "https://ppubs.uspto.gov/pubwebapp/external.html?q=(" + number + ").pn.&db=USPAT&type=ids",
  };
}

async function readJson(response) {
  if (Number(response.headers.get("content-length")) > maxResponseBytes || !response.body) {
    throw new Error("response_size");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) {
        await reader.cancel();
        throw new Error("response_size");
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export async function queryOdp(institution, env, fetcher = fetch) {
  const apiKey = env?.USPTO_ODP_KEY;
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    return { status: "not_configured", records: [], reason: "missing_key" };
  }
  const { canonicalNames, phrases } = institutionalAliases(institution);
  if (!canonicalNames.size) return { status: "no_match", records: [], reason: "no_aliases" };
  const expectedCountry = countryCode(institution.geography?.countryCode) ??
    countryCode(institution.countryCode) ?? countryCode(institution.country);
  const expectedState = expectedCountry === "US"
    ? stateCode(institution.geography?.stateCode) ?? stateCode(institution.geography?.region) ??
      stateCode(institution.state) : null;
  const deadline = Date.now() + timeoutMs;
  const records = new Map();
  let reason = "page_limit";
  const url = new URL(searchEndpoint);
  const exactPhrases = phrases.map(phrase => '"' + phrase + '"').join(" OR ");
  url.searchParams.set("q", "(" + exactPhrases + ") AND applicationMetaData.applicationTypeLabelName:Utility");
  url.searchParams.set("rangeFilters", "applicationMetaData.grantDate " + grantStart + ":" + grantEnd);
  url.searchParams.set("limit", String(pageSize));
  url.searchParams.set("sort", "applicationMetaData.grantDate desc");
  url.searchParams.set("fields", [
    "applicationMetaData.applicationTypeCode", "applicationMetaData.applicationTypeLabelName",
    "applicationMetaData.grantDate", "applicationMetaData.patentNumber",
    "applicationMetaData.applicantBag", "applicationMetaData.firstApplicantName",
  ].join(","));

  for (let page = 0; page < maxPages; page++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      reason = "timeout";
      break;
    }
    const offset = page * pageSize;
    url.searchParams.set("offset", String(offset));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(remaining, maxPerPageMs));
    try {
      const response = await fetcher(String(url), {
        method: "GET",
        headers: { Accept: "application/json", "X-API-KEY": apiKey },
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      });
      if (response.status === 404 && page === 0) {
        reason = "no_candidate";
        break;
      }
      if (!response.ok) {
        reason = response.status === 429 ? "rate_limit" :
          [401, 403].includes(response.status) ? "authorization" : "provider_error";
        break;
      }
      const payload = await readJson(response);
      const candidates = payload?.patentFileWrapperDataBag;
      if (!Array.isArray(candidates) || candidates.length > pageSize) {
        reason = "invalid_response";
        break;
      }
      for (const candidate of candidates) {
        const record = grantRecord(candidate, canonicalNames, expectedCountry, expectedState);
        if (record && !records.has(record.id)) records.set(record.id, record);
      }
      if (candidates.length < pageSize ||
        (Number.isInteger(payload.count) && payload.count > pageSize && offset + candidates.length >= payload.count)) {
        reason = records.size ? "family_unresolved" : "no_candidate";
        break;
      }
    } catch {
      reason = controller.signal.aborted ? "timeout" : "provider_error";
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  const result = [...records.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const status = result.length || reason === "page_limit" ? "partial" :
    reason === "no_candidate" ? "no_match" : "unavailable";
  return { status, records: result, reason };
}
