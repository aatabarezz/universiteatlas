let snapshotRequest;

export function loadRankingSnapshot() {
  snapshotRequest ??= fetch(new URL("./calculator/ranking-snapshot.json", import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error("Sıralama verisi yüklenemedi.");
      return response.json();
    })
    .catch(error => {
      snapshotRequest = null;
      throw error;
    });
  return snapshotRequest;
}

export function supportedInterval(model, position) {
  const nearest = model.peers.map(peer => ({ score: peer.score, distance: Math.abs(peer.thePosition - position) }))
    .sort((a, b) => a.distance - b.distance);
  const limit = nearest[Math.min(model.neighborCount, nearest.length) - 1].distance;
  const scores = nearest.filter(peer => peer.distance <= limit).map(peer => peer.score);
  return [Math.min(...scores), Math.max(...scores)];
}

export function rankAt(model, thePosition, rubricScore, privateCampus) {
  const [baseline, theFactor, privateFactor] = model.globalCoefficients;
  const [adjustment, rubricFactor] = model.rubricAdjustmentCoefficients;
  return (baseline + theFactor * thePosition / model.rankScale + privateFactor * Number(privateCampus) +
    adjustment + rubricFactor * (rubricScore - model.scoreCenter) / model.scoreScale) * model.rankScale;
}
