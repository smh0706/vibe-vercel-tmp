const DATA_PATH = "./실습자료들/장비유지보수_2022-2024.csv";
const ALL = "all";

export function parseCsv(text) {
  const rows = [];
  let field = "";
  let row = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      field += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(field);
      if (row.some((value) => value.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((value) => value.trim() !== "")) {
      rows.push(row);
    }
  }

  const headers = rows.shift() || [];
  return rows.map((values) => {
    const record = {};
    headers.forEach((header, index) => {
      record[header.trim()] = (values[index] || "").trim();
    });
    return record;
  });
}

export function buildDashboardModel(records, filters = {}) {
  const selectedYear = filters.year || ALL;
  const selectedLocation = filters.location || ALL;
  const selectedIssueType = filters.issueType || ALL;

  const normalized = records.map(normalizeRecord).filter((record) => record.date);
  const years = uniqueSorted(normalized.map((record) => String(record.date.getFullYear())));
  const locations = uniqueSorted(normalized.map((record) => record.location));
  const issueTypes = uniqueSorted(normalized.map((record) => record.issueType));

  const filtered = normalized.filter((record) => {
    const matchesYear = selectedYear === ALL || String(record.date.getFullYear()) === selectedYear;
    const matchesLocation = selectedLocation === ALL || record.location === selectedLocation;
    const matchesIssueType = selectedIssueType === ALL || record.issueType === selectedIssueType;
    return matchesYear && matchesLocation && matchesIssueType;
  });

  const totalCost = sum(filtered, (record) => record.cost);
  const totalHours = sum(filtered, (record) => record.repairHours);
  const replacementCount = filtered.filter((record) => record.partReplacement === "Y").length;

  return {
    filters: {
      years,
      locations,
      issueTypes,
      selectedYear,
      selectedLocation,
      selectedIssueType,
    },
    rows: filtered,
    summary: {
      totalCount: filtered.length,
      totalCost,
      averageRepairHours: filtered.length ? totalHours / filtered.length : 0,
      partReplacementRate: filtered.length ? (replacementCount / filtered.length) * 100 : 0,
    },
    monthlyCost: groupByMonth(filtered, "cost"),
    issueTypeCounts: groupCount(filtered, "issueType"),
    locationCost: groupSum(filtered, "location", "cost"),
    partReplacementCounts: groupCount(filtered, "partReplacement"),
    managerCounts: groupCount(filtered, "manager"),
  };
}

function normalizeRecord(record) {
  const date = parseDate(record["날짜"]);
  return {
    date,
    equipmentId: record["장비ID"] || "",
    equipmentName: record["장비명"] || "",
    location: record["설치위치"] || "미지정",
    issueType: record["이상유형"] || "미지정",
    manager: record["담당자"] || "미지정",
    repairHours: toNumber(record["수리시간_시간"]),
    partReplacement: record["부품교체여부"] || "N",
    cost: toNumber(record["비용_원"]),
    note: record["비고"] || "",
  };
}

function parseDate(value) {
  if (!value) {
    return null;
  }
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toNumber(value) {
  const number = Number(String(value || "").replaceAll(",", ""));
  return Number.isFinite(number) ? number : 0;
}

function sum(records, pickValue) {
  return records.reduce((total, record) => total + pickValue(record), 0);
}

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
}

function groupByMonth(records, valueKey) {
  const map = new Map();
  records.forEach((record) => {
    const label = `${record.date.getFullYear()}-${String(record.date.getMonth() + 1).padStart(2, "0")}`;
    map.set(label, (map.get(label) || 0) + record[valueKey]);
  });
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label, value }));
}

function groupCount(records, key) {
  const map = new Map();
  records.forEach((record) => {
    const label = record[key] || "미지정";
    map.set(label, (map.get(label) || 0) + 1);
  });
  return sortedEntries(map);
}

function groupSum(records, groupKey, valueKey) {
  const map = new Map();
  records.forEach((record) => {
    const label = record[groupKey] || "미지정";
    map.set(label, (map.get(label) || 0) + record[valueKey]);
  });
  return sortedEntries(map);
}

function sortedEntries(map) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"))
    .map(([label, value]) => ({ label, value }));
}

async function loadCsv() {
  const response = await fetch(DATA_PATH);
  if (!response.ok) {
    throw new Error(`CSV 파일을 불러오지 못했습니다. (${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  return new TextDecoder("utf-8").decode(buffer);
}

function populateSelect(select, options, selectedValue, allLabel) {
  select.replaceChildren();
  select.append(new Option(allLabel, ALL));
  options.forEach((option) => {
    select.append(new Option(option, option));
  });
  select.value = selectedValue;
}

function renderApp(records) {
  const controls = {
    year: document.querySelector("#yearFilter"),
    location: document.querySelector("#locationFilter"),
    issueType: document.querySelector("#issueFilter"),
  };

  const getFilters = () => ({
    year: controls.year.value || ALL,
    location: controls.location.value || ALL,
    issueType: controls.issueType.value || ALL,
  });

  const render = () => {
    const model = buildDashboardModel(records, getFilters());
    populateSelect(controls.year, model.filters.years, model.filters.selectedYear, "전체 연도");
    populateSelect(controls.location, model.filters.locations, model.filters.selectedLocation, "전체 위치");
    populateSelect(controls.issueType, model.filters.issueTypes, model.filters.selectedIssueType, "전체 이상유형");

    renderSummary(model.summary);
    renderLineChart(document.querySelector("#monthlyCostChart"), model.monthlyCost, {
      valueFormatter: formatCompactCurrency,
    });
    renderBarChart(document.querySelector("#issueTypeChart"), model.issueTypeCounts.slice(0, 8), {
      valueFormatter: (value) => `${value}건`,
    });
    renderBarChart(document.querySelector("#locationCostChart"), model.locationCost.slice(0, 8), {
      valueFormatter: formatCompactCurrency,
    });
    renderBarChart(document.querySelector("#partReplacementChart"), normalizeReplacement(model.partReplacementCounts), {
      valueFormatter: (value) => `${value}건`,
    });
    renderBarChart(document.querySelector("#managerChart"), model.managerCounts.slice(0, 8), {
      valueFormatter: (value) => `${value}건`,
    });
    renderTable(model.rows);
    document.querySelector("#rowCount").textContent = `${model.rows.length.toLocaleString("ko-KR")}건`;
  };

  Object.values(controls).forEach((control) => {
    control.addEventListener("change", render);
  });
  document.querySelector("#resetFilters").addEventListener("click", () => {
    controls.year.value = ALL;
    controls.location.value = ALL;
    controls.issueType.value = ALL;
    render();
  });

  render();
}

function renderSummary(summary) {
  const values = {
    totalCount: `${summary.totalCount.toLocaleString("ko-KR")}건`,
    totalCost: formatCurrency(summary.totalCost),
    averageRepairHours: `${summary.averageRepairHours.toFixed(1)}시간`,
    partReplacementRate: `${summary.partReplacementRate.toFixed(1)}%`,
  };

  Object.entries(values).forEach(([key, value]) => {
    document.querySelector(`[data-summary="${key}"]`).textContent = value;
  });
}

function renderLineChart(container, data, options = {}) {
  const width = 720;
  const height = 260;
  const padding = { top: 24, right: 24, bottom: 44, left: 68 };
  const max = Math.max(...data.map((item) => item.value), 1);
  const points = data.map((item, index) => {
    const x = padding.left + (data.length === 1 ? 0 : (index / (data.length - 1)) * (width - padding.left - padding.right));
    const y = height - padding.bottom - (item.value / max) * (height - padding.top - padding.bottom);
    return { ...item, x, y };
  });
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const areaPath = points.length
    ? `${path} L ${points.at(-1).x} ${height - padding.bottom} L ${points[0].x} ${height - padding.bottom} Z`
    : "";

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="월별 유지보수 비용 추이">
      <line class="axis" x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}"></line>
      <line class="axis" x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${height - padding.bottom}"></line>
      ${[0, 0.5, 1].map((ratio) => {
        const y = height - padding.bottom - ratio * (height - padding.top - padding.bottom);
        return `<g><line class="grid" x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}"></line><text class="tick" x="12" y="${y + 4}">${options.valueFormatter(max * ratio)}</text></g>`;
      }).join("")}
      <path class="area" d="${areaPath}"></path>
      <path class="line" d="${path}"></path>
      ${points.map((point) => `<circle class="dot" cx="${point.x}" cy="${point.y}" r="4"><title>${point.label}: ${options.valueFormatter(point.value)}</title></circle>`).join("")}
      ${points.filter((_, index) => index % 6 === 0 || index === points.length - 1).map((point) => `<text class="tick month" x="${point.x}" y="${height - 14}">${point.label}</text>`).join("")}
    </svg>
  `;
}

function renderBarChart(container, data, options = {}) {
  const max = Math.max(...data.map((item) => item.value), 1);
  container.innerHTML = data.length
    ? data.map((item) => {
      const width = Math.max(3, (item.value / max) * 100);
      return `
        <div class="bar-row">
          <div class="bar-label" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${width}%"></div>
          </div>
          <div class="bar-value">${options.valueFormatter(item.value)}</div>
        </div>
      `;
    }).join("")
    : `<div class="empty-state">조건에 맞는 데이터가 없습니다.</div>`;
}

function renderTable(rows) {
  const recentRows = [...rows]
    .sort((a, b) => b.date - a.date)
    .slice(0, 8);

  document.querySelector("#recentRows").innerHTML = recentRows.map((row) => `
    <tr>
      <td>${formatDate(row.date)}</td>
      <td>${escapeHtml(row.equipmentName)}</td>
      <td>${escapeHtml(row.location)}</td>
      <td>${escapeHtml(row.issueType)}</td>
      <td>${escapeHtml(row.manager)}</td>
      <td class="number">${row.repairHours.toFixed(1)}</td>
      <td class="number">${formatCurrency(row.cost)}</td>
    </tr>
  `).join("");
}

function normalizeReplacement(data) {
  const labels = { Y: "부품교체", N: "미교체" };
  return data.map((item) => ({ label: labels[item.label] || item.label, value: item.value }));
}

function formatCurrency(value) {
  return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

function formatCompactCurrency(value) {
  if (value >= 100000000) {
    return `${(value / 100000000).toFixed(1)}억`;
  }
  if (value >= 10000) {
    return `${Math.round(value / 10000).toLocaleString("ko-KR")}만`;
  }
  return value.toLocaleString("ko-KR");
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function main() {
  const status = document.querySelector("#status");
  try {
    status.textContent = "CSV 데이터를 불러오는 중";
    const csvText = await loadCsv();
    const records = parseCsv(csvText);
    renderApp(records);
    status.textContent = "데이터 로드 완료";
  } catch (error) {
    status.textContent = "CSV 로드 실패";
    document.querySelector("#app").classList.add("is-error");
    document.querySelector("#errorMessage").textContent = error.message;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", main);
}
