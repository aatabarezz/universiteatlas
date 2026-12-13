const scopes = {
  all: { sentence: "Yurt dışı örnekleminin tamamı seçili.", foreign: "Yurt dışı" },
  "exclude-us": { sentence: "Yurt dışı örneklemi ABD dışındaki ülkelerden oluşuyor.", foreign: "ABD dışı" },
  "us-turkey": { sentence: "Yurt dışı karşılaştırmasında yalnız ABD üniversiteleri yer alıyor.", foreign: "ABD" },
};

const integer = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const money = amount => `${integer.format(amount)} USD`;

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return sorted.length ? (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2 : null;
}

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
    const summary = getSummary(rows, group, localCategory);
    const card = element("article", "", `insight insight-${group.id}`);
    card.style.setProperty("--topic", `var(--qs-${group.id})`);
    card.append(element("h4", group.name));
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

  const medicine = activeGroups.some(group => group.id === "medicine");
  const contextNote = medicine && scope !== "exclude-us"
    ? element("p", "Hekimlik tıp ve diş hekimliğini kapsar. ABD’deki MD ve DDS/DMD programları önceki üniversite eğitimi gerektirir. Buradaki fark, eğitim yollarının toplam maliyetini göstermez.", "insight-note")
    : null;
  container.replaceChildren(context, grid, ...(contextNote ? [contextNote] : []));
}
