import { loadCatalog, findInstitutions, estimateInstitution } from "./calculator-data.mjs";

const root = document.querySelector("[data-calculator]");
const form = root.querySelector("form");
const queryField = form.querySelector("input");
const submit = form.querySelector("button");
const status = root.querySelector("[data-calculator-status]");
const matchesBox = root.querySelector(".calculator-choice");
const matchesField = matchesBox.querySelector("select");
const result = root.querySelector("[data-calculator-result]");
const number = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const countryNames = new Intl.DisplayNames(["tr"], { type: "region", fallback: "none" });
let catalogTask;
let activeRequest;
let matches = [];

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function sourceLink(source, label = source?.label) {
  if (typeof source?.url !== "string" || !source.url) return null;
  try {
    const url = new URL(source.url, document.baseURI);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const link = element("a", label || url.hostname);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  } catch {
    return null;
  }
}

function addDatum(summary, label, value, emphasize = false) {
  const entry = element("div");
  if (emphasize) entry.className = "calculator-estimate";
  const data = element("dd");
  data.append(value);
  entry.append(element("dt", label), data);
  summary.append(entry);
}

function makeEvidence(rows) {
  const section = document.createDocumentFragment();
  section.append(element("h4", "Rubrik kanıtları"));
  const table = element("table");
  table.className = "calculator-evidence";
  table.setAttribute("role", "table");
  const heading = element("thead");
  const body = element("tbody");
  heading.setAttribute("role", "rowgroup");
  body.setAttribute("role", "rowgroup");
  const header = element("tr");
  header.setAttribute("role", "row");
  const columns = ["Gösterge", "Ölçüm", "Puan", "Kaynak"];
  for (const name of columns) {
    const cell = element("th", name);
    cell.scope = "col";
    cell.setAttribute("role", "columnheader");
    header.append(cell);
  }
  heading.append(header);
  for (const item of rows) {
    const row = element("tr");
    row.setAttribute("role", "row");
    const criteria = element("th", item.label);
    criteria.scope = "row";
    criteria.setAttribute("role", "rowheader");
    const measurement = element("td", item.value ?? "Veri yok");
    if (item.status && item.status !== item.value) measurement.append(element("small", item.status));
    const measured = Number.isFinite(item.points) ? number.format(item.points) : "—";
    const points = Number.isFinite(item.maxPoints) ? `${measured} / ${number.format(item.maxPoints)}` : "—";
    const score = element("td", points);
    const sources = element("td");
    const links = (item.sources ?? []).map(source => {
      const link = sourceLink(source);
      if (!link || !source.excerpt) return link;
      const citation = element("div");
      citation.append(link, element("small", source.excerpt));
      return citation;
    }).filter(Boolean);
    if (links.length) {
      const list = element("div");
      list.className = "calculator-evidence-links";
      list.append(...links);
      sources.append(list);
    } else {
      sources.textContent = "—";
    }
    for (const [index, cell] of [measurement, score, sources].entries()) {
      cell.setAttribute("role", "cell");
      cell.dataset.label = columns[index + 1];
    }
    row.append(criteria, measurement, score, sources);
    body.append(row);
  }
  table.append(heading, body);
  section.append(table);
  return section;
}

function countryName(country) {
  if (!country) return "";
  const iso = country.toUpperCase();
  return /^[A-Z]{2}$/.test(iso) ? countryNames.of(iso) ?? country : country === "Turkey" ? "Türkiye" : country;
}

function locations(institution) {
  const { geography, country, domain } = institution;
  const parts = typeof geography === "string" ? [geography] : Array.isArray(geography) ? geography
    : geography ? [geography.city, geography.region] : [];
  return [...new Set([...parts, countryName(country), domain].filter(Boolean))].join(" · ");
}

function displayName(institution) {
  return institution.atlas?.name || institution.name;
}

function historyTable(history, institution) {
  const section = element("section");
  section.setAttribute("aria-labelledby", "calculator-history-title");
  const title = element("h4", "Genel dünya sıralaması · 2024–2027");
  title.id = "calculator-history-title";
  const table = element("table");
  table.className = "calculator-history";
  const head = table.createTHead().insertRow();
  for (const label of ["Yıl", "QS", "THE"]) {
    const column = element("th", label);
    column.scope = "col";
    head.append(column);
  }
  const body = table.createTBody();
  const catalogRanks = { QS: { label: institution.qs?.label, url: institution.qs?.url },
    THE: { label: institution.the?.rank, url: institution.the?.url } };
  for (const year of [2027, 2026, 2025, 2024]) {
    const row = body.insertRow();
    const heading = element("th", year);
    heading.scope = "row";
    row.append(heading);
    for (const provider of ["QS", "THE"]) {
      const cell = row.insertCell();
      const source = history?.sources?.[provider]?.[year];
      const archived = history?.observations?.find(record => record.provider === provider && record.year === year);
      const known = year === 2027 && catalogRanks[provider].label != null ? catalogRanks[provider] : null;
      const grade = archived ?? known;
      const label = grade?.label != null ? String(grade.label) : source ? "Kayıt yok" : "Arşiv yüklenemedi";
      cell.append(sourceLink({ url: grade?.url ?? source }, label) ?? label);
    }
  }
  const footnote = element("p", "Tablo genel dünya sıralamasını kapsar. Reporter, THE’de sayısal sırası yayımlanmayan kurumu gösterir. Bölge ve alan sıralamaları ayrı endekslerdir.");
  footnote.className = "calculator-note";
  section.append(title, table, footnote);
  return section;
}

const formatRange = range => range.map(value => integer.format(value)).join("–");

function historyNote({ forecast }) {
  const provider = forecast.provider;
  const stats = forecast.validation.validation.selected;
  const text = [
    `Geçmiş sıra dayanağı ${provider} ${forecast.basisYear} (${forecast.basis.label}).`,
    provider === "THE" && `THE geçmişinden tahmin edilen ${formatRange([forecast.low, forecast.high])} bandı rubrikle QS ölçeğine çevrildi. Bu dönüşüm aralığının birleşik kapsaması ölçülmedi.`,
    `${forecast.validation.testYear} testinde ${integer.format(stats.count)} kurumda tahminin resmî ${provider} bandına ortalama uzaklığı ${number.format(stats.distanceToBandMAE)} sıraydı. Test, sayısal ve kapalı bandı iki edisyonda da yayımlanan kurumları kapsıyor.`
  ].filter(Boolean).join(" ");
  const note = element("p", text);
  note.className = "calculator-note";
  return note;
}

function renderResult({ institution, estimate, range, score, coverage, evidence, reason, published, history, historical, forecastVersion, validationMAE }) {
  const title = element("h3", displayName(institution));
  title.id = "calculator-result-title";
  title.tabIndex = -1;
  const identity = element("p", locations(institution));
  identity.className = "calculator-identity";
  const identitySource = sourceLink(institution.identitySource);
  if (identitySource) {
    if (identity.textContent) identity.append(" · ");
    identity.append(identitySource);
  }

  const summary = element("dl");
  summary.className = "calculator-summary";
  const displayEstimate = published?.rank ?? estimate;
  const hasEstimate = Number.isFinite(displayEstimate) && displayEstimate > 0;
  const validRange = Array.isArray(range) && range.length === 2
    && range.every(value => Number.isFinite(value) && value > 0) && range[0] <= range[1];
  if (hasEstimate) addDatum(summary, published ? "Grafik ve tablodaki tahmini QS" : "Tahmini QS sırası", "≈" + integer.format(displayEstimate), true);
  if (validRange) addDatum(summary, "Canlı kanıta göre QS aralığı", formatRange(range), !hasEstimate);
  if (historical) {
    const provider = historical.forecast.provider;
    const label = provider === "QS" ? "QS geçmişinden tahmin" : "THE geçmişinden QS aralığı";
    const band = formatRange(historical.range);
    const value = provider === "QS" ? `≈${integer.format(historical.forecast.point)} (${band})` : band;
    addDatum(summary, label, value, !hasEstimate && !validRange);
  }
  const qs = institution.qs;
  if (!hasEstimate && !validRange && !historical && qs?.label == null) addDatum(summary, "Tahmini QS sırası", "Hesaplanamadı", true);
  if (qs?.label != null) {
    addDatum(summary, "Resmî QS 2027", sourceLink(qs, String(qs.label)) ?? String(qs.label), !hasEstimate && !validRange && !historical);
  } else {
    addDatum(summary, "Resmî QS 2027", history?.sources?.QS?.[2027] ? "Kayıt yok" : "Katalogda kayıt yok");
  }
  const the = institution.the;
  if (the?.rank != null) {
    const band = typeof the.rank === "number" ? integer.format(the.rank) : the.rank;
    addDatum(summary, "THE 2027", sourceLink(the, band) ?? band);
  } else {
    const record = history?.observations?.find(row => row.provider === "THE" && row.year === 2027);
    const label = record?.label ?? (history?.sources?.THE?.[2027] ? "Kayıt yok" : "Katalogda sıra yok");
    addDatum(summary, "THE 2027", sourceLink(record, label) ?? label);
  }
  if (Number.isFinite(score)) addDatum(summary, "Rubrik alt puanı", (coverage ? number.format(score) : "—") + " / 100");
  if (Number.isFinite(coverage)) addDatum(summary, "Kanıt kapsamı", "%" + number.format(coverage));

  result.replaceChildren(title);
  if (identity.textContent) result.append(identity);
  result.append(summary);
  if (reason) {
    const note = element("p", reason);
    note.className = "calculator-note";
    result.append(note);
  }
  if (hasEstimate || validRange) {
    const details = [
      published && `Grafik, Excel ve tablo ${forecastVersion} sürümünün 2021–2024 yayın ve 2025 patent girdilerini kullanıyor.`,
      validRange && "Canlı aralık, 2021–2025 döneminde eldeki kanıtın etkisini gösterir. Bu dönem için doğrulama tamamlanmadı.",
      `Ortak modelin tarihsel girdilerle yapılan ülke testinde ortalama mutlak hata ${number.format(validationMAE)} sıraydı.`
    ].filter(Boolean);
    const note = element("p", details.join(" "));
    note.className = "calculator-note";
    result.append(note);
  }
  if (historical) result.append(historyNote(historical));
  result.append(historyTable(history, institution));
  if (evidence?.length) result.append(makeEvidence(evidence));
  result.hidden = false;
  title.focus();
}

function setStatus(message, error = false) {
  status.toggleAttribute("data-error", error);
  status.textContent = message;
}

function getCatalog() {
  catalogTask ??= loadCatalog().catch(error => {
    catalogTask = null;
    throw error;
  });
  return catalogTask;
}

async function withRequest(message, update) {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  setStatus(message);
  try {
    const catalog = await getCatalog();
    if (!request.signal.aborted) await update(catalog, request.signal);
  } catch {
    if (!request.signal.aborted) setStatus("Veriler yüklenemedi. Aramayı yeniden deneyin.", true);
  } finally {
    if (activeRequest === request) activeRequest = null;
  }
}

async function showEstimate(institution, catalog, signal) {
  setStatus("Rubrik kanıtları hazırlanıyor…");
  const evaluation = await estimateInstitution(institution, catalog, { signal });
  if (signal.aborted) return;
  setStatus("");
  renderResult(evaluation);
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const query = queryField.value.trim();
  if (!query) {
    queryField.setCustomValidity("Üniversite adı veya web adresi yazın.");
    queryField.reportValidity();
    return;
  }
  matches = [];
  matchesBox.hidden = true;
  result.hidden = true;
  void withRequest("Üniversite aranıyor…", async (catalog, signal) => {
    const found = await findInstitutions(query, catalog, { signal });
    if (signal.aborted) return;
    matches = found;
    if (matches.length === 0) {
      setStatus("Katalogda eşleşme bulunamadı. Kurumun tam adını veya ana web adresini deneyin.");
    } else if (matches.length === 1) {
      await showEstimate(matches[0], catalog, signal);
    } else {
      const placeholder = element("option", "Bir üniversite seçin");
      placeholder.value = "";
      matchesField.replaceChildren(placeholder);
      matches.forEach((institution, index) => {
        const detail = locations(institution);
        const name = displayName(institution);
        const option = element("option", detail ? name + " · " + detail : name);
        option.value = String(index);
        matchesField.append(option);
      });
      setStatus(integer.format(matches.length) + " üniversite eşleşti.");
      matchesBox.hidden = false;
      matchesField.focus();
    }
  });
});

queryField.addEventListener("input", () => {
  queryField.setCustomValidity("");
  if (activeRequest) {
    activeRequest.abort();
    activeRequest = null;
    setStatus("");
  }
});
matchesField.addEventListener("change", () => {
  result.hidden = true;
  const institution = matchesField.value ? matches[Number(matchesField.value)] : null;
  if (institution) {
    void withRequest("Rubrik kanıtları hazırlanıyor…", (catalog, signal) => showEstimate(institution, catalog, signal));
  } else {
    activeRequest?.abort();
    setStatus("");
  }
});
submit.disabled = false;
