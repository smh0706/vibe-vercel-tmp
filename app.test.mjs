import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseCsv, buildDashboardModel } from "./app.js";

const csvPath = new URL("./실습자료들/장비유지보수_2022-2024.csv", import.meta.url);
const csvBuffer = await readFile(csvPath);
const csvText = new TextDecoder("utf-8").decode(csvBuffer);
const rows = parseCsv(csvText);

assert.equal(rows.length, 229, "CSV should parse all maintenance rows");
assert.deepEqual(Object.keys(rows[0]), [
  "날짜",
  "장비ID",
  "장비명",
  "설치위치",
  "이상유형",
  "담당자",
  "수리시간_시간",
  "부품교체여부",
  "비용_원",
  "비고",
]);

const allModel = buildDashboardModel(rows, {
  year: "all",
  location: "all",
  issueType: "all",
});

assert.equal(allModel.summary.totalCount, 229);
assert.equal(allModel.summary.totalCost, 68233000);
assert.equal(Math.round(allModel.summary.averageRepairHours * 100) / 100, 2.93);
assert.equal(Math.round(allModel.summary.partReplacementRate * 10) / 10, 34.9);
assert.equal(allModel.monthlyCost.length, 36);
assert.equal(allModel.issueTypeCounts[0].label, "베어링마모");
assert.equal(allModel.issueTypeCounts[0].value, 41);

const filteredModel = buildDashboardModel(rows, {
  year: "2024",
  location: "생산2동",
  issueType: "베어링마모",
});

assert.equal(filteredModel.summary.totalCount, 6);
assert.equal(filteredModel.summary.totalCost, 3570000);
assert.equal(filteredModel.monthlyCost.length, 5);

console.log("app data model tests passed");
