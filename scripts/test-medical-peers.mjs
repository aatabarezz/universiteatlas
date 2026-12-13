import { strict as assert } from "node:assert";
import { test } from "node:test";
import { medicalBenchmark } from "../dist/medical-peers.mjs";

const medicine = "Tıp ve diş hekimliği";
const turkey = "Türkiye · yerel YKS";
const fee = (school, price, entryRoute, category = medicine, listOnly = false) =>
  [100, price, category, school, category === turkey ? ["medicine"] : null, { school, entryRoute, listOnly }];

test("matches only same-route schools and weights each school equally across fees", () => {
  const local = fee("YKS", 450, "direct", turkey);
  const localGraduate = fee("Lisans sonrası", 900, "prior-university", turkey);
  const data = [
    local, localGraduate,
    fee("Birinci", 100, "direct"), fee("Birinci", 200, "direct"),
    fee("İkinci", 300, "direct"), fee("Üçüncü", 1000, "prior-university"),
  ];
  const { byRecord, groups } = medicalBenchmark(data, turkey, medicine);
  assert.deepEqual(byRecord.get(local), {
    route: "direct", peerCount: 2, peerFeeCount: 3, peerMedian: 225, premium: 100,
  });
  assert.equal(byRecord.get(localGraduate).peerMedian, 1000);
  assert.deepEqual(groups.map(({ foreignCount, localCount }) => [foreignCount, localCount]), [[2, 1], [1, 1]]);
});

test("keeps unknown and inactive fees out of comparison and refreshes the supplied scope", () => {
  const local = fee("YKS", 450, "direct", turkey);
  const unknown = fee("Bilinmiyor", 700, null, turkey);
  const listOnly = fee("Liste", 500, "direct", turkey, true);
  const foreign = fee("Emsal", 550, "prior-university");
  const matched = fee("Lise", 200, "direct");
  const sameArea = [100, 690, "Diğer", "Ücret", null, { school: "Kategori dışı", entryRoute: "direct" }];
  const scopedRows = [local, unknown, listOnly, foreign, sameArea, fee("Belirsiz", 50, null)];
  const before = medicalBenchmark([matched, ...scopedRows], turkey, medicine);
  const after = medicalBenchmark(scopedRows, turkey, medicine);
  assert.equal(before.byRecord.get(local).peerMedian, 200);
  assert.deepEqual(after.byRecord.get(local), {
    route: "direct", peerCount: 0, peerFeeCount: 0, peerMedian: null, premium: null,
  });
  assert.equal(after.byRecord.get(unknown).premium, null);
  assert.equal(after.byRecord.has(listOnly), false);
  assert.deepEqual(after.unmatched, { local: 1, foreign: 1 });
});
