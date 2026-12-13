import { loadRankingSnapshot } from "./ranking-data.mjs";

const ranked = document.querySelector("[data-ranking-rows]");
const validation = document.querySelector("[data-ranking-validation]");
const status = document.querySelector("[data-ranking-status]");
const integer = new Intl.NumberFormat("tr-TR", {maximumFractionDigits: 0});
const decimal = new Intl.NumberFormat("tr-TR", {maximumFractionDigits: 1});

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text !== null) node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function rankCell(record, rank, metric) {
  const cell = element("td", null, {role: "cell", "data-metric": metric});
  cell.append(record?.url?.startsWith("https://")
    ? element("a", rank, {href: record.url}) : rank ?? "—");
  return cell;
}

function rankingRow(name, estimate) {
  const row = element("tr", null, {role: "row", "data-estimate-school": estimate.schoolId});
  const slot = element("td", null, {role: "cell", class: "estimate-rank"});
  slot.append(element("data", `≈${integer.format(estimate.rank)}`, {value: estimate.rank}),
    element("small", "Tahmini QS"));
  row.append(element("th", name, {role: "rowheader", scope: "row"}),
    slot,
    rankCell(estimate.official, estimate.official?.label, "Resmî QS 2027"),
    rankCell(estimate.the, estimate.the?.rank, "THE 2027"),
    element("td", decimal.format(estimate.score), {role: "cell", class: "rubric-score", "data-metric": "Rubrik / 100"}));
  return row;
}

function validationRow(label, tested) {
  const row = element("tr", null);
  row.append(element("th", label, {scope: "row"}),
    element("td", integer.format(tested.rubric.count)),
    element("td", decimal.format(tested.theOnly.midpointMAE)),
    element("td", decimal.format(tested.rubric.midpointMAE)));
  return row;
}

try {
  const snapshot = await loadRankingSnapshot();
  ranked.replaceChildren(...Object.entries(snapshot.estimates).map(([name, estimate]) => rankingRow(name, estimate)));
  const {countryHoldout, schoolHoldout, turkeyHoldout} = snapshot.validation;
  validation.replaceChildren(validationRow("Ülke dışında", countryHoldout),
    validationRow("Kurum dışında", schoolHoldout), validationRow("Türkiye tamamen dışarıda", turkeyHoldout));

  const exact = document.querySelector("[data-ranking-exact]");
  exact.textContent = `Ülke testindeki ${countryHoldout.rubric.exactCount} kesin sırada ortalama hata yalnız THE ile ${decimal.format(countryHoldout.theOnly.exactMAE)}, rubrik ile ${decimal.format(countryHoldout.rubric.exactMAE)} sıra.`;

  const largest = Object.entries(snapshot.estimates).flatMap(([name, estimate]) => {
    if (!estimate.official?.label) return [];
    const bounds = estimate.official.label.replaceAll(".", "").match(/\d+/g).map(Number);
    return [{ name, estimate, distance: Math.max(bounds[0] - estimate.rank, estimate.rank - bounds.at(-1), 0) }];
  }).sort((a, b) => b.distance - a.distance)[0];
  if (largest?.distance) {
    document.querySelector("[data-ranking-largest-gap]").textContent = `Türkiye testinde yayımlanan sıraya veya banda en büyük uzaklık ${largest.name} için ${integer.format(largest.distance)} sıra. Tahmini sıra yaklaşık ${integer.format(largest.estimate.rank)}, resmî QS sonucu ${largest.estimate.official.label}.`;
  }
  document.querySelectorAll("[data-ranking-version]").forEach(node => { node.textContent = snapshot.version; });
  status.hidden = true;
} catch {
  status.textContent = "Sıralama tablosu yüklenemedi. Sayfayı yenileyip yeniden deneyin.";
}
