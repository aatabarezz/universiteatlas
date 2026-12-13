"""Rebuild the shared QS-position snapshot and test its historical-data fit.

Run python3 scripts/fit-ranking.py. With --check the checked-in snapshot is
compared with a fresh fit without rewriting it.
"""
import argparse
from collections import defaultdict
from dataclasses import dataclass
import json
import math
from pathlib import Path
import re

import numpy as np


ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "dist/calculator"
TARGET = CATALOG / "ranking-snapshot.json"
TURKEY = "Turkey"
VERSION = "qs2027-atlas-v1"
RANK_SCALE = 1000
SCORE_CENTER = 40
SCORE_SCALE = 20
NEIGHBORS = 9
INCREMENT = 25
STUDY_CUTOFF = 1400.5
PRIOR_WEIGHTS = np.array([.25, .30, .1125, .15, .0525, .09, .045])
SMALL_PROBABILITY = 1e-300


@dataclass(frozen=True)
class School:
    identifier: str
    country: str
    name: str
    position: float
    lower: int | None
    upper: int | None
    private: bool
    components: tuple

    @property
    def midpoint(self):
        return None if self.upper is None else (self.lower + self.upper) / 2


def read(path):
    return json.loads(path.read_text())


def parse_qs(label):
    if not label:
        return None, None
    ranks = [int(text) for text in re.findall(r"\d+", label.replace(".", ""))]
    return ranks[0], None if label.endswith("+") else ranks[-1]


def make_school(entry, dimensions, sector_overrides=None):
    lower, upper = parse_qs((entry["qs"] or {}).get("label"))
    atlas = entry["atlas"] or {}
    return School(
        entry["id"], entry["country"], atlas.get("name", entry["name"]),
        entry["the"]["position"], lower, upper,
        (sector_overrides or {}).get(entry["id"], bool(entry["private"])),
        tuple(atlas.get("components", {}).get(dimension) for dimension in dimensions),
    )


def normal_tail(value):
    return math.erfc(value / math.sqrt(2)) / 2


tail = np.vectorize(normal_tail, otypes=[float])


def interval_loss(lower, upper, mean, sd):
    start, end = (lower - mean) / sd, (upper - mean) / sd
    mass = np.where(start > 0, tail(start) - tail(end), tail(-end) - tail(-start))
    return -np.log(np.maximum(mass, SMALL_PROBABILITY))


def minimize(objective, initial):
    """Small BFGS fit with backtracking, matching the archived model recipe."""
    point = np.array(initial, dtype=float)
    identity = np.eye(len(point))
    inverse = identity.copy()

    def gradient(values):
        derivatives = []
        for index, value in enumerate(values):
            delta = identity[index] * (1e-5 * max(1, abs(value)))
            derivatives.append((objective(values + delta) - objective(values - delta)) / (2 * np.linalg.norm(delta)))
        return np.array(derivatives)

    cost = objective(point)
    slope = gradient(point)
    for _ in range(180):
        if np.linalg.norm(slope) < 1e-6:
            break
        direction = -inverse @ slope
        descent = slope @ direction
        if descent >= 0:
            inverse = identity.copy()
            direction = -slope
            descent = slope @ direction
        step = 1.
        while step > 1e-9 and objective(point + step * direction) > cost + 1e-4 * step * descent:
            step /= 2
        if step <= 1e-9:
            break
        move = step * direction
        updated = point + move
        updated_slope = gradient(updated)
        change = updated_slope - slope
        curvature = move @ change
        if curvature > 1e-13:
            rotation = identity - np.outer(move, change) / curvature
            inverse = rotation @ inverse @ rotation.T + np.outer(move, move) / curvature
        point, cost, slope = updated, objective(updated), updated_slope
    return point


def discrepancy_limits(schools):
    lower = np.array([(row.lower - .5) / RANK_SCALE for row in schools])
    upper = np.array([math.inf if row.upper is None else (row.upper + .5) / RANK_SCALE for row in schools])
    return lower, upper


def study_design(schools, use_sector):
    return np.array([[1., row.position / RANK_SCALE, float(row.private)] if use_sector
                     else [1., row.position / RANK_SCALE] for row in schools])


def fit_the(schools, use_sector):
    design = study_design(schools, use_sector)
    lo, hi = discrepancy_limits(schools)
    finite = np.isfinite(hi)
    initial = np.linalg.lstsq(design[finite], (lo[finite] + hi[finite]) / 2, rcond=None)[0]

    def cost(pars):
        sigma = math.exp(np.clip(pars[-1], -6, 2))
        return interval_loss(lo, hi, design @ pars[:-1], sigma).mean()

    return minimize(cost, [*initial, math.log(.3)])[:-1]


def fit_rubric_weights(schools):
    inputs = np.array([school.components for school in schools])
    target = np.array([school.midpoint / RANK_SCALE for school in schools])
    design = -(inputs - inputs.mean(axis=0))
    contrast = np.eye(len(PRIOR_WEIGHTS)) - np.outer(PRIOR_WEIGHTS, np.ones(len(PRIOR_WEIGHTS)))
    system = design.T @ design / len(inputs) + .01 * (contrast.T @ contrast)
    vector = design.T @ (target - target.mean()) / len(inputs)
    beta = np.zeros(inputs.shape[1])
    for _ in range(1500):
        previous = beta.copy()
        for feature in range(len(beta)):
            beta[feature] = max(0, (vector[feature] - system[feature] @ beta +
                                    system[feature, feature] * beta[feature]) / system[feature, feature])
        if np.max(abs(previous - beta)) < 1e-10:
            break
    total = beta.sum()
    return .75 * PRIOR_WEIGHTS + .25 * beta / total if total > 0 else PRIOR_WEIGHTS.copy()


def composite(school, weights):
    return float(np.dot(school.components, weights) * 100)


def fit_adjustment(schools, base, weights):
    lo, hi = discrepancy_limits(schools)
    initial_means = study_design(schools, True) @ base
    design = np.array([[1, (composite(row, weights) - SCORE_CENTER) / SCORE_SCALE] for row in schools])

    def cost(pars):
        mean = initial_means + design @ pars[:-1]
        sigma = math.exp(np.clip(pars[-1], -6, 2))
        # The study sample includes only already-ranked private institutions up to 1400.
        condition = np.log(np.maximum(tail((mean - STUDY_CUTOFF / RANK_SCALE) / sigma), SMALL_PROBABILITY))
        return (interval_loss(lo, hi, mean, sigma) + condition).mean() + .005 * pars[1] ** 2

    return minimize(cost, [0, -.12, math.log(.27)])[:-1]


def supporting_score(school, peers, weights):
    distances = sorted((abs(resident.position - school.position), resident.identifier, resident) for resident in peers)
    cutoff = distances[min(NEIGHBORS, len(distances)) - 1][0]
    observed = [composite(peer, weights) for distance, _, peer in distances if distance <= cutoff]
    return min(max(composite(school, weights), min(observed)), max(observed))


def train(reference, evidence):
    base = fit_the(reference, True)
    the_only = fit_the(reference, False)
    weights = fit_rubric_weights(evidence)
    adjustment = fit_adjustment(evidence, base, weights)
    return base, the_only, weights, adjustment


def predict(school, evidence, trained):
    base, the_only, weights, adjustment = trained
    position = school.position / RANK_SCALE
    score = supporting_score(school, evidence, weights)
    raw = np.dot([1, position, float(school.private)], base) + np.dot([1, (score - SCORE_CENTER) / SCORE_SCALE], adjustment)
    return float(raw * RANK_SCALE), float(np.dot([1, position], the_only) * RANK_SCALE), score


def metrics(rows, output):
    errors = [abs(predicted - row.midpoint) for row, predicted in zip(rows, output)]
    band_errors = [max(row.lower - value, value - row.upper, 0) for row, value in zip(rows, output)]
    exact = [error for row, error in zip(rows, errors) if row.lower == row.upper]
    return {"count": len(rows), "exactCount": len(exact), "bandCount": len(rows)-len(exact),
            "midpointMAE": round(float(np.mean(errors)), 2),
            "bandDistanceMAE": round(float(np.mean(band_errors)), 2),
            "exactMAE": round(float(np.mean(exact)), 2) if exact else None}


def grouped_country_folds(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[row.country].append(row)
    folds = [[] for _ in range(5)]
    for _, group in sorted(groups.items(), key=lambda pair: (-len(pair[1]), pair[0])):
        min(folds, key=len).extend(group)
    return folds


def validate(reference, evidence, folds, holdout_countries):
    rows, predictions, baselines, counts = [], [], [], []
    for fold in folds:
        country = {row.country for row in fold} if holdout_countries else set()
        institutions = {row.identifier for row in fold}

        def trainable(row):
            return row.country not in country and row.identifier not in institutions

        base_rows = [row for row in reference if trainable(row)]
        study_rows = [row for row in evidence if trainable(row)]
        fitted = train(base_rows, study_rows)
        for row in fold:
            prediction, baseline, _ = predict(row, study_rows, fitted)
            rows.append(row)
            predictions.append(prediction)
            baselines.append(baseline)
        counts.append({"test": len(fold), "trainTHE": len(base_rows), "trainRubric": len(study_rows),
                       "heldCountries": sorted(country)})
    return {"rubric": metrics(rows, predictions), "theOnly": metrics(rows, baselines), "folds": counts}


def round_rank(rank):
    return max(1, math.floor(rank / INCREMENT + .5) * INCREMENT)


def build():
    source = read(ROOT / "scripts/ranking-normalization.json")
    definitions = source["weightLabels"]
    dimensions = [field["id"] for field in definitions]
    entries = {school["id"]: school for school in read(CATALOG / "institutions.json")["schools"]}
    cohorts = read(ROOT / "scripts/ranking-cohorts.json")
    reference = [make_school(entries[identifier], dimensions, cohorts["referenceSectorOverrides"])
                 for identifier in cohorts["referenceIds"] if entries[identifier]["country"] != TURKEY]
    evidence = [make_school(entries[identifier], dimensions) for identifier in cohorts["evidenceIds"]]
    turkey = [make_school(entries[identifier], dimensions) for identifier in cohorts["turkeyIds"]]
    assert len({row.identifier for row in reference}) == len(reference)
    assert len({row.identifier for row in evidence}) == len(evidence)
    assert all(row.country != TURKEY for row in reference + evidence)
    assert all(row.country == TURKEY for row in turkey)
    assert all(row.lower is not None for row in reference)
    assert all(row.upper is not None and row.upper < STUDY_CUTOFF and all(value is not None for value in row.components)
               for row in evidence)

    fitted = train(reference, evidence)
    base, the_only, weights, adjustment = fitted
    ordered = sorted(evidence, key=lambda row: (row.midpoint, row.identifier))
    country = validate(reference, evidence, grouped_country_folds(evidence), True)
    school = validate(reference, evidence, [ordered[index::5] for index in range(5)], False)
    turkey_known = [row for row in turkey if row.upper is not None]
    turkey_test = validate(reference, evidence, [turkey_known], True)
    estimates = {}
    for row in turkey:
        raw, baseline, supported = predict(row, evidence, fitted)
        entry = entries[row.identifier]
        estimates[row.name] = {"schoolId": row.identifier, "rank": round_rank(raw), "rawRank": round(raw, 5),
                               "score": round(composite(row, weights), 6), "modelScore": round(supported, 6),
                               "theOnlyRank": round_rank(baseline), "official": entry["qs"], "the": entry["the"]}
    estimates = dict(sorted(estimates.items(), key=lambda entry: (entry[1]["rawRank"], entry[0])))
    model = {"globalCoefficients": [round(float(value), 12) for value in base],
             "theOnlyCoefficients": [round(float(value), 12) for value in the_only],
             "rubricAdjustmentCoefficients": [round(float(value), 12) for value in adjustment],
             "weights": [{**field, "weight": round(float(weight), 12)} for field, weight in zip(definitions, weights)],
             "displayIncrement": INCREMENT, "neighborCount": NEIGHBORS, "scoreCenter": SCORE_CENTER,
             "scoreScale": SCORE_SCALE, "rankScale": RANK_SCALE,
             "peers": [{"schoolId": row.identifier, "thePosition": row.position,
                        "score": round(composite(row, weights), 8)} for row in evidence]}
    band_positions, rank_references = spread_in_bands(entries, dimensions, weights)
    return {"version": VERSION, "dataPeriod": {"articles": [2021, 2024], "patents": [2025, 2025]},
            "model": model, "normalization": source["normalization"], "estimates": estimates,
            "bandPositions": band_positions, "rankReferences": rank_references,
            "training": {"referenceCount": len(reference), "evidenceCount": len(evidence),
                         "openEndedQS": sum(row.upper is None for row in reference),
                         "countries": len({row.country for row in reference}), "excludedCountry": TURKEY},
            "validation": {"countryHoldout": country, "schoolHoldout": school, "turkeyHoldout": turkey_test,
                           "currentEvidencePeriodValidated": False}}


def spread_in_bands(entries, dimensions, weights):
    bands = defaultdict(list)
    the = {}
    for entry in entries.values():
        atlas = entry["atlas"]
        if not atlas:
            continue
        name = atlas["name"]
        if entry["the"]:
            record = entry["the"]
            the[name] = [record["rank"], record["lower"], record["upper"]]
        lo, hi = parse_qs((entry["qs"] or {}).get("label"))
        if lo is not None and hi is not None and lo != hi:
            score = np.dot([atlas["components"][dimension] for dimension in dimensions], weights) * 100
            bands[lo, hi].append((name, float(score)))
    positions = {}
    for (lo, hi), peers in sorted(bands.items()):
        for index, (name, score) in enumerate(sorted(peers, key=lambda pair: (-pair[1], pair[0].casefold()))):
            x = lo + (hi - lo) * (index + .5) / len(peers)
            positions[name] = [round(x, 2), lo, hi, round(score, 2)]
    return positions, the


def compare(previous, rebuilt, path="snapshot"):
    if isinstance(previous, dict) and isinstance(rebuilt, dict) and previous.keys() == rebuilt.keys():
        for key in previous:
            compare(previous[key], rebuilt[key], f"{path}.{key}")
        return
    if isinstance(previous, list) and isinstance(rebuilt, list) and len(previous) == len(rebuilt):
        for index, (old, new) in enumerate(zip(previous, rebuilt)):
            compare(old, new, f"{path}[{index}]")
        return
    if type(previous) is float and type(rebuilt) is float and math.isclose(previous, rebuilt, abs_tol=2e-5, rel_tol=1e-6):
        return
    if previous != rebuilt:
        raise SystemExit(f"{path}: expected {previous}, rebuilt {rebuilt}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    built = build()
    if args.check:
        compare(read(TARGET), built)
    else:
        TARGET.write_text(json.dumps(built, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({key: {name: row[name] for name in ("rubric", "theOnly")}
                      for key, row in built["validation"].items() if isinstance(row, dict)}, indent=2))


if __name__ == "__main__":
    main()
