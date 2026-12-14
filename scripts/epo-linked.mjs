export const epoLinkedSource = "https://www.epo.org/en/searching-for-patents/data/linked-open-data";
export const epoLinkedLicense = "https://creativecommons.org/licenses/by/4.0/";
export const rorIdPattern = /^0[0-9a-z]{8}$/;
const endpoint = "https://data.epo.org/linked-data/query";
const yearStart = 2021;
const yearEnd = 2025;
const limit = 250;
const familyIdPattern = /^https?:\/\/data\.epo\.org\/linked-data\/(?:id|data)\/simple-family\/(\d+)$/;

export function verifiedApplicant(organization, id) {
  if (!rorIdPattern.test(id ?? "") || organization?.id !== `https://ror.org/${id}` ||
      organization?.status !== "active" || !organization.types?.includes("education")) {
    throw new TypeError("Active educational ROR identity required.");
  }
  const countries = new Set((organization.locations ?? []).map(location => location.geonames_details?.country_code).filter(Boolean));
  if (countries.size !== 1 || !/^[A-Z]{2}$/.test([...countries][0])) {
    throw new TypeError("A single verified ROR country is required.");
  }
  const names = (organization.names ?? []).filter(entry => entry.types?.some(type => ["ror_display", "label", "alias"].includes(type)))
    .map(entry => entry.value?.normalize("NFC").trim().replace(/\s+/gu, " "))
    .filter(name => name?.length >= 9 && name.length <= 120 && name.includes(" ") && !/\p{C}/u.test(name));
  const aliases = [...new Set(names)].slice(0, 8);
  if (!aliases.length) throw new TypeError("A full ROR applicant name is required.");
  return { name: organization.names.find(entry => entry.types?.includes("ror_display"))?.value ?? aliases[0],
    countryCode: [...countries][0], aliases };
}

export function epoGrantQuery({ countryCode, aliases }) {
  const variants = [...new Set(aliases.flatMap(name => [name, name.toUpperCase()]))];
  const names = variants.map(name => JSON.stringify(name)).join(" ");
  // B1 is the original European grant publication. Later B2 amendments are excluded.
  return `PREFIX p: <http://data.epo.org/linked-data/def/patent/>
PREFIX vc: <http://www.w3.org/2006/vcard/ns#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT DISTINCT ?number ?date ?family WHERE {
  VALUES ?name { ${names} }
  ?applicant vc:fn ?name ; vc:hasAddress/p:countryCode ${JSON.stringify(countryCode)} .
  ?document p:applicantVC ?applicant ; p:publicationAuthority <http://data.epo.org/linked-data/id/st3/EP> ;
    p:publicationKind p:publicationKind_B1 ; p:publicationNumber ?number ;
    p:publicationDate ?date ; p:application ?application .
  FILTER(?date >= "${yearStart}-01-01"^^xsd:date && ?date < "${yearEnd + 1}-01-01"^^xsd:date)
  OPTIONAL { ?application p:familyMemberOf ?family . }
} ORDER BY ?date ?number LIMIT ${limit + 1}`;
}

export function parseEpoGrants(data) {
  const bindings = data?.results?.bindings;
  if (!Array.isArray(bindings) || !["number", "date", "family"].every(field => data.head?.vars?.includes(field))) {
    throw new TypeError("Invalid EPO linked-data response.");
  }
  const documents = new Map();
  for (const row of bindings.slice(0, limit)) {
    const number = row.number?.value;
    const date = row.date?.value;
    if (!/^\d{7,10}$/.test(number ?? "") || !/^202[1-5]-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(date ?? "")) {
      throw new TypeError("Invalid EPO grant date or number.");
    }
    const id = `EP${number}B1`;
    const document = documents.get(id) ?? { id, office: "EP", date, families: new Set(),
      url: `https://data.epo.org/publication-server/rest/v1.2/publication-dates/${date.replaceAll("-", "")}/patents/EP${number}NWB1/document.html` };
    if (document.date !== date) throw new TypeError("Conflicting EPO grant dates.");
    const family = row.family?.value?.match(familyIdPattern)?.[1];
    if (family) document.families.add(family);
    documents.set(id, document);
  }
  const records = [...documents.values()].map(({ families, ...record }) => families.size === 1
    ? { ...record, familyId: `DOCDB:${[...families][0]}` } : record);
  return { records, truncated: bindings.length > limit };
}

export async function fetchEpoLinkedGrants(identity, fetcher = globalThis.fetch) {
  const url = new URL(endpoint);
  url.searchParams.set("query", epoGrantQuery(identity));
  const result = await fetcher(url.href, {
    headers: { Accept: "application/sparql-results+json" },
    signal: AbortSignal.timeout(20000), redirect: "error"
  });
  if (!result.ok) throw new Error(`EPO linked-data HTTP ${result.status}`);
  return parseEpoGrants(await result.json());
}
