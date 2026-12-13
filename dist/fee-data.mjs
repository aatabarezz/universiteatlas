export function attachTuitionEvidence(rows, records) {
  if (rows.length !== records.length) throw new Error("Ücret kanıtı kayıt sayısı eşleşmiyor.");
  return rows.map((row, index) => {
    const record = records[index];
    if (!record || record.index !== index || record.identity?.length !== 3 || !record.identity.every((value, i) => value === row[i + 1])) {
      throw new Error(`Ücret kanıtı eşleşmiyor (${index + 1}).`);
    }
    const { tuition, entryRoute, entryRouteBasis } = record;
    return [...row.slice(0, 5), { ...row[5], tuition, entryRoute, entryRouteBasis }];
  });
}
