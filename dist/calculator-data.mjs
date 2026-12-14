import { loadRankingSnapshot, rankAt, supportedInterval } from "./ranking-data.mjs";
import { historyForecast, overallHistory, parseHistoryRank, rankMidpoint } from "./calculator/history-model.mjs";
import { findLeidenCitations } from "./calculator/leiden-citations.mjs";
import { findAwardAffiliations } from "./calculator/award-affiliations.mjs";

const rorDirectory = "https://api.ror.org/v2/organizations";
const openAlex = "https://api.openalex.org";
const windowStart = 2021;
const windowEnd = 2025;
const previousArticleEnd = 2024;
const windowYears = windowEnd - windowStart + 1;
const previousArticleYears = previousArticleEnd - windowStart + 1;
const rankingYear = 2027;
const resultLimit = 8;
const number = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const generic = new Set(["universite", "of", "the", "de", "la", "ve", "and", "faculty", "fakultesi"]);
const advancedSpecialties = new Set(["chip", "gpu", "nuclear"]);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const sources = {
  campus: "Üniversite",
  patents: "Patent kaynağı",
  articles: "OpenAlex",
  citations: "Leiden Ranking Open Edition",
  research: "THE 2027",
  facilities: "Tesis kaynağı",
  awards: "Ödül kaynağı"
};

let catalogRequest;

function normalize(value) {
  return String(value ?? "").normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replaceAll("ı", "i").replaceAll("ß", "ss").replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    .replace(/\b(?:university|universitesi|universitat|universita|universidad|universiteit)\b/g, "universite");
}

function domainOf(value) {
  const text = value?.trim();
  if (!text || /\s/u.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text);
    if (url.username || url.password || !/\.(?:[a-z]{2,}|xn--[a-z0-9-]+)\.?$/i.test(url.hostname)) return null;
    return url.hostname.replace(/^www\./i, "").replace(/\.$/, "").toLowerCase();
  } catch {
    return null;
  }
}

function searchKeys(school) {
  return [...new Set([school.name, ...(school.aliases ?? []), ...Array.from(school.name.matchAll(/\(([^()]+)\)/g), match => match[1])].map(normalize).filter(Boolean))];
}

function institutionDomains(school) {
  return [...new Set([school.domain, ...(school.domains ?? [])].map(domainOf).filter(Boolean))];
}

function prepareCatalog(calibration, directory, publicationSnapshot, articleWindow, historyModel, leidenCitations, awardAffiliations) {
  const schools = directory.schools.map(school => ({
    school,
    keys: searchKeys(school),
    domains: institutionDomains(school),
    places: normalize([school.geography?.city, school.geography?.region, school.country].join(" ")),
    address: normalize(school.geography?.address)
  }));
  return { ...calibration, schools, publicationSnapshot, articleWindow, historyModel, leidenCitations, awardAffiliations };
}

async function loadTable(name, optional = false) {
  const response = await fetch(new URL(`./calculator/${name}.json`, import.meta.url));
  if (optional && response.status === 404) return {};
  if (!response.ok) throw new Error("Hesaplayıcı verisi yüklenemedi.");
  return response.json();
}

export function loadCatalog() {
  const tables = ["institutions", "articles"];
  catalogRequest ??= Promise.all([loadRankingSnapshot(), ...tables.map(name => loadTable(name)),
    loadTable("article-window", true), loadTable("history-model", true), loadTable("leiden-citations", true),
    loadTable("award-affiliations", true)])
    .then(files => prepareCatalog(...files)).catch(error => {
      catalogRequest = null;
      throw error;
    });
  return catalogRequest;
}

function findByDomain(domain, schools) {
  const matches = schools.flatMap(entry => {
    const relevant = entry.domains.filter(site => domain === site || domain.endsWith("." + site));
    return relevant.length ? [{ entry, length: Math.max(...relevant.map(site => site.length)) }] : [];
  }).sort((a, b) => b.length - a.length);
  return matches.filter(match => match.length === matches[0].length).map(match => match.entry.school);
}

function nameMatch(query, entry) {
  if (entry.keys.includes(query)) return 3;
  if (entry.address && (entry.address === query || query.length >= 12 && entry.address.includes(query))) return 2;
  if (query.length < 3) return 0;
  const words = query.split(" ").filter(word => !generic.has(word) && word.length > 1);
  if (!words.length) return 0;
  const listed = entry.keys.some(key => {
    const nameWords = key.split(" ");
    return words.every(word => nameWords.some(candidate => candidate === word || word.length >= 4 && candidate.startsWith(word)) ||
      entry.places.split(" ").includes(word)) && words.some(word => nameWords.some(candidate => candidate.startsWith(word)));
  });
  return listed ? 1 : 0;
}

async function readSource(url, signal, timeoutMs = 5500) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`Kaynak yanıtı ${response.status}`);
  return response.json();
}

function rorInstitution(item) {
  const names = item.names ?? [];
  const name = names.find(entry => entry.types.includes("ror_display"))?.value;
  const ror = item.id?.match(/^https:\/\/ror\.org\/([0-9a-z]{9})$/)?.[0];
  if (!name || !ror || !item.types?.includes("education") || item.status !== "active") return null;
  const location = item.locations?.[0]?.geonames_details;
  const domains = (item.domains ?? []).concat((item.links ?? []).filter(link => link.type === "website").map(link => link.value))
    .map(domainOf).filter(Boolean);
  return {
    id: ror,
    name,
    aliases: names.map(entry => entry.value),
    acronyms: names.filter(entry => entry.types?.includes("acronym")).map(entry => normalize(entry.value)),
    domain: domains[0],
    domains,
    country: location?.country_name ?? "",
    geography: { city: location?.name, region: location?.country_subdivision_name, countryCode: location?.country_code },
    externalIds: { ror },
    identitySource: { label: "Research Organization Registry", url: ror },
    the: null,
    qs: null,
    atlas: null
  };
}

function descriptiveName(value) {
  const [primary] = String(value ?? "").split(/\s+[–—]\s+/, 1);
  const key = normalize(primary).replace(/^universite (?:of )?/, "");
  return key.split(" ").length >= 4 ? key : "";
}

function recognizedRor(record, catalog) {
  const sameId = catalog.schools.find(({school}) => school.externalIds?.ror?.split("/").at(-1) === record.id.split("/").at(-1));
  if (sameId) return sameId.school;
  const names = new Set([...searchKeys(record), ...record.aliases.map(descriptiveName)].filter(name => name.length >= 5));
  const countryKey = value => normalize(value).replace(/^the /, "").replace(/^turkey$/, "turkiye")
    .replace(/^united states of america$/, "united states");
  const country = countryKey(record.country);
  const matches = catalog.schools.filter(({school, keys}) =>
    country && countryKey(school.country) === country && (keys.some(key => names.has(key)) || names.has(descriptiveName(school.name)) ||
      record.acronyms.some(acronym => acronym.length >= 3 && acronym === normalize(school.name))));
  return matches.length === 1 ? matches[0].school : null;
}

async function rorSearch(raw, domain, catalog, signal) {
  const url = new URL(rorDirectory);
  if (domain) url.searchParams.set("query.advanced", `domains:"${domain}"`);
  else url.searchParams.set("query", raw);
  try {
    const data = await readSource(url, signal);
    const records = (data.items ?? []).map(rorInstitution).filter(Boolean);
    return records.flatMap(record => {
      const keys = searchKeys(record);
      if (domain ? !record.domains.some(site => site === domain || domain.endsWith("." + site))
        : nameMatch(normalize(raw), { keys, places: normalize([record.geography?.city, record.country].join(" ")), address: "" }) === 0) return [];
      const known = recognizedRor(record, catalog);
      return [known ? { ...known, domain: known.domain || record.domain, identitySource: record.identitySource,
        aliases: [...new Set([...(known.aliases ?? []), ...record.aliases])],
        externalIds: { ...known.externalIds, ror: record.id } } : record];
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}

export async function findInstitutions(query, catalog, {signal} = {}) {
  const raw = query.trim();
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(raw) && !/^https?:\/\//i.test(raw)) return [];
  const key = normalize(raw);
  if (key.length < 2) return [];
  const domain = domainOf(raw);
  if (domain) {
    const matches = findByDomain(domain, catalog.schools);
    return matches.length ? matches.slice(0, resultLimit) : (await rorSearch(raw, domain, catalog, signal)).slice(0, resultLimit);
  }
  const matches = catalog.schools.map(entry => ({ institution: entry.school, rating: nameMatch(key, entry) }))
    .filter(row => row.rating > 0).sort((a, b) => b.rating - a.rating || a.institution.name.localeCompare(b.institution.name, "tr"));
  const exact = matches.filter(match => match.rating === 3).map(match => match.institution);
  if (exact.length) return exact.slice(0, resultLimit);
  const live = await rorSearch(raw, null, catalog, signal);
  const combined = new Map([...matches.map(match => match.institution), ...live].map(school => [school.id, school]));
  return [...combined.values()].slice(0, resultLimit);
}

function articleQuery(identity, endYear = windowEnd) {
  const url = new URL(openAlex + "/works");
  url.searchParams.set("filter", `${identity},type:article,from_publication_date:${windowStart}-01-01,to_publication_date:${endYear}-12-31`);
  url.searchParams.set("per_page", "1");
  url.searchParams.set("select", "id");
  return url;
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function makeArticleEvidence(count, url, institutionId, endYear, priorLinks = []) {
  const links = [...priorLinks];
  if (url) links.push({ label: "OpenAlex · Filtreli makale sorgusu", url });
  if (institutionId) links.push({ label: "OpenAlex · Kurum profili", url: `https://openalex.org/${institutionId}` });
  const complete = endYear === windowEnd;
  const period = `${windowStart}–${endYear}`;
  const value = `${number.format(count)} makale (${period})${complete ? "" : ` · ${windowEnd} sayımı bekleniyor`}`;
  return { count, institutionId, complete, value, sources: links };
}

function publishedArticles(entry, endYear = windowEnd) {
  if (!Array.isArray(entry)) return null;
  const [count, institutionId] = entry;
  if (!validCount(count) || typeof institutionId !== "string" || !/^I\d+$/.test(institutionId)) return null;
  return makeArticleEvidence(count, articleQuery(`institutions.id:${institutionId}`, endYear).href, institutionId, endYear);
}

function atlasLinks(institution, id) {
  return (institution.atlas?.evidence?.[id] ?? []).map(source => ({
    label: source.text || sources[id], url: source.url,
  }));
}

async function articlesFor(institution, catalog, signal) {
  const current = publishedArticles(catalog.articleWindow[institution.id]);
  if (current) return current;
  const archive = publishedArticles(catalog.publicationSnapshot[institution.id], previousArticleEnd);
  const data = await verifiedInstitutionFeed("publications", institution, signal, 12500);
  const live = data && publishedArticles([data.count, data.institutionId]);
  if (live) return live;
  const atlasCount = institution.atlas?.raw?.articleCount;
  return validCount(atlasCount)
    ? makeArticleEvidence(atlasCount, null, null, previousArticleEnd, atlasLinks(institution, "articles"))
    : archive;
}

async function verifiedInstitutionFeed(route, institution, signal, timeoutMs) {
  const reference = institution.externalIds?.ror?.split("/").at(-1);
  const url = new URL(`/api/${route}`, import.meta.url);
  url.searchParams.set("id", institution.id);
  if (reference) url.searchParams.set("ror", reference);
  try {
    return await readSource(url, signal, timeoutMs);
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

function patentsFor(institution, window) {
  const period = `${windowStart}–${windowEnd}`;
  const historic = institution.atlas?.raw?.patentFamilies;
  const complete = window?.complete === true;
  const references = [...(window?.sources ?? []), ...(window?.coverage ?? [])];
  if (validCount(window?.count) && (complete || window.count > 0 && (!validCount(historic) || window.count >= historic))) {
    const value = window.value ?? (complete
      ? `${number.format(window.count)} tekil patent ailesi (${period})`
      : `${period} döneminde en az ${number.format(window.count)} tekil patent ailesi`);
    const observed = Array.isArray(window.years) && window.years.length
      ? `Bulunan kayıtların yılları ${[...new Set(window.years)].sort((a,b) => a-b).join(", ")}` : "";
    const scope = window.displayScope ?? (complete ? "" : observed);
    return { count: window.count, complete, value: [value, scope].filter(Boolean).join(" · "), sources: references };
  }
  if (!validCount(historic) || historic === 0) {
    return window ? {
      count: null, complete: false,
      value: window.documentCount > 0 ? `${number.format(window.documentCount)} tescil belgesi · Aile eşleştirmesi kısmi` : "Tescil ailesi teyit bekliyor",
      sources: references
    } : null;
  }
  return {
    count: historic, complete: false, value: `${windowEnd} yılında doğrulanan en az ${number.format(historic)} aile · ${period} alt sınırı`,
    sources: [...atlasLinks(institution, "patents"), ...references],
  };
}

function campusResult(campus, raw, normalization) {
  if (!campus?.sources?.length) return null;
  const relevant = campus.sources.filter(item => Object.hasOwn(normalization.campusWeights, item.id));
  const found = new Set(relevant.filter(item => item.verified === true).map(item => item.id));
  const previous = raw?.campus ?? {};
  const available = [];
  let lower = 0;
  let upper = 1;
  for (const [id, weight] of Object.entries(normalization.campusWeights)) {
    if (found.has(id) || previous[id] === "yes" || previous[id] === true) {
      lower += weight / 100;
      available.push(normalization.campusLabels[id]);
    } else if (previous[id] === "no" || previous[id] === false) upper -= weight / 100;
  }
  const status = upper - lower < 1e-9 ? "verified" : available.length ? "partial" : "unknown";
  const names = available.length ? available.join(", ") : "İncelenmek üzere kaynaklar bulundu";
  const links = relevant.map(item => ({ label: item.label, url: item.url, excerpt: item.excerpt }));
  return { lower, upper, status, value: names, links };
}

function evidenceValue(id, raw, normalization) {
  const formatted = value => Number.isFinite(value) ? number.format(value) : null;
  if (!raw) return null;
  switch (id) {
    case "campus": {
      const fields = {housing: "Yurt", sports: "Spor", labs: "Laboratuvar", tech: "Yüksek teknoloji", park: "Teknopark", fund: "Girişimci fonu"};
      const confirmed = Object.entries(fields).filter(([key]) => ["yes", true].includes(raw.campus?.[key])).map(([, label]) => label);
      const absent = Object.entries(fields).filter(([key]) => ["no", false].includes(raw.campus?.[key])).map(([, label]) => label);
      return [confirmed.join(", "), absent.length ? `Yokluğu belgelenen alanlar · ${absent.join(", ")}` : ""].filter(Boolean).join(" · ") || null;
    }
    case "citations": return Number.isFinite(raw.citationRate) ? `%${formatted(raw.citationRate * 100)} · üst %10’luk dilim` : null;
    case "research": return Number.isFinite(raw.researchScore) ? `${formatted(raw.researchScore)}/100` : null;
    case "facilities": return Number.isFinite(raw.facilityLevel) ? `Düzey ${formatted(raw.facilityLevel)}/${normalization.facilityLevels.length - 1}` : null;
    case "awards": return Number.isFinite(raw.awardCount) ? `${formatted(raw.awardCount)} araştırmacı` : null;
    default: return null;
  }
}

function scoreRange(institution, catalog, articles, patents, campus) {
  const research = institution.the?.environment ?? institution.the?.research;
  const citationRate = institution.citations?.rate;
  const raw = institution.atlas?.raw ?? { researchScore: research, citationRate };
  return catalog.model.weights.map(({ id, label, weight }) => {
    let limits = institution.atlas?.coverage?.[id] ?? { lower: 0, upper: 1, status: "unknown" };
    let links = atlasLinks(institution, id);
    let value;
    let statusNote;
    if (!institution.atlas && id === "research" && Number.isFinite(research)) {
      const amount = clamp(research / 100, 0, 1);
      limits = { lower: amount, upper: amount, status: "verified" };
    }
    if (id === "research" && limits.status !== "unknown" && institution.the?.url && !links.length) {
      links = [{ label: sources.research, url: institution.the.url }];
    }
    if (!institution.atlas && id === "citations" && Number.isFinite(citationRate) &&
        institution.citations.publications >= catalog.normalization.citationMinPublications) {
      const amount = clamp(citationRate / catalog.normalization.citationCap, 0, 1);
      limits = { lower: amount, upper: amount, status: "verified" };
      links = [{ label: sources.citations, url: institution.citations.url }];
    }
    const isVolume = id === "articles" || id === "patents";
    if (isVolume) {
      const isArticle = id === "articles";
      const volume = isArticle ? articles : patents;
      limits = { lower: 0, upper: 1, status: "unknown" };
      links = [];
      if (volume && validCount(volume.count)) {
        const trainingYears = isArticle ? previousArticleYears : 1;
        const cap = isArticle ? catalog.normalization.articleCap : catalog.normalization.patentCap;
        const equivalentCount = volume.count * trainingYears / windowYears;
        const amount = Math.min(1, Math.log1p(equivalentCount) / Math.log1p(cap));
        limits = { lower: amount, upper: volume.complete ? amount : 1, status: volume.complete ? "verified" : "partial" };
        value = volume.value;
        links = volume.sources;
      } else if (volume) {
        value = volume.value;
        links = volume.sources;
      }
    }
    if (id === "articles" && limits.status === "unknown" && Number.isFinite(institution.citations?.publications)) {
      value = `${number.format(institution.citations.publications)} yayın (Leiden, 2021–2024)`;
      statusNote = "Referans hacim · OpenAlex makale puanı bekliyor";
      links = [{ label: sources.citations, url: institution.citations.url }];
    }
    if (id === "campus") {
      const live = campusResult(campus, raw, catalog.normalization);
      if (live) {
        limits = live;
        value = live.value;
        links = [...new Map([...links, ...live.links].map(item => [JSON.stringify([item.url, item.label]), item])).values()];
      }
    }
    if (id === "facilities") {
      const confirmed = (campus?.sources ?? []).filter(item => item.verified === true && advancedSpecialties.has(item.specialty));
      if (confirmed.length) {
        const levels = catalog.normalization.facilityLevels;
        const facilityFloor = levels[1] / levels.at(-1);
        if (facilityFloor > limits.lower) {
          limits = { lower: facilityFloor, upper: Math.max(facilityFloor, limits.upper), status: "partial" };
          value = `En az düzey 1/${levels.length - 1}`;
        }
        links = [...new Map([...links, ...confirmed].map(item => [JSON.stringify([item.url, item.label]), item])).values()];
      }
    }
    if (id === "awards" && institution.awards?.length) {
      const count = institution.awards.length;
      const levels = catalog.normalization.awardLevels;
      const awardFloor = levels[Math.min(count, levels.length - 1)] / levels.at(-1);
      if (awardFloor > limits.lower) {
        limits = { lower: awardFloor, upper: Math.max(awardFloor, limits.upper), status: "partial" };
        value = `En az ${number.format(count)} güncel araştırmacı`;
      }
      links = [...links, ...institution.awards.flatMap(award => [
        { label: `${award.person} · Üniversite görevi`, url: award.affiliationUrl },
        { label: `${award.prize} ${award.year}`, url: award.prizeUrl }
      ])];
    }
    const maxPoints = 100 * weight;
    const points = limits.lower * maxPoints;
    const possible = limits.upper * maxPoints;
    const status = statusNote ?? { verified: "Teyit edildi", partial: "Kısmi kanıt", unknown: "Teyit bekliyor" }[limits.status];
    const scored = limits.status !== "unknown";
    return { label, value: value ?? (scored ? evidenceValue(id, raw, catalog.normalization) ?? "Belgelenen gösterge" : "—"),
      status, points, maxPoints, possible, scored, sources: links };
  });
}

function currentRank(history, provider) {
  return overallHistory(history?.observations, provider).find(row => row.year === rankingYear);
}

export async function estimateInstitution(foundInstitution, catalog, {signal} = {}) {
  const [articles, research, history] = await Promise.all([
    articlesFor(foundInstitution, catalog, signal),
    verifiedInstitutionFeed("research", foundInstitution, signal, 24500),
    verifiedInstitutionFeed("ranking-history", foundInstitution, signal, 6500)
  ]);
  const currentQS = currentRank(history, "QS");
  const currentTHE = currentRank(history, "THE");
  const institution = { ...foundInstitution };
  const identity = research?.identity;
  if (identity?.ror) {
    institution.externalIds = { ...institution.externalIds, ror: identity.ror };
    institution.domain ||= domainOf(identity.domain);
    institution.aliases = [...new Set([...(institution.aliases ?? []), ...(identity.aliases ?? [])])];
    institution.identitySource ||= { label: "Research Organization Registry", url: identity.ror };
  }
  institution.citations ??= findLeidenCitations(institution, catalog.leidenCitations);
  institution.awards = findAwardAffiliations(institution, catalog.awardAffiliations);
  if (currentQS) institution.qs = { label: currentQS.label, url: currentQS.url };
  if (currentTHE) {
    institution.the = { ...institution.the, rank: currentTHE.label, url: currentTHE.url,
      position: currentTHE.high === null ? currentTHE.low : rankMidpoint(currentTHE) };
  }
  const patents = patentsFor(institution, research?.patents);
  const completeVolumes = articles?.complete === true && patents?.complete === true;
  const rubric = scoreRange(institution, catalog, articles, patents, research?.campus);
  const score = rubric.reduce((sum, evidence) => sum + evidence.points, 0);
  const potential = rubric.reduce((sum, evidence) => sum + evidence.possible, 0);
  const complete = completeVolumes && potential - score < 1e-9;
  const coverage = complete ? 100 : Math.round(clamp(100 - (potential - score), 0, 99));
  const evidence = rubric.map(({possible, scored, ...details}) => ({ ...details, points: scored ? details.points : null }));
  const published = Object.values(catalog.estimates).find(entry => entry.schoolId === institution.id);
  const base = { institution, score, coverage, evidence, published, history, forecastVersion: catalog.version,
    validationMAE: catalog.validation.countryHoldout.rubric.midpointMAE, estimate: null, range: null,
    historical: null, reason: null };
  const position = institution.the?.position;
  const { model } = catalog;
  const round = (rank, direction = Math.round) => Math.max(1, direction(rank / model.displayIncrement) * model.displayIncrement);
  const privateValues = typeof institution.private === "boolean" ? [institution.private] : [false, true];
  const rankBounds = positions => {
    const bounds = positions.flatMap(thePosition => {
      const [peerMin, peerMax] = supportedInterval(model, thePosition);
      return privateValues.flatMap(privateCampus => [score, potential].map(rubricScore =>
        rankAt(model, thePosition, clamp(rubricScore, peerMin, peerMax), privateCampus)));
    });
    return [round(Math.min(...bounds), Math.floor), round(Math.max(...bounds), Math.ceil)];
  };

  if (!parseHistoryRank(institution.qs?.label)) {
    const qs = historyForecast(history?.observations, catalog.historyModel, { provider: "QS", targetYear: rankingYear });
    if (Number.isFinite(qs?.point)) base.historical = { forecast: qs, range: [qs.low, qs.high] };
    if (!Number.isFinite(position) && !base.historical) {
      const the = historyForecast(history?.observations, catalog.historyModel, { provider: "THE", targetYear: rankingYear });
      if (Number.isFinite(the?.point)) {
        base.historical = { forecast: the, range: rankBounds([the.low, the.point, the.high]) };
      } else if (the || qs) {
        base.reason = "Geçmiş sıralama kaydı var. Üst sınırı açık bantlar ve doğrulanmamış tahmin ufukları sıra aralığı hesabına alınmıyor.";
      } else {
        const archiveAvailable = ["QS", "THE"].every(provider => [0, 1, 2, 3]
          .every(gap => Object.hasOwn(history?.sources?.[provider] ?? {}, rankingYear - gap)));
        base.reason = archiveAvailable ? "2024–2027 genel listelerinde tahmine girecek sayısal QS veya THE kaydı bulunamadı."
          : "Güncel sayısal sıralama girdisi bulunamadı. Geçmiş arşiv bu sorguda tam olarak doğrulanamadı.";
      }
    }
  }
  if (!Number.isFinite(position)) return base;
  const [peerMin, peerMax] = supportedInterval(model, position);
  const range = complete && privateValues.length === 1 ? null : rankBounds([position]);
  const estimate = completeVolumes && privateValues.length === 1 && (institution.atlas || complete)
    ? round(rankAt(model, position, clamp(score, peerMin, peerMax), institution.private)) : null;
  const reason = privateValues.length > 1 ? "Kamu veya özel statüsü teyit edilemediği için hesap iki olasılığı da kapsıyor." : null;
  return { ...base, estimate, range, reason };
}
