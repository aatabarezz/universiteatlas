function applicantKey(name) {
  return String(name ?? "").normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replaceAll("ı", "i")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function applicantKeys(institution) {
  const keys = new Set();
  const names = [institution.name, ...(institution.aliases ?? [])];
  const initials = names.filter(name => typeof name === "string" && /^[A-Z][A-Z0-9]{1,7}$/.test(name)).map(applicantKey);
  const country = institution.countryCode;
  for (const name of names) {
    const key = applicantKey(name);
    if (key.length < 9 || key.split(" ").length < 2) continue;
    keys.add(key);
    keys.add(key.replace(/\s+rektorlugu$/, ""));
    if (!key.endsWith(" rektorlugu")) keys.add(key + " rektorlugu");
    if (!country) continue;
    for (const initial of initials) keys.add(`${key} ${initial}`);
    if (country === "GB") {
      const canonical = key.replace(/^the /, "");
      keys.add(canonical);
      keys.add(`the ${canonical}`);
      if (canonical.startsWith("university of ")) {
        keys.add(`the university court of the ${canonical}`);
        keys.add(`the chancellor masters and scholars of the ${canonical}`);
      }
    }
  }
  return keys;
}

function docdbId(value) {
  return String(value ?? "").match(/(?:^|DOCDB:|\/)([0-9]+)$/i)?.[1];
}

const officeLabels = { US: "USPTO", EP: "EPO", TR: "TÜRKPATENT" };
const officeSources = {
  EP: "https://www.epo.org/en/searching-for-patents/data/web-services/ops",
  US: "https://data.uspto.gov/apis/patent-file-wrapper/search",
  TR: "https://www.turkpatent.gov.tr/bultenler"
};

function archiveMatches(institution, index) {
  const matches = new Map();
  for (const key of applicantKeys(institution)) {
    for (const position of Object.hasOwn(index.applicants, key) ? index.applicants[key] : []) {
      const record = index.records[position];
      if (!record || !/^202[1-5]-\d{2}-\d{2}$/.test(record.date)) continue;
      const applicantCountries = Object.entries(record.applicantCountries ?? {})
        .filter(([name]) => applicantKey(name) === key).flatMap(([, countries]) => countries);
      const countries = applicantCountries.length ? applicantCountries : record.country ? [record.country] : [];
      if (institution.countryCode && countries.length && !countries.includes(institution.countryCode)) continue;
      matches.set(record.id, record);
    }
  }
  return [...matches.values()];
}

function publicationKey(record) {
  // ODP may supply the grant number without a kind code.
  const id = record.id?.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!id || !Object.hasOwn(officeLabels, record.office) || !/^202[1-5]-\d{2}-\d{2}$/.test(record.date)) return null;
  const number = id.match(/^(?:EP|TR|US)?(\d+)(?:B[12]?)?$/)?.[1];
  return number ? record.office + number : null;
}

function mergeDocuments(groups) {
  const documents = new Map();
  for (const records of groups) {
    for (const record of records) {
      const key = publicationKey(record);
      if (!key) continue;
      const entry = documents.get(key) ?? { record, families: new Set() };
      const family = docdbId(record.familyId);
      if (family) entry.families.add(family);
      if (record.familyConflict) entry.familyConflict = true;
      documents.set(key, entry);
    }
  }
  return [...documents.values()].sort((a, b) => b.record.date.localeCompare(a.record.date));
}

function sourceCoverage(ops, odp) {
  return Object.entries(officeLabels).map(([office, label]) => {
    const docdb = ops.officeResults?.[office];
    const docdbSearched = ops.coveredOffices?.includes(office);
    const odpSearched = office === "US" && (odp.status === "partial" || odp.status === "no_match");
    const via = [docdbSearched ? "DOCDB" : "", odpSearched ? "ODP" : ""].filter(Boolean);
    const partial = Boolean(docdbSearched &&
      (docdb?.status !== "searched" || docdb?.unconfirmedOwners || docdb?.unresolvedRows) ||
      odpSearched && odp.status === "partial");
    const noAccess = !via.length && ops.status === "not-configured" && (office !== "US" || odp.status === "not_configured");
    const status = via.length ? partial ? "partial" : "searched" : noAccess ? "not_configured" : "unavailable";
    const summary = via.length ? via.join(" ve ") + (partial ? " kısmi" : " tarandı")
      : noAccess ? "Arşiv · canlı erişim tanımlı değil" : "Arşiv · canlı sorgu tamamlanamadı";
    return { office, label: `${label} · ${summary}`, status, via: via.length ? via : ["archive"],
      url: docdbSearched && !odpSearched ? officeSources.EP : officeSources[office] };
  });
}

export async function patentRecords(institution, index, live, linked) {
  const archive = archiveMatches(institution, index);
  const linkedRecords = linked?.records ?? [];
  const unavailable = () => ({ status: "unavailable", records: [] });
  const [ops, odp] = await Promise.all([
    live.ops.catch(unavailable),
    live.odp.catch(unavailable)
  ]);
  // Live sources take precedence for the document, while a family reference can come
  // from either source. A disputed family reference contributes no points.
  const merged = mergeDocuments([ops.records, odp.records, linkedRecords, archive]);
  const records = merged.map(entry => entry.record);
  const families = new Set(merged.flatMap(({families, familyConflict}) => !familyConflict && families.size === 1 ? [...families] : []));
  const offices = new Map();
  for (const record of records) {
    const office = offices.get(record.office) ?? { count: 0, url: record.url };
    office.count++;
    offices.set(record.office, office);
  }
  const years = [...new Set(records.map(record => Number(record.date.slice(0, 4))))].sort((a, b) => a - b);
  const docs = records.length;
  const detail = [...offices.entries()].map(([office, value]) => `${officeLabels[office]} ${value.count}`).join(", ");
  const sources = [...offices.entries()].map(([office, value]) => ({
    label: `${officeLabels[office]} · Tescil örneği`, url: value.url
  }));
  if (linkedRecords.length) sources.push({ label: "EPO Linked Open EP Data · Arşiv · CC BY 4.0",
    url: "https://www.epo.org/en/searching-for-patents/data/linked-open-data" });
  for (const owner of linked?.applicantSources ?? []) {
    sources.push({ label: `${owner.name} · Hak sahibi doğrulaması`, url: owner.url });
  }
  const coverage = sourceCoverage(ops, odp);
  return {
    count: families.size || null, documentCount: docs, complete: false, years,
    value: families.size ? `2021–2025 için en az ${families.size} DOCDB ailesi · ${docs} tescil belgesi (${detail})` : null,
    displayScope: years.length ? `Kayıt bulunan yıllar ${years.join(", ")}` : null,
    sources, coverage,
    // The public response exposes aggregate live figures and primary record links.
    // The original archive remains available for checking earlier results.
    records: archive.sort((a, b) => b.date.localeCompare(a.date))
  };
}
