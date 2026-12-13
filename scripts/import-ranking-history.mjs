import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { historyCountry, historyNameKeys, parseHistoryRank } from "../worker/ranking-history.mjs";

const years = [2027, 2026, 2025, 2024];

function qsRankRow(row) {
  const link = row.title?.match(/<a href="(?:https:\/\/www\.topuniversities\.com)?\/universities\/([^"?#]+)"[^>]*>([^<]+)<\/a>/u);
  if (!link) throw new Error(`QS kurum profili bulunamadı: ${row.core_id}.`);
  return { id: String(row.core_id ?? ""), name: link[2].trim(), slug: link[1].split("/").filter(Boolean).at(-1),
    country: row.country, label: String(row.rank_display).trim() };
}

function theRankRow(row) {
  return {
    id: row.iid, name: row.name, slug: row.url?.split("/").at(-1), country: row.location,
    label: row.rank, aliases: row.aliases?.trim()
  };
}

function readRawEditions(pattern, provider) {
  if (!pattern.includes("{year}")) throw new Error(`${provider} dosya yoluna {year} eklenmeli.`);
  const qs = provider === "QS";
  return {
    years: Object.fromEntries(years.map(year => [year, JSON.parse(readFileSync(pattern.replace("{year}", year), "utf8"))
      .data.map(qs ? qsRankRow : theRankRow)])),
    sources: Object.fromEntries(years.map(year => [year, qs
      ? { url: `https://www.topuniversities.com/world-university-rankings/${year}` }
      : { official: `https://www.timeshighereducation.com/world-university-rankings/${year}/world-ranking` }]))
  };
}

function editionUrl(source, provider) {
  const url = new URL(provider === "QS" ? source.url : source.official);
  const host = provider === "QS" ? "www.topuniversities.com" : "www.timeshighereducation.com";
  if (url.protocol !== "https:" || url.host !== host || url.username || url.password) {
    throw new Error(`${provider} sıralama bağlantısı resmî kaynakla eşleşmiyor.`);
  }
  return url.href;
}

function archiveGroups(input, provider) {
  const groupsById = new Map();
  years.forEach((year, index) => {
    const rows = input.years?.[year];
    if (!Array.isArray(rows) || !rows.length) throw new Error(`${provider} ${year} arşivi yok.`);
    for (const row of rows) {
      if (!row.id || !row.name || !row.slug || typeof row.label !== "string" || !parseHistoryRank(row.label)) {
        throw new Error(`${provider} ${year} kayıt biçimi geçersiz: ${row.name ?? row.id}.`);
      }
      const group = groupsById.get(row.id) ?? {
        country: "", names: new Set(), officialNames: new Set(), slugs: new Set(), labels: years.map(() => null)
      };
      const country = historyCountry(row.country);
      if (group.labels[index] || (group.country && country && group.country !== country)) {
        throw new Error(`${provider} ${year} kurum kimliği çakışıyor: ${row.id}.`);
      }
      group.country ||= country;
      const officialNames = historyNameKeys([row.name]);
      const aliases = Array.isArray(row.aliases) ? row.aliases : [row.aliases];
      officialNames.forEach(name => group.officialNames.add(name));
      [...officialNames, ...historyNameKeys(aliases)].forEach(name => group.names.add(name));
      group.slugs.add(row.slug);
      group.labels[index] = row.label;
      groupsById.set(row.id, group);
    }
  });

  const groups = [...groupsById.values()];
  const groupsBySlug = new Map();
  for (const group of groups) {
    for (const slug of group.slugs) groupsBySlug.set(slug, [...(groupsBySlug.get(slug) ?? []), group]);
  }
  const mergedGroups = new Set();
  for (const matches of groupsBySlug.values()) {
    if (matches.length !== 2) continue;
    const [current, older] = matches;
    // A changed source ID can be linked when the official profile and exact name stay the same.
    if (!current.country || current.country !== older.country || mergedGroups.has(current) || mergedGroups.has(older) ||
        ![...current.officialNames].some(name => older.officialNames.has(name)) ||
        current.labels.some((label, index) => label && older.labels[index])) continue;
    for (const name of older.names) current.names.add(name);
    for (const slug of older.slugs) current.slugs.add(slug);
    current.labels = current.labels.map((label, index) => label ?? older.labels[index]);
    mergedGroups.add(older);
  }
  return groups.filter(group => !mergedGroups.has(group)).map(({ country, names, slugs, labels }) => ({
    country, names: [...names], slugs: [...slugs], labels
  }));
}

const raw = process.argv[2] === "--raw";
const [qsArchive, theArchive, output = fileURLToPath(new URL("../worker/ranking-history-index.json", import.meta.url))] = process.argv.slice(raw ? 3 : 2);
if (!qsArchive || !theArchive) {
  throw new Error('Kullanım: node scripts/import-ranking-history.mjs <qs-arşivi.json> <the-arşivi.json> [çıktı.json]\n' +
    'Ham girdiler için: node scripts/import-ranking-history.mjs --raw "qs-{year}.json" "the-{year}.json" [çıktı.json]');
}

const sources = {};
const providers = {};
for (const [provider, archive] of [["QS", qsArchive], ["THE", theArchive]]) {
  const input = raw ? readRawEditions(archive, provider) : JSON.parse(readFileSync(archive, "utf8"));
  sources[provider] = Object.fromEntries(years.map(year => [year, editionUrl(input.sources[year], provider)]));
  providers[provider] = archiveGroups(input, provider);
  console.log(`${provider} ${years.join(", ")} · ${providers[provider].length} kurum`);
}
writeFileSync(output, JSON.stringify({ years, sources, providers }) + "\n");
