import { median } from "./insights.mjs";

const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const annualPeriod = /^\d{4}(?:[-–/]\d{2,4})?$/u;
const schoolOrder = new Intl.Collator("tr");
const scopeLabels = { all: "Tümü", "exclude-us": "ABD hariç", "us-turkey": "ABD ve Türkiye" };
const countryLabels = { "United States of America": "ABD", "United Kingdom": "Birleşik Krallık" };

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

export function exportTables({ rows, originalRanks, areas, rankReferences, axisMode, scope, localCategory, showTurkey }) {
  const schools = new Map();
  const programRows = [];
  const input = [...rows].sort((a, b) => a[0] - b[0] || schoolOrder.compare(a[5].school, b[5].school));
  for (const [position, fee, category, title, rowAreas, info] of input) {
    const { school, listOnly } = info;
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
      fees: { engineering: [], medicine: [], other: [] },
      count: 0,
    };
    row.count++;
    if (!listOnly) for (const area of applies) row.fees[area.id].push(fee);
    schools.set(school, row);
    programRows.push([school, country, officialRank, position, applies.map(area => area.name).join(" / "),
      details.program, details.period, fee, details.basis]);
  }
  const rankRows = [...schools.values()].map(row => [
    row.school, row.country, row.officialRank, row.position, row.type, row.the,
    median(row.fees.engineering), median(row.fees.medicine), median(row.fees.other), row.count,
  ]);
  const axis = axisMode === "qs-rubric" ? "Bant içi rubrik konumu" : "QS bant ortası";
  const view = `${scopeLabels[scope]}. ${axis}. ${areas.map(area => area.name).join(", ")}. ${showTurkey ? "Türkiye YKS dahil." : "Türkiye YKS hariç."}`;
  return { rankRows, programRows, view };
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

function fillSheet(content, rows, view, wrappedColumns) {
  const xml = new DOMParser().parseFromString(content, "application/xml");
  const sheetData = xml.getElementsByTagNameNS(spreadsheet, "sheetData")[0];
  const prototype = sheetData.querySelector('row[r="8"]');
  const header = sheetData.querySelector('row[r="7"]');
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
      setCell(xml, cell, values[column]);
    }
    sheetData.append(row);
  }
  prototype.remove();

  const lastColumn = header.lastElementChild.getAttribute("r").replace(/\d+$/u, "");
  const end = 7 + rows.length;
  const filter = xml.createElementNS(spreadsheet, "autoFilter");
  filter.setAttribute("ref", `B7:${lastColumn}${end}`);
  sheetData.after(filter);
  xml.getElementsByTagNameNS(spreadsheet, "dimension")[0]?.setAttribute("ref", `A1:${lastColumn}${end}`);
  return new XMLSerializer().serializeToString(xml);
}

export async function downloadRanking(context) {
  const templateUrl = new URL("./excel-template.xlsx", import.meta.url);
  const [response] = await Promise.all([fetch(templateUrl), import("./vendor/jszip.min.js")]);
  if (!response.ok) throw new Error(`Excel şablonu yüklenemedi (HTTP ${response.status}).`);
  const zip = await window.JSZip.loadAsync(await response.arrayBuffer());
  const { rankRows, programRows, view } = exportTables(context);
  const sheets = [
    { path: "xl/worksheets/sheet1.xml", rows: rankRows, wrappedColumns: [[0, 52]] },
    { path: "xl/worksheets/sheet2.xml", rows: programRows, wrappedColumns: [[0, 52], [5, 66]] },
  ];
  await Promise.all(sheets.map(async ({path, rows, wrappedColumns}) => {
    const content = await zip.file(path).async("string");
    zip.file(path, fillSheet(content, rows, view, wrappedColumns));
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
