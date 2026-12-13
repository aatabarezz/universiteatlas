const service = 'https://ops.epo.org/3.2';
const source = 'https://www.epo.org/en/searching-for-patents/data/web-services/ops';
const terms = 'https://www.epo.org/en/service-support/ordering/terms-and-conditions/ops-terms-and-conditions';
const period = { from: '2021-01-01', through: '2025-12-31' };
const grantKinds = { EP: new Set(['B1']), TR: new Set(['B']), US: new Set(['B1', 'B2']) };
const offices = Object.keys(grantKinds);
const pageSize = 50;
const maxPages = 2;
const maxResponseBytes = 3_000_000;
const registry = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
let cachedToken;

const oneOrMany = value => value == null ? [] : Array.isArray(value) ? value : [value];
const textOf = value => typeof value === 'string' || typeof value === 'number' ? String(value) : String(value?.$ ?? '');

function compareName(name) {
  return String(name ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replaceAll('ı', 'i').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function isoCountry(institution) {
  const country = institution?.countryCode || institution?.country;
  if (typeof country === 'string' && /^[a-z]{2}$/i.test(country)) {
    const code = country.toUpperCase();
    return code !== 'ZZ' && registry.of(code) ? code : null;
  }
  const name = compareName(country);
  if (name === 'turkey' || name === 'turkiye') return 'TR';
  if (name === 'united states of america' || name === 'usa') return 'US';
  for (let first = 65; first <= 90; first++) {
    for (let second = 65; second <= 90; second++) {
      const code = String.fromCharCode(first, second);
      if (name && compareName(registry.of(code)) === name) return code;
    }
  }
  return null;
}

function publicationDate(value) {
  if (!/^\d{8}$/.test(value)) return null;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`;
  const parsed = new Date(iso);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(iso) ? iso : null;
}

function publicationLink(office, number, kind, date) {
  if (office === 'EP') {
    return `https://data.epo.org/publication-server/rest/v1.2/publication-dates/${date.replaceAll('-', '')}/patents/EP${number}NW${kind}/document.html`;
  }
  if (office === 'US') return `https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/${number}`;
  return `https://worldwide.espacenet.com/patent/search?q=${encodeURIComponent(`pn=${office}${number}${kind}`)}`;
}

function applicantNames(biblio, aliases, country) {
  const owners = oneOrMany(biblio?.parties?.applicants?.applicant).map(row => {
    const raw = textOf(row['applicant-name']?.name).replace(/\s+/g, ' ').trim();
    const suffix = raw.match(/\s+\[([A-Z]{2})\]$/i);
    const addressCountries = oneOrMany(row.addressbook ?? row.address).map(address => textOf(address?.address?.country ?? address?.country).toUpperCase());
    const code = suffix?.[1]?.toUpperCase() || addressCountries.find(value => /^[A-Z]{2}$/.test(value)) || '';
    return { sequence: String(row['@sequence'] ?? ''), name: suffix ? raw.slice(0, suffix.index) : raw, code };
  });
  const matching = owners.filter(row => aliases.has(compareName(row.name)));
  const accepted = matching.filter(row => row.code === country || (!row.code && row.sequence &&
    owners.some(other => other.sequence === row.sequence && other.code === country)));
  return {
    matched: [...new Set(accepted.map(row => row.name))],
    unconfirmed: matching.length > 0 && accepted.length === 0,
  };
}

function parsePage(data, office, aliases, country, first, last) {
  const search = data?.['ops:world-patent-data']?.['ops:biblio-search'];
  const total = Number(search?.['@total-result-count']);
  if (!Number.isSafeInteger(total) || total < 0 || total > 10000) throw new Error('unexpected-response');
  const groups = oneOrMany(search?.['ops:search-result']?.['exchange-documents']);
  const documents = groups.flatMap(group => oneOrMany(group?.['exchange-document']));
  const expected = Math.max(0, Math.min(total, last) - first + 1);
  const range = search['ops:range'];
  if (documents.length > expected || (range && expected &&
    (Number(range['@begin']) !== first || ![last, first + expected - 1].includes(Number(range['@end']))))) {
    throw new Error('unexpected-response');
  }
  const records = new Map();
  let unconfirmedOwners = 0;
  let unresolvedRows = 0;
  for (const doc of documents) {
    if (doc['@status']) {
      unresolvedRows++;
      continue;
    }
    const biblio = doc['bibliographic-data'];
    const record = oneOrMany(biblio?.['publication-reference']?.['document-id']).find(row => row['@document-id-type'] === 'docdb');
    if (!record) {
      unresolvedRows++;
      continue;
    }
    const countryOnDocument = textOf(record.country);
    const kind = textOf(record.kind);
    const num = textOf(record['doc-number']);
    const date = publicationDate(textOf(record.date));
    if (countryOnDocument !== office || !grantKinds[office].has(kind) || !/^\d{6,12}$/.test(num) ||
      !date || date < period.from || date > period.through) continue;
    const proof = applicantNames(biblio, aliases, country);
    if (!proof.matched.length) {
      if (proof.unconfirmed) unconfirmedOwners++;
      continue;
    }
    const rawFamily = textOf(doc['@family-id']);
    const familyId = /^[1-9]\d{0,11}$/.test(rawFamily) ? `DOCDB:${rawFamily}` : null;
    const id = `${office}${num}${kind}`;
    const existing = records.get(id);
    if (!existing || date < existing.date) {
      records.set(id, { id, office, date, familyId, applicant: proof.matched, applicantCountry: country,
        url: publicationLink(office, num, kind, date), source });
    }
  }
  return { total, records: [...records.values()], documentRows: documents.length, unconfirmedOwners, unresolvedRows };
}

async function boundedJson(response) {
  if (Number(response.headers.get('content-length')) > maxResponseBytes) throw new Error('response-limit');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('unexpected-response');
  const decoder = new TextDecoder();
  let body = '';
  let consumed = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    consumed += value.length;
    if (consumed > maxResponseBytes) {
      await reader.cancel();
      throw new Error('response-limit');
    }
    body += decoder.decode(value, { stream: true });
  }
  try { return JSON.parse(body + decoder.decode()); }
  catch { throw new Error('unexpected-response'); }
}

function authorizationStatus(status) {
  if (status === 429 || status === 413 || status === 503) return 'rate-limited';
  if (status === 401 || status === 403) return 'authorization-rejected';
  return 'upstream-error';
}

async function tokenFor(key, secret, fetcher, signal) {
  if (cachedToken?.key === key && cachedToken?.secret === secret && cachedToken.fetcher === fetcher && cachedToken.validThrough > Date.now()) {
    return cachedToken.value;
  }
  const response = await fetcher(`${service}/auth/accesstoken`, {
    method: 'POST', signal, redirect: 'error', headers: { Accept: 'application/json',
      Authorization: `Basic ${btoa(`${key}:${secret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!response.ok) throw new Error(authorizationStatus(response.status));
  const data = await boundedJson(response);
  if (!/^[A-Za-z\d._~+/-]{8,4096}={0,2}$/.test(data?.access_token || '')) throw new Error('unexpected-response');
  const seconds = Number(data.expires_in);
  const validThrough = Date.now() + 1000 * Math.max(0, Math.min(1200, Number.isFinite(seconds) ? seconds : 0) - 30);
  cachedToken = { key, secret, fetcher, value: data.access_token, validThrough };
  return data.access_token;
}

async function queryOffice(office, country, aliases, token, fetcher, signal) {
  const exactNames = [...aliases].map(name => `pa="${name}"`).join(' or ');
  const cql = `(${exactNames}) and pn=${office} and pd within "20210101 20251231"`;
  const endpoint = new URL(`${service}/rest-services/published-data/search/biblio`);
  endpoint.searchParams.set('q', cql);
  const rows = new Map();
  let total = null;
  let scannedCandidates = 0;
  let unconfirmedOwners = 0;
  let unresolvedRows = 0;
  let failure = null;
  for (let page = 0; page < maxPages; page++) {
    try {
      const first = page * pageSize + 1;
      const last = Math.min((page + 1) * pageSize, total ?? (page + 1) * pageSize);
      const response = await fetcher(endpoint, { signal, redirect: 'error',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-OPS-Range': `${first}-${last}` } });
      if (!response.ok) throw new Error(authorizationStatus(response.status));
      const parsed = parsePage(await boundedJson(response), office, aliases, country, first, last);
      total = parsed.total;
      scannedCandidates = total === 0 ? 0 : Math.min(last,total);
      if (parsed.documentRows < Math.min(last,total) - first + 1) unresolvedRows += Math.min(last,total) - first + 1 - parsed.documentRows;
      unresolvedRows += parsed.unresolvedRows;
      unconfirmedOwners += parsed.unconfirmedOwners;
      for (const row of parsed.records) {
        if (!rows.has(row.id) || row.date < rows.get(row.id).date) rows.set(row.id, row);
      }
      if (scannedCandidates >= total) break;
    } catch (error) {
      failure = signal.aborted ? 'timed-out' : (['rate-limited','authorization-rejected','upstream-error','unexpected-response','response-limit'].includes(error.message) ? error.message : 'unavailable');
      break;
    }
  }
  const capped = total !== null && scannedCandidates < total && !failure;
  return { office, status: failure || (capped ? 'capped' : 'searched'), totalCandidates:total,
    scannedCandidates, capped, unconfirmedOwners, unresolvedRows, records:[...rows.values()] };
}

// Run only from a server endpoint with verified institutional identity and its own credentials.
export async function queryOps(institution, env, fetcher = globalThis.fetch) {
  const base = { provider: 'epo-ops', source, terms, period, coveredOffices: [], officeResults: {}, records: [],
    scope: 'EPO worldwide bibliographic records. Exact named grant applicant, its country, and selected kind codes. Office-data and family coverage can be incomplete.' };
  const key = env?.EPO_OPS_KEY;
  const secret = env?.EPO_OPS_SECRET;
  if (!key || !secret) return { ...base, status:'not-configured', complete:false };
  const country = isoCountry(institution);
  const aliases = new Set([institution?.name, ...oneOrMany(institution?.aliases)].map(compareName)
    .filter(name => name.length >= 7 && name.length <= 140).slice(0, 8));
  if (!country || !aliases.size) return { ...base, status:'identity-unverified', complete:false };
  const signal = AbortSignal.timeout(18_000);
  let token;
  try { token = await tokenFor(key, secret, fetcher, signal); }
  catch (error) {
    return { ...base, status:signal.aborted ? 'timed-out' : (['rate-limited','authorization-rejected'].includes(error.message) ? error.message : 'unavailable'), complete:false };
  }
  const results = [];
  for (const office of offices) {
    const result = await queryOffice(office, country, aliases, token, fetcher, signal);
    results.push(result);
    if (result.status === 'authorization-rejected' || result.status === 'rate-limited') break;
  }
  const records = results.flatMap(result => result.records).sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const served = results.filter(result => result.totalCandidates !== null);
  const completeQuery = served.length === offices.length && results.every(result => result.status === 'searched' && !result.unresolvedRows && !result.unconfirmedOwners);
  const terminal = results.find(result => ['authorization-rejected','rate-limited','timed-out'].includes(result.status));
  return { ...base,
    status:records.length ? 'verified-partial' : (completeQuery ? 'no-match' : terminal?.status ?? (served.length ? 'partial-no-match' : 'unavailable')),
    complete:false,
    completeQuery,
    coveredOffices:served.map(result => result.office),
    officeResults:Object.fromEntries(results.map(({ records: matched, ...details }) => [details.office, { ...details, matched:matched.length }])),
    records,
  };
}
