import { entryRouteLabels } from "./medical-peers.mjs";

const amount = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat("tr-TR", { maximumSignificantDigits: 9 });
const resultLimit = 12;

function key(text) {
  return String(text ?? "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/\p{M}/gu, "").replaceAll("ı", "i");
}

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function sourceLink(label, value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    const link = node("a", label);
    link.href = url.href;
    return link;
  } catch {
    return null;
  }
}

function nativeAmount(tuition) {
  if (!Number.isFinite(tuition.amount) || !tuition.currency) return null;
  const range = Number.isFinite(tuition.amountMax) && tuition.amountMax !== tuition.amount
    ? `${amount.format(tuition.amount)}–${amount.format(tuition.amountMax)}`
    : amount.format(tuition.amount);
  return `${range} ${tuition.currency}`;
}

function card(row, comparison) {
  const [, , , title, , info] = row;
  const tuition = info.tuition ?? {};
  const article = node("article", "");
  article.className = "fee-record";
  const program = tuition.program ?? title.split(" · ")[2];
  article.append(node("h4", info.school), node("p", [program, tuition.periodStatus === "undated" ? "Dönem belirtilmemiş" : tuition.academicYear].filter(Boolean).join(" · ")));

  const prices = [nativeAmount(tuition)];
  if (Number.isFinite(tuition.fxUsdPerUnit)) {
    prices.push(`1 ${tuition.currency} = ${rate.format(tuition.fxUsdPerUnit)} USD`);
  }
  if (Number.isFinite(tuition.netUsd)) {
    prices.push(`Belirtilen net ücret ${amount.format(tuition.netUsd)} USD`);
  }
  if (prices.some(Boolean)) article.append(node("p", prices.filter(Boolean).join(" · ")));

  const route = entryRouteLabels[info.entryRoute ?? "unknown"];
  const eligibility = tuition.eligibilityStatus === "not-detailed" ? null : tuition.eligibility;
  if (route || eligibility) article.append(node("p", [route, eligibility].filter(Boolean).join(" · ")));
  if (tuition.netBasis) article.append(node("p", tuition.netBasis));
  if (Number.isFinite(comparison?.peerMedian)) {
    const difference = Number.isFinite(comparison.premium)
      ? ` · Fark ${comparison.premium >= 0 ? "+" : "−"}%${amount.format(Math.abs(comparison.premium))}` : "";
    article.append(node("p", `${comparison.peerCount} emsal üniversite · Medyan ${amount.format(comparison.peerMedian)} USD${difference}`));
  } else if (comparison && comparison.route !== "unknown") {
    article.append(node("p", "Seçili ülkelerde aynı giriş yolunda emsal bulunamadı."));
  }
  const sources = [
    sourceLink("Ücret", tuition.sourceUrl),
    sourceLink("Kabul", tuition.admissionUrl),
    sourceLink("Kur", tuition.fxSourceUrl),
    sourceLink("Net ücret", tuition.netSourceUrl),
  ].filter(Boolean);
  if (sources.length) {
    const links = node("p", "");
    links.className = "sources";
    links.append(...sources);
    article.append(links);
  }
  return article;
}

export function connectFeeRecords(details) {
  if (!details) return () => {};
  const input = details.querySelector("input");
  const result = details.querySelector("[data-fee-matches]");
  const status = details.querySelector("[data-fee-match-count]");
  let visible = [];
  let comparisons = new Map();

  function render() {
    if (!details.open) return;
    const query = key(input.value.trim());
    if (!query) {
      result.replaceChildren();
      status.textContent = "Bir üniversite veya program adı yazın.";
      return;
    }
    const matches = visible.filter(row => key(row[3]).includes(query));
    status.textContent = matches.length > resultLimit
      ? `${matches.length} kayıttan ilk ${resultLimit}’si gösteriliyor.`
      : `${matches.length} ücret kaydı.`;
    result.replaceChildren(...matches.slice(0, resultLimit).map(row => card(row, comparisons.get(row))));
  }
  details.addEventListener("toggle", render);
  input.addEventListener("input", render);
  return (rows, benchmarks) => {
    visible = rows;
    comparisons = benchmarks;
    render();
  };
}
