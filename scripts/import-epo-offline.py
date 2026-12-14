"""Import licensed EPO B1 extracts with publication number, date, name, country and family.

Example: python3 scripts/import-epo-offline.py /data/extracts/ep_open_*.csv
Use locally downloaded EPO bibliographic extracts. This command makes no network calls.
"""

import argparse
import csv
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path
from tempfile import NamedTemporaryFile


ROOT = Path(__file__).resolve().parents[1]
EPO_SOURCE = "https://www.epo.org/en/searching-for-patents/data/linked-open-data"
LICENSE = "https://creativecommons.org/licenses/by/4.0/"
DATES = re.compile(r"202[1-5]-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])")
EPO_FAMILY = re.compile(r"https?://data\.epo\.org/linked-data/(?:id|data)/simple-family/(\d+)")


def name_key(name):
    value = unicodedata.normalize("NFKD", name).lower().replace("ı", "i")
    return re.sub(r"[^a-z0-9]+", " ", "".join(char for char in value if not unicodedata.combining(char))).strip()


def applicant_registry(config):
    for school in config:
        ror, country = school["ror"], school["countryCode"]
        if not re.fullmatch(r"https://ror\.org/0[0-9a-z]{8}", ror) or not re.fullmatch(r"[A-Z]{2}", country):
            raise ValueError(f"Invalid ROR identity or country: {ror}")
    owners = {}
    for school in config:
        for applicant in school["applicants"]:
            if not applicant["url"].startswith("https://"):
                raise ValueError("Ownership sources require HTTPS")
            for name in [applicant["name"], *applicant.get("variants", [])]:
                key = (school["countryCode"], name_key(name))
                identity = (school["ror"], applicant["name"], applicant["url"])
                if key in owners and owners[key] != identity:
                    raise ValueError(f"Ambiguous applicant alias: {name}")
                owners[key] = identity
    return owners


def extract_grants(files, owners):
    grants = defaultdict(dict)
    proofs = defaultdict(set)
    for path in files:
        with path.open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            if not {"number", "date", "name", "country", "family"}.issubset(reader.fieldnames or []):
                raise ValueError(f"EPO extract lacks required columns: {path.name}")
            for row in reader:
                owner = owners.get((row["country"], name_key(row["name"])))
                if not owner:
                    continue
                date, number = row["date"], row["number"]
                if not DATES.fullmatch(date) or not re.fullmatch(r"\d{7,10}", number):
                    continue
                ror, legal_name, source = owner
                patent = f"EP{number}B1"
                grant = grants[ror].setdefault(patent, {
                    "id": patent, "office": "EP", "date": date,
                    "url": f"https://data.epo.org/publication-server/rest/v1.2/publication-dates/{date.replace('-', '')}/patents/EP{number}NWB1/document.html",
                    "families": set(),
                })
                if grant["date"] != date:
                    raise ValueError(f"Conflicting original publication dates: {patent}")
                family = EPO_FAMILY.fullmatch(row["family"])
                if family:
                    grant["families"].add(f"DOCDB:{family[1]}")
                proofs[ror].add((legal_name, source))
    return grants, proofs


def merge_grants(schools, snapshot, grants, proofs):
    for school in schools:
        ror = school["ror"]
        if not grants.get(ror):
            continue
        existing = snapshot["institutions"].get(ror, {})
        records = {record["id"]: record for record in existing.get("records", [])}
        for patent, grant in grants[ror].items():
            previous = records.get(patent)
            families = grant["families"]
            if previous:
                if previous["date"] != grant["date"]:
                    raise ValueError(f"Conflicting archive dates: {patent}")
                if previous.get("familyId"):
                    families.add(previous["familyId"])
            records[patent] = {key: value for key, value in grant.items() if key != "families"}
            if len(families) > 1 or (previous and previous.get("familyConflict")):
                records[patent]["familyConflict"] = True
            elif len(families) == 1:
                records[patent]["familyId"] = next(iter(families))
        sources = proofs[ror] | {(row["name"], row["url"]) for row in existing.get("applicantSources", [])}
        snapshot["institutions"][ror] = {
            "name": school["name"], "countryCode": school["countryCode"],
            "records": sorted(records.values(), key=lambda item: (item["date"], item["id"])),
            "truncated": existing.get("truncated", False),
            "applicantSources": [{"name": name, "url": source} for name, source in sorted(sources)],
        }
        print(f"{school['name']}: {len(grants[ror])} EPO grants matched to verified applicants")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path, help="Local EPO B1 bibliographic CSV extracts")
    parser.add_argument("--applicants", type=Path, default=ROOT / "scripts/epo-linked-applicants.json")
    parser.add_argument("--output", type=Path, default=ROOT / "worker/epo-linked-index.json")
    args = parser.parse_args()
    schools = json.loads(args.applicants.read_text(encoding="utf-8"))
    metadata = {"source": EPO_SOURCE, "license": LICENSE, "fromYear": 2021, "throughYear": 2025}
    snapshot = json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else {**metadata, "institutions": {}}
    if any(snapshot.get(key) != value for key, value in metadata.items()) or not isinstance(snapshot.get("institutions"), dict):
        raise ValueError("Incompatible EPO archive")
    merge_grants(schools, snapshot, *extract_grants(args.files, applicant_registry(schools)))
    with NamedTemporaryFile("w", encoding="utf-8", dir=args.output.parent, delete=False) as output:
        json.dump(snapshot, output, indent=2, ensure_ascii=False)
        output.write("\n")
    Path(output.name).replace(args.output)


if __name__ == "__main__":
    main()
