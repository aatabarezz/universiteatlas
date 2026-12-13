import { renderInsights } from "./insights.mjs";
import { downloadRanking } from "./excel.mjs";
import { loadRankingSnapshot } from "./ranking-data.mjs";
import { attachTuitionEvidence } from "./fee-data.mjs";
import { connectFeeRecords } from "./fee-records.mjs";
import { medicalBenchmark } from "./medical-peers.mjs";

const root = document.getElementById("atlas-chart");
const status = root.querySelector("[data-status]");

async function start() {
  try {
    const read = async path => {
      const response = await fetch(new URL(path, import.meta.url));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    };
    const [fees, evidence, ranking] = await Promise.all([
      read("./fees.json"),
      read("./tuition-provenance.json"),
      loadRankingSnapshot()
    ]);
    initializeChart(root, attachTuitionEvidence(fees.rows, evidence.records), ranking);
    window.attachQsChartTooltips(root);
    status.hidden = true;
  } catch (error) {
    status.textContent = "Grafik verisi yüklenemedi. Sayfayı yenileyip tekrar deneyin.";
    console.error(error);
  }
}

function initializeChart(root, rows, ranking) {
  const { rankReferences, bandPositions, estimates } = ranking;
  const svg = root.querySelector(".fee-chart");
  const axes = svg.querySelector("[data-axes]");
  const points = svg.querySelector("[data-points]");
  const lines = svg.querySelector("[data-fits]");
  const legend = root.querySelector("[data-legend]");
  const countryButtons = [...root.querySelectorAll("[data-country-scope]")];
  const countryCount = root.querySelector("[data-country-count]");
  const insightBox = root.querySelector("[data-insights]");
  const showFeeRecords = connectFeeRecords(root.querySelector("[data-fee-records]"));
  const excelButton = root.querySelector("[data-excel-export]");
  const exportStatus = root.querySelector("[data-export-status]");
  const originalRanks = new Map(rows.map(row => [row[5].school, row[0]]));
  const estimatedRank = school => originalRanks.get(school) === null ? estimates[school] : null;
  const version = root.querySelector("[data-ranking-version]");
  if (version) version.textContent = ranking.version;
  let exportView;
  let exporting = false;
  let lastInsightState = "";
  const localCategory = "Türkiye · yerel YKS";
  const isUS = row => row[5]?.country === "United States of America";
  const medicalCategory = "Tıp ve diş hekimliği";
  const countryRows = {
    all: rows,
    "exclude-us": rows.filter(row => !isUS(row)),
    "us-turkey": rows.filter(row => isUS(row) || row[2] === localCategory)
  };
  let countryScope = "all";
  let axisMode = "qs-rubric";
  const axisButtons = [...root.querySelectorAll("[data-axis-mode]")];
  const scaleButton = root.querySelector("[data-rank-scale]");
  let useLogScale = false;

  const groups = [
    { id: "engineering", name: "Mühendislik", dash: "" },
    { id: "medicine", category: medicalCategory, name: "Hekimlik", dash: "9 5" },
    { id: "other", name: "Diğer", dash: "2 4" },
    { id: "turkiye", name: localCategory }
  ];
  const byCategory = new Map(groups.map(group => [group.category ?? group.name, group]));
  const areaGroups = groups.filter(group => group.id !== "turkiye");
  const enabled = new Set(groups.map(group => group.id));
  const schoolOf = (name, metadata) => metadata?.school ?? name.split(" · QS ", 1)[0];
  const coverageBySchool = new Map();
  for (const [, fee, category, name, subjectIds, metadata] of rows) {
    if (!Number.isFinite(fee)) continue;
    const school = schoolOf(name, metadata);
    const coverage = coverageBySchool.get(school) ?? new Set();
    for (const area of subjectIds ?? [byCategory.get(category).id]) coverage.add(area);
    coverageBySchool.set(school, coverage);
  }

  const shapeVertices = {
    triangle: [[0, -1.12], [1.05, 0.69], [-1.05, 0.69]],
    square: [[-0.83, -0.83], [0.83, -0.83], [0.83, 0.83], [-0.83, 0.83]],
    diamond: [[0, -1.1], [1.1, 0], [0, 1.1], [-1.1, 0]]
  };

  function markerShape(coverage) {
    if (!coverage.has("engineering")) return "diamond";
    if (!coverage.has("medicine")) return "triangle";
    return coverage.has("other") ? "circle" : "square";
  }
  const integer = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
  const areaList = new Intl.ListFormat("tr-TR");
  const decimal = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
  const rSquared = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 3, maximumFractionDigits: 3
  });
  const color = group => `var(--qs-${group.id})`;
  const observedRankLimit = 1400;
  const highestEstimate = Math.max(...Object.values(estimates).map(estimate => estimate.rank));
  const maxRank = Math.ceil(Math.max(observedRankLimit, highestEstimate) / 100) * 100;
  const feeStep = 20000;
  const maxFee = Math.max(140000, Math.ceil(Math.max(...rows.map(row => row[1])) / feeStep) * feeStep);
  const legendButtons = new Map();

  function leastSquares(sample) {
    const xs = sample.map(row => row[0]);
    const count = xs.length;
    if (new Set(xs).size < 2) return null;
    const meanX = xs.reduce((sum, x) => sum + x, 0) / count;
    const meanY = sample.reduce((sum, row) => sum + row[1], 0) / count;
    let xx = 0, yy = 0, xy = 0;
    for (const [x, y] of sample) {
      xx += (x - meanX) ** 2;
      yy += (y - meanY) ** 2;
      xy += (x - meanX) * (y - meanY);
    }
    const slope = xy / xx;
    return {slope, intercept: meanY - slope * meanX, r2: yy > 0 ? xy ** 2 / (xx * yy) : 0,
      count, minX: Math.min(...xs), maxX: Math.max(...xs)};
  }

  function localFit(shownRows, area) {
    const bySchool = new Map();
    for (const [rank, fee, category, name, subjects, metadata] of shownRows) {
      if (!Number.isFinite(rank) || category !== localCategory || metadata?.listOnly || !subjects?.includes(area)) continue;
      const school = schoolOf(name, metadata);
      const entry = bySchool.get(school) ?? {rank, fees: []};
      entry.fees.push(fee);
      bySchool.set(school, entry);
    }
    const sample = [...bySchool.values()].map(entry => {
      const ordered = entry.fees.sort((a, b) => a - b);
      const middle = (ordered.length - 1) / 2;
      return [entry.rank, (ordered[Math.floor(middle)] + ordered[Math.ceil(middle)]) / 2];
    });
    return leastSquares(sample);
  }

  function getModels(shownRows) {
    return areaGroups.flatMap(group => [
      {id: group.id, area: group.id, name: `${countryScope === "us-turkey" ? "ABD" : "Yurt dışı"} · ${group.name}`,
        fit: leastSquares(shownRows.filter(row => byCategory.get(row[2]) === group)), stroke: color(group), dash: group.dash},
      {id: `turkiye-${group.id}`, area: group.id,
        name: `Türkiye · ${group.name}`,
        fit: localFit(shownRows, group.id),
        stroke: "var(--qs-turkiye)", dash: group.dash, local: true}
    ]).filter(model => model.fit);
  }

  function equation({name, fit, local}) {
    const sign = fit.slope < 0 ? "−" : "+";
    const formula = `ŷ = ${decimal.format(fit.intercept)} ${sign} ${decimal.format(Math.abs(fit.slope))} × x`;
    const sample = `${integer.format(fit.count)} ${local ? "üniversite" : "ücret kaydı"}`;
    const quality = local && fit.count === 2 ? "" : ` · R² ${rSquared.format(fit.r2)}`;
    return [name, formula, sample + quality].join("\n");
  }

  function svgNode(tag, attributes, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function markerNode(shape, cx, cy, radius, attributes) {
    const mark = {...attributes, "data-shape": shape};
    if (shape === "circle") return svgNode("circle", {...mark, cx, cy, r: radius});
    const vertices = shapeVertices[shape].map(([dx, dy]) =>
      `${cx + dx * radius},${cy + dy * radius}`).join(" ");
    return svgNode("polygon", {...mark, points: vertices});
  }

  function rankTicks(x, rankWidth) {
    if (useLogScale) {
      const ticks = [1];
      const gap = rankWidth < 300 ? 32 : 38;
      for (let decade = 1; decade < maxRank; decade *= 10) {
        for (const multiple of [1, 2, 5]) {
          const rank = multiple * decade;
          if (x(rank) - x(ticks.at(-1)) >= gap && x(maxRank) - x(rank) >= gap) ticks.push(rank);
        }
      }
      return [...ticks, maxRank];
    }
    const intervals = rankWidth < 300 ? 2 : rankWidth < 450 ? 4 : 8;
    const step = Math.max(100, 100 * Math.round(maxRank / (intervals * 100)));
    const ticks = [1];
    for (let tick = step; tick <= maxRank - step / 2; tick += step) ticks.push(tick);
    return [...ticks, maxRank];
  }

  function drawAxes(left, top, right, bottom, x, y) {
    const rankWidth = right - left;
    axes.replaceChildren();
    for (let value = 0; value <= maxFee; value += feeStep) {
      const v = y(value);
      axes.append(svgNode("line", { x1: left, y1: v, x2: right, y2: v, class: "grid" }));
      axes.append(svgNode("text", {
        x: left - 8, y: v, "dominant-baseline": "middle", "text-anchor": "end", class: "text-small tick"
      }, integer.format(value)));
    }
    for (const value of rankTicks(x, rankWidth)) {
      const u = x(value);
      axes.append(svgNode("line", { x1: u, y1: top, x2: u, y2: bottom, class: "grid" }));
      axes.append(svgNode("text", {
        x: u, y: bottom + 19, "text-anchor": "middle", class: "text-small tick"
      }, integer.format(value)));
    }
    axes.append(svgNode("line", { x1: left, y1: top, x2: left, y2: bottom, class: "axis" }));
    axes.append(svgNode("line", { x1: left, y1: bottom, x2: right, y2: bottom, class: "axis" }));
    axes.append(svgNode("text", { x: left, y: 16 }, "Yıllık öğrenim ücreti (USD)"));
    const rankLabel = rankWidth < 300 ? "QS 2027 ve tahmin" : "QS 2027 sırası ve tahmini konumlar";
    axes.append(svgNode("text", {
      x: (left + right) / 2, y: bottom + 43, "text-anchor": "middle"
    }, useLogScale ? "QS 2027 ve tahmin · logaritmik ölçek" : rankLabel));
  }

  function pointSummary(observations) {
    const bySchool = new Map();
    for (const point of observations) {
      const school = schoolOf(point.name, point.benchmark);
      const entries = bySchool.get(school) ?? [];
      entries.push(point);
      bySchool.set(school, entries);
    }
    const schoolSummaries = [...bySchool].map(([school, entries]) => {
      const areas = new Set(entries.flatMap(({ subjectIds, group }) => subjectIds ?? [group.id]));
      const areaNames = areaGroups.filter(({ id }) => areas.has(id) && enabled.has(id)).map(({ name }) => name);
      const estimate = estimatedRank(school);
      const rank = estimate
        ? `Tahmini QS ≈ ${integer.format(estimate.rank)}`
        : entries[0].name.split(" · ")[1];
      const feeType = entries.every(({ benchmark }) => benchmark?.listOnly) ? "Liste ücreti" : null;
      return [school, areaList.format(areaNames), [rank, feeType].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
    });
    return [`${integer.format(observations[0].fee)} USD / yıl`, ...schoolSummaries].join("\n\n");
  }

  function drawPoints(shownRows, x, y) {
    const coincident = new Map();
    for (const [rank, fee, category, name, subjectIds, benchmark] of shownRows) {
      const group = byCategory.get(category);
      if (!enabled.has(group.id)) continue;
      if (subjectIds && !subjectIds.some(id => enabled.has(id))) continue;
      const key = `${rank}|${fee}`;
      const observations = coincident.get(key) ?? [];
      const coverage = coverageBySchool.get(schoolOf(name, benchmark));
      observations.push({ rank, fee, group, name, subjectIds, benchmark, coverage });
      coincident.set(key, observations);
    }
    const bubbles = document.createDocumentFragment();
    const turkeyBubbles = document.createDocumentFragment();
    for (const observations of coincident.values()) {
      const anchor = observations.find(point => point.group.id === "turkiye") ?? observations.at(-1);
      const isTurkey = anchor.group.id === "turkiye";
      const listOnly = observations.every(point => point.benchmark?.listOnly);
      const cx = x(anchor.rank);
      const tooltip = pointSummary(observations);
      const rubricOnly = observations.some(point => estimatedRank(schoolOf(point.name, point.benchmark)));
      const marker = markerNode(markerShape(anchor.coverage), cx, y(anchor.fee), isTurkey ? 4.2 : 2.35, {
        fill: listOnly ? "var(--background)" : color(anchor.group), opacity: isTurkey ? 1 : 0.42,
        stroke: listOnly ? color(anchor.group) : rubricOnly ? "var(--foreground)" : "none",
        "stroke-width": listOnly ? 1.7 : rubricOnly ? 1.25 : 0,
        "stroke-dasharray": rubricOnly ? "2 1.4" : "none",
        "data-tooltip": tooltip, "data-tooltip-format": "point", "aria-label": tooltip, "data-series": anchor.group.id,
        "data-ranking": rubricOnly ? "rubric-estimate" : "ranked", class: "cursor-interaction"
      });
      (isTurkey ? turkeyBubbles : bubbles).append(marker);
    }
    points.replaceChildren(bubbles, turkeyBubbles);
  }

  function fitGeometry(fit, x, yAtRank) {
    if (!useLogScale) {
      return ["line", { x1: x(fit.minX), y1: yAtRank(fit.minX), x2: x(fit.maxX), y2: yAtRank(fit.maxX) }];
    }
    const segments = 64;
    const ratio = fit.maxX / fit.minX;
    // Sample evenly along the displayed axis while evaluating the fit on raw QS ranks.
    const d = Array.from({ length: segments + 1 }, (_, i) => {
      const rank = fit.minX * ratio ** (i / segments);
      return `${i === 0 ? "M" : "L"} ${x(rank)} ${yAtRank(rank)}`;
    }).join(" ");
    return ["path", { d, fill: "none" }];
  }

  function drawFits(models, x, y) {
    const visibleLines = document.createDocumentFragment();
    const hitLines = document.createDocumentFragment();
    const activeFits = models.filter(model => enabled.has(model.area) && (!model.local || enabled.has("turkiye")));
    const heightAt = (fit, rank) => y(fit.intercept + fit.slope * rank);
    for (const model of activeFits) {
      const {fit} = model;
      const nearbyFits = activeFits.filter(candidate => {
        const other = candidate.fit;
        const start = Math.max(fit.minX, other.minX);
        const end = Math.min(fit.maxX, other.maxX);
        return start < end && [start, end].every(rank =>
          Math.abs(heightAt(fit, rank) - heightAt(other, rank)) <= 4.5
        );
      });
      const [tag, segment] = fitGeometry(fit, x, rank => heightAt(fit, rank));
      visibleLines.append(svgNode(tag, {
        ...segment, stroke: model.stroke, "stroke-width": 2.6,
        "stroke-dasharray": model.dash, "stroke-linecap": "round", class: "fit-line"
      }));
      hitLines.append(svgNode(tag, {
        ...segment, stroke: "transparent", "stroke-width": 9,
        "data-tooltip": nearbyFits.map(equation).join("\n\n"),
        "data-fit": model.id, class: "fit-hit cursor-interaction"
      }));
    }
    lines.replaceChildren(visibleLines, hitLines);
  }

  function refreshInsights(shownRows, models) {
    const insightState = [countryScope, axisMode, ...enabled].join("|");
    if (insightState === lastInsightState) return;
    lastInsightState = insightState;
    const activeGroups = areaGroups.filter(group => enabled.has(group.id));
    const showTurkey = enabled.has("turkiye");
    const visible = shownRows.filter(row => {
      if (row[2] === localCategory) return showTurkey && row[4]?.some(area => enabled.has(area));
      return enabled.has(byCategory.get(row[2]).id);
    });
    const foreign = new Set(visible.filter(row => row[2] !== localCategory).map(row => row[5].school)).size;
    const local = new Set(visible.filter(row => row[2] === localCategory).map(row => row[5].school)).size;
    countryCount.textContent = `${foreign} yurt dışı üniversitesi${showTurkey ? ` · ${local} Türkiye vakıf üniversitesi` : ""}`;
    exportView = {
      rows: visible, originalRanks, areas: activeGroups, rankReferences, ranking,
      axisMode, scope: countryScope, localCategory, medicalCategory, showTurkey
    };
    excelButton.disabled = exporting || !visible.length;
    showFeeRecords(visible, medicalBenchmark(visible, localCategory, medicalCategory).byRecord);
    renderInsights(insightBox, {scope: countryScope, axisMode, activeGroups, showTurkey, rows: shownRows, localCategory, models});
  }

  function draw() {
    const { width, height } = svg.getBoundingClientRect();
    if (width < 2 || height < 2) return;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const left = 63;
    const right = width - 25;
    const top = 35;
    const bottom = height - 55;
    const x = useLogScale
      ? rank => left + Math.log(rank) * (right - left) / Math.log(maxRank)
      : rank => left + (rank - 1) * (right - left) / (maxRank - 1);
    const y = fee => bottom - fee * (bottom - top) / maxFee;
    const visibleRows = countryRows[countryScope];
    const shownRows = visibleRows.map(row => {
      const school = schoolOf(row[3], row[5]);
      const estimate = estimatedRank(school);
      if (row[0] === null && estimate) return [estimate.rank, ...row.slice(1)];
      const placement = bandPositions[school];
      return axisMode === "qs-rubric" && placement ? [placement[0], ...row.slice(1)] : row;
    });
    const models = getModels(shownRows);
    refreshInsights(shownRows, models);
    drawAxes(left, top, right, bottom, x, y);
    drawPoints(shownRows, x, y);
    drawFits(models, x, y);
    for (const [area, button] of legendButtons) {
      const detail = area === "turkiye" ? "Türkiye · 2026–27 yerel YKS tarifeleri ve regresyonlar"
        : models.filter(model => model.area === area).map(equation).join("\n\n");
      button.setAttribute("data-tooltip", detail);
      button.setAttribute("aria-label", groups.find(group => group.id === area).name);
    }
  }

  for (const button of axisButtons) {
    button.addEventListener("click", () => {
      axisMode = button.dataset.axisMode;
      for (const item of axisButtons) item.setAttribute("aria-pressed", String(item === button));
      draw();
    });
  }
  scaleButton.addEventListener("click", () => {
    useLogScale = !useLogScale;
    scaleButton.setAttribute("aria-pressed", String(useLogScale));
    draw();
  });
  scaleButton.hidden = false;
  for (const button of countryButtons) {
    button.addEventListener("click", () => {
      countryScope = button.dataset.countryScope;
      for (const item of countryButtons) item.setAttribute("aria-pressed", String(item === button));
      draw();
    });
  }

  excelButton.addEventListener("click", async () => {
    exporting = true;
    excelButton.disabled = true;
    excelButton.textContent = "Excel hazırlanıyor…";
    exportStatus.textContent = "";
    try {
      await downloadRanking(exportView);
    } catch (error) {
      exportStatus.textContent = "Excel dosyası hazırlanamadı. Tekrar deneyin.";
      console.error(error);
    } finally {
      exporting = false;
      excelButton.textContent = "Excel indir";
      excelButton.disabled = !exportView.rows.length;
    }
  });

  for (const group of groups) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-ghost";
    button.setAttribute("aria-pressed", "true");
    legendButtons.set(group.id, button);
    const sample = document.createElement("span");
    sample.className = `fit-sample ${group.id}`;
    sample.style.setProperty("--series-color", color(group));
    sample.setAttribute("aria-hidden", "true");
    button.append(sample, group.name);
    button.addEventListener("click", () => {
      if (enabled.has(group.id)) enabled.delete(group.id);
      else enabled.add(group.id);
      button.setAttribute("aria-pressed", String(enabled.has(group.id)));
      draw();
    });
    legend.append(button);
  }
  const measure = new ResizeObserver(draw);
  measure.observe(svg);
  draw();
}

start();
