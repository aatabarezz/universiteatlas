import { entryRouteLabels, medicalBenchmark, median } from "./medical-peers.mjs";

export { median };

const scopes = {
  all: { sentence: "Yurt dışı örnekleminin tamamı seçili.", foreign: "Yurt dışı" },
  "exclude-us": { sentence: "Yurt dışı örneklemi ABD dışındaki ülkelerden oluşuyor.", foreign: "ABD dışı" },
  "us-turkey": { sentence: "Yurt dışı karşılaştırmasında yalnız ABD üniversiteleri yer alıyor.", foreign: "ABD" },
};

const integer = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const money = amount => `${integer.format(amount)} USD`;

export function getSummary(rows, group, localCategory) {
  const foreign = rows.filter(row => row[2] === (group.category ?? group.name));
  const localBySchool = new Map();
  for (const [, fee, category, , areas, info] of rows) {
    if (category !== localCategory || !areas?.includes(group.id) || info.listOnly) continue;
    const fees = localBySchool.get(info.school) ?? [];
    fees.push(fee);
    localBySchool.set(info.school, fees);
  }
  const foreignMedian = median(foreign.map(row => row[1]));
  const localFees = [...localBySchool.values()].map(median);
  return {
    foreignCount: foreign.length,
    foreignMedian,
    localCount: localBySchool.size,
    localMedian: median(localFees),
    localAbove: foreignMedian === null ? null : localFees.filter(fee => fee > foreignMedian).length,
  };
}

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function describeTrend(model, foreignLabel) {
  if (!model) return `${foreignLabel} için çizgi hesaplamaya yetecek farklı QS konumu yok.`;
  const change = model.fit.slope * 100;
  const shift = Math.abs(change) < 1
    ? "100 sıralık fark, eğilimde 1 USD’den az değişime karşılık geliyor."
    : `QS’de 100 sıra geriye gidildiğinde çizgideki yıllık ücret ${money(Math.abs(change))} ${change < 0 ? "azalıyor" : "artıyor"}.`;
  const strength = `Sıra, örneklemde ücret değişkenliğinin %${decimal.format(model.fit.r2 * 100)}’ini açıklıyor.`;
  return `${foreignLabel} eğilimi. ${shift} ${strength}`;
}

function describeDifference(foreign, local) {
  if (foreign === null) return "";
  const gap = local - foreign;
  if (Math.abs(gap) < 1) return "İki medyan aynı düzeyde.";
  const percent = foreign > 0 ? ` (yaklaşık %${integer.format(Math.abs(gap) / foreign * 100)})` : "";
  return `Türkiye medyanı ${money(Math.abs(gap))}${percent} daha ${gap > 0 ? "yüksek" : "düşük"}.`;
}

function appendMedicalInsights(card, { rows, group, localCategory, showTurkey, foreignLabel, models }) {
  const { groups, unmatched } = medicalBenchmark(rows, localCategory, group.category ?? group.name);
  for (const cohort of groups) {
    if (!cohort.foreignCount && !(showTurkey && cohort.localCount)) continue;
    const section = element("section", "", "insight-cohort");
    section.append(element("h5", entryRouteLabels[cohort.route]));
    const peerSample = `${cohort.foreignCount} üniversite, ${cohort.foreignFeeCount} ücret`;
    const foreign = cohort.foreignMedian === null
      ? `${foreignLabel} için aynı giriş yolundan teyitli emsal yok.`
      : `${foreignLabel} emsal medyanı ${money(cohort.foreignMedian)} (${peerSample}).`;
    section.append(element("p", foreign));
    if (showTurkey) {
      const local = cohort.localMedian === null
        ? "Türkiye’de bu giriş yolu için açık kontenjan ücreti yok."
        : `Türkiye medyanı ${money(cohort.localMedian)} (${cohort.localCount} üniversite).`;
      section.append(element("p", local));
      if (cohort.localMedian !== null && cohort.foreignMedian !== null) {
        section.append(element("p", describeDifference(cohort.foreignMedian, cohort.localMedian)));
        section.append(element("p", `Türkiye’den ${cohort.localCount} üniversitenin ${cohort.localAbove} tanesi emsal medyanının üzerinde.`, "measurement"));
      }
    }
    card.append(section);
  }
  const pending = [unmatched.foreign && `${foreignLabel} ${unmatched.foreign}`, showTurkey && unmatched.local && `Türkiye ${unmatched.local}`].filter(Boolean);
  if (pending.length) {
    card.append(element("p", `Grafikte giriş yolu teyit bekleyen kayıtlar · ${pending.join(" · ")}.`, "measurement"));
  }
  const pooled = describeTrend(models.find(model => model.id === group.id), foreignLabel);
  card.append(element("p", `Grafik eğilimi tüm giriş yollarını birlikte gösterir. ${pooled}`, "measurement"));
}

export function renderInsights(container, { scope, axisMode, activeGroups, showTurkey, rows, localCategory, models }) {
  const scopeInfo = scopes[scope];
  const axis = axisMode === "qs-rubric" ? "Bant içi rubrik konumu kullanılıyor." : "QS bantlarının orta noktası kullanılıyor.";
  const context = element("p", `${scopeInfo.sentence} ${axis}`, "insight-context");
  if (!activeGroups.length) {
    container.replaceChildren(context, element("p", "Yorumları görmek için bir alan seçin."));
    return;
  }

  const grid = element("div", "", "insight-grid");
  for (const group of activeGroups) {
    const card = element("article", "", `insight insight-${group.id}`);
    card.style.setProperty("--topic", `var(--qs-${group.id})`);
    card.append(element("h4", group.name));
    if (group.id === "medicine") {
      appendMedicalInsights(card, { rows, group, localCategory, showTurkey, foreignLabel: scopeInfo.foreign, models });
      grid.append(card);
      continue;
    }

    const summary = getSummary(rows, group, localCategory);
    const foreign = summary.foreignMedian === null
      ? `${scopeInfo.foreign} için ücret kaydı yok.`
      : `${scopeInfo.foreign} medyanı ${money(summary.foreignMedian)} (${summary.foreignCount} ücret).`;
    card.append(element("p", foreign));
    if (showTurkey) {
      const local = summary.localMedian === null
        ? "Türkiye için açık YKS kontenjanı ücreti yok."
        : `Türkiye medyanı ${money(summary.localMedian)} (${summary.localCount} üniversite).`;
      card.append(element("p", local));
      const difference = summary.localMedian === null ? "" : describeDifference(summary.foreignMedian, summary.localMedian);
      if (difference) card.append(element("p", difference));
      if (summary.localCount && summary.localAbove !== null) {
        card.append(element("p", `Türkiye’den ${summary.localCount} üniversitenin ${summary.localAbove} tanesi bu eşiğin üzerinde.`, "measurement"));
      }
    }
    card.append(element("p", describeTrend(models.find(model => model.id === group.id), scopeInfo.foreign), "measurement"));
    grid.append(card);
  }

  container.replaceChildren(context, grid);
}
