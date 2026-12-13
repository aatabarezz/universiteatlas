import { entryRouteLabels, medicalBenchmark, median } from "./medical-peers.mjs";

const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const officeRelations = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelations = "http://schemas.openxmlformats.org/package/2006/relationships";
const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const annualPeriod = /^\d{4}(?:[-–/]\d{2,4})?$/u;
const schoolOrder = new Intl.Collator("tr");
const scopeLabels = { all: "Tümü", "exclude-us": "ABD hariç", "us-turkey": "ABD ve Türkiye" };
const countryLabels = { "United States of America": "ABD", "United Kingdom": "Birleşik Krallık" };

const rankColumns = [
  { label: "Rubrik QS tahmini", width: 24, style: 11 }
];
const evidenceColumns = [
  { label: "Para birimi", width: 17 },
  { label: "Orijinal yıllık tutar", width: 24, style: 13 },
  { label: "Orijinal üst tutar", width: 24, style: 13 },
  { label: "USD / para birimi", width: 23 },
  { label: "Kur tarihi", width: 18 },
  { label: "Belirtilen net tutar", width: 23, style: 13 },
  { label: "Belirtilen net ücret (USD)", width: 28, style: 13 },
  { label: "Net ücret koşulu", width: 50, style: 9 },
  { label: "Kabul yolu", width: 38 },
  { label: "Türkiye'den başvuru koşulu", width: 62, style: 9 },
  { label: "Kabul kanıtı", width: 24 },
  { label: "Program dili", width: 23 },
  { label: "Emsal üniversite", width: 22, style: 11 },
  { label: "Emsal medyanı (USD)", width: 24, style: 13 },
  { label: "Emsal farkı (%)", width: 21, style: 13 },
  { label: "Ücret kaynağı", width: 29, link: true },
  { label: "Kabul kaynağı", width: 29, link: true },
  { label: "Kur kaynağı", width: 29, link: true },
  { label: "Net ücret kaynağı", width: 29, link: true },
];

function readProgram(title, originalRank, local, listOnly) {
  const [, rankLabel, ...details] = title.split(" · ");
  const rank = originalRank === null ? null : rankLabel.replace(/^QS /u, "");
  const officialRank = /^\d+$/u.test(rank ?? "") ? Number(rank) : rank;
  if (local) {
    const [program, ...terms] = details;
    const period = terms.find(term => annualPeriod.test(term)) ?? null;
    const termsText = terms.filter(term => term !== period && !term.endsWith(" TL")).join(" / ");
    return { officialRank, program, period, basis: listOnly ? "Liste · tam ücret kontenjanı yok" : termsText };
  }
  const description = details.join(" · ");
  const suffix = description.match(/\s*\((\d{4}(?:[-–/]\d{2,4})?)\)$/u);
  return {
    officialRank,
    program: suffix ? description.slice(0, suffix.index) : description,
    period: suffix?.[1] ?? null,
    basis: "Yayımlanan yıllık tarife",
  };
}

export function exportTables({
  rows, originalRanks, areas, rankReferences, ranking, axisMode, scope, localCategory,
  medicalCategory = "Tıp ve diş hekimliği", showTurkey
}) {
  const schools = new Map();
  const programRows = [];
  const benchmarks = medicalBenchmark(rows, localCategory, medicalCategory).byRecord;
  const input = [...rows].sort((a, b) => a[0] - b[0] || schoolOrder.compare(a[5].school, b[5].school));
  for (const record of input) {
    const [position, fee, category, title, rowAreas, info] = record;
    const { school, listOnly, tuition = {}, entryRoute } = info;
    const local = category === localCategory;
    const country = local ? "Türkiye" : countryLabels[info.country] ?? info.country;
    const originalRank = originalRanks.get(school);
    const details = readProgram(title, originalRank, local, listOnly);
    const { officialRank } = details;
    const applies = areas.filter(group => local ? rowAreas.includes(group.id) : category === (group.category ?? group.name));
    const row = schools.get(school) ?? {
      school, country, position, officialRank,
      type: originalRank === null ? "THE ve rubrik tahmini"
        : typeof officialRank === "string" ? (axisMode === "qs-rubric" ? "QS bandı içinde rubrik" : "QS bant ortası")
          : "Resmî QS sırası",
      the: rankReferences[school]?.[0] ?? null,
      estimated: ranking?.estimates?.[school]?.rank ?? null,
      fees: { engineering: [], medicine: [], other: [] },
      count: 0,
    };
    row.count++;
    if (!listOnly) for (const area of applies) row.fees[area.id].push(fee);
    schools.set(school, row);
    const comparison = benchmarks.get(record);
    const route = applies.some(area => area.id === "medicine")
      ? entryRouteLabels[entryRoute ?? "unknown"] ?? entryRouteLabels.unknown
      : entryRouteLabels[entryRoute] ?? null;
    const eligibilityStatus = tuition.admissionUrl ? "Kaynak bağlantısı var"
      : tuition.eligibilityStatus === "documented-note" ? "Arşiv notu" : "Teyit bekliyor";
    const eligibility = tuition.eligibilityStatus === "not-detailed" ? null : tuition.eligibility;
    programRows.push([
      school, country, officialRank, position, applies.map(area => area.name).join(" / "),
      details.program, tuition.academicYear ?? details.period, fee, details.basis,
      tuition.currency, tuition.amount, tuition.amountMax, tuition.fxUsdPerUnit, tuition.fxDate,
      tuition.netAmount, tuition.netUsd, tuition.netBasis, route, eligibility, eligibilityStatus, tuition.language,
      comparison?.peerCount, comparison?.peerMedian,
      comparison?.premium == null ? null : Math.round(comparison.premium * 10) / 10,
      tuition.sourceUrl, tuition.admissionUrl, tuition.fxSourceUrl, tuition.netSourceUrl
    ]);
  }
  const rankRows = [...schools.values()].map(row => [
    row.school, row.country, row.officialRank, row.position, row.type, row.the,
    median(row.fees.engineering), median(row.fees.medicine), median(row.fees.other), row.count, row.estimated,
  ]);
  const axis = axisMode === "qs-rubric" ? "Bant içi rubrik konumu" : "QS bant ortası";
  const view = `${scopeLabels[scope]}. ${axis}. ${areas.map(area => area.name).join(", ")}. ${showTurkey ? "Türkiye YKS dahil." : "Türkiye YKS hariç."}`;
  return { rankRows, programRows, view: ranking?.version ? `${view} Model ${ranking.version}.` : view };
}

function setCell(xml, cell, value) {
  cell.replaceChildren();
  cell.removeAttribute("t");
  if (value === null || value === undefined || value === "") return;

  if (typeof value === "number") {
    const v = xml.createElementNS(spreadsheet, "v");
    v.textContent = String(value);
    cell.append(v);
    return;
  }

  // All strings stay literal even when a university or program name starts with "=".
  cell.setAttribute("t", "inlineStr");
  const inlineString = xml.createElementNS(spreadsheet, "is");
  const text = xml.createElementNS(spreadsheet, "t");
  text.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
  text.textContent = value;
  inlineString.append(text);
  cell.append(inlineString);
}

function columnLetters(index) {
  let result = "";
  for (let rest = index; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    result = String.fromCharCode(65 + (rest - 1) % 26) + result;
  }
  return result;
}

function addColumns(xml, header, prototype, columns) {
  const first = header.children.length + 2;
  const cols = xml.getElementsByTagNameNS(spreadsheet, "cols")[0];
  for (const [offset, column] of columns.entries()) {
    const index = first + offset;
    const letter = columnLetters(index);
    const width = xml.createElementNS(spreadsheet, "col");
    width.setAttribute("min", String(index));
    width.setAttribute("max", String(index));
    width.setAttribute("width", String(column.width));
    width.setAttribute("customWidth", "1");
    cols.append(width);

    const label = header.firstElementChild.cloneNode(false);
    label.setAttribute("r", `${letter}7`);
    setCell(xml, label, column.label);
    header.append(label);

    const cell = xml.createElementNS(spreadsheet, "c");
    cell.setAttribute("r", `${letter}8`);
    cell.setAttribute("s", String(column.style ?? 2));
    prototype.append(cell);
  }
  return first - 2;
}

function hyperlinkTarget(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function fillSheet(content, rows, view, wrappedColumns, columns) {
  const xml = new DOMParser().parseFromString(content, "application/xml");
  const sheetData = xml.getElementsByTagNameNS(spreadsheet, "sheetData")[0];
  const prototype = sheetData.querySelector('row[r="8"]');
  const header = sheetData.querySelector('row[r="7"]');
  const baseColumns = addColumns(xml, header, prototype, columns);
  const links = xml.createElementNS(spreadsheet, "hyperlinks");
  const relationships = xml.implementation.createDocument(packageRelations, "Relationships");
  const relations = relationships.documentElement;
  setCell(xml, sheetData.querySelector('c[r="B5"]'), view);

  for (const [index, values] of rows.entries()) {
    const row = prototype.cloneNode(true);
    const number = index + 8;
    row.setAttribute("r", String(number));
    const cells = [...row.children].filter(cell => cell.localName === "c");
    if (cells.length !== values.length) throw new Error("Excel şablonu ile sütunlar uyuşmuyor.");
    const lines = Math.max(...wrappedColumns.map(([column, lineLength]) =>
      Math.ceil((values[column]?.length ?? 0) / lineLength)));
    if (lines > 1) {
      row.setAttribute("ht", String(15 * lines));
      row.setAttribute("customHeight", "1");
    }
    for (const [column, cell] of cells.entries()) {
      cell.setAttribute("r", cell.getAttribute("r").replace(/\d+$/u, String(number)));
      const target = columns[column - baseColumns]?.link ? hyperlinkTarget(values[column]) : null;
      if (!target) {
        setCell(xml, cell, values[column]);
        continue;
      }
      const id = `rId${relations.children.length + 1}`;
      const link = xml.createElementNS(spreadsheet, "hyperlink");
      link.setAttribute("ref", cell.getAttribute("r"));
      link.setAttributeNS(officeRelations, "r:id", id);
      links.append(link);
      const relation = relationships.createElementNS(packageRelations, "Relationship");
      relation.setAttribute("Id", id);
      relation.setAttribute("Type", officeRelations + "/hyperlink");
      relation.setAttribute("Target", target);
      relation.setAttribute("TargetMode", "External");
      relations.append(relation);
      setCell(xml, cell, "Kaynağı aç");
    }
    sheetData.append(row);
  }
  prototype.remove();

  const lastColumn = header.lastElementChild.getAttribute("r").replace(/\d+$/u, "");
  const end = 7 + rows.length;
  const filter = xml.createElementNS(spreadsheet, "autoFilter");
  filter.setAttribute("ref", `B7:${lastColumn}${end}`);
  sheetData.after(filter);
  if (links.children.length) filter.after(links);
  const sheet = xml.documentElement;
  const dimension = xml.getElementsByTagNameNS(spreadsheet, "dimension")[0]
    ?? xml.createElementNS(spreadsheet, "dimension");
  dimension.setAttribute("ref", `A1:${lastColumn}${end}`);
  if (!dimension.parentElement) {
    const properties = xml.getElementsByTagNameNS(spreadsheet, "sheetPr")[0];
    properties ? properties.after(dimension) : sheet.prepend(dimension);
  }
  const serializer = new XMLSerializer();
  return {
    xml: serializer.serializeToString(xml),
    relations: links.children.length ? serializer.serializeToString(relationships) : null
  };
}

export async function downloadRanking(context) {
  const templateUrl = new URL("./excel-template.xlsx", import.meta.url);
  const [response] = await Promise.all([fetch(templateUrl), import("./vendor/jszip.min.js")]);
  if (!response.ok) throw new Error(`Excel şablonu yüklenemedi (HTTP ${response.status}).`);
  const zip = await window.JSZip.loadAsync(await response.arrayBuffer());
  const { rankRows, programRows, view } = exportTables(context);
  const sheets = [
    { filename: "sheet1.xml", rows: rankRows, wrappedColumns: [[0, 52]], columns: rankColumns },
    { filename: "sheet2.xml", rows: programRows, wrappedColumns: [[0, 52], [5, 66], [16, 48], [18, 60]], columns: evidenceColumns },
  ];
  await Promise.all(sheets.map(async ({ filename, rows, wrappedColumns, columns }) => {
    const path = `xl/worksheets/${filename}`;
    const content = await zip.file(path).async("string");
    const filled = fillSheet(content, rows, view, wrappedColumns, columns);
    zip.file(path, filled.xml);
    if (filled.relations) zip.file(`xl/worksheets/_rels/${filename}.rels`, filled.relations);
  }));
  const file = await zip.generateAsync({ type: "blob", mimeType: xlsxType, compression: "DEFLATE" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "universite-ucret-atlasi.xlsx";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
