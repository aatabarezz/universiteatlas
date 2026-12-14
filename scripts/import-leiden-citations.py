#!/usr/bin/env python3
"""Build the calculator's CC0 CWTS Leiden Open Edition citation snapshot.

Requires openpyxl. With no arguments, fetch the official source files. Use
--inputs UNIVERSITIES_XLSX FULL_LIST_HTML FRACTIONAL_LIST_HTML to build offline.
"""

import argparse
from html import unescape
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from openpyxl import load_workbook


UNIVERSITIES = (
    "https://zenodo.org/records/23598718/files/"
    "CWTS%20Leiden%20Ranking%20Open%20Edition%202026%20-%20Universities.xlsx?download=1"
)
LIST = "https://open.leidenranking.com/Ranking2026/Ranking2026ListResult"
PERIOD = "2021–2024"
ROW = re.compile(r"<tr\b[^>]*>(.*?)</tr>", re.S)
IDENTITY = re.compile(
    r'<td class="university " id="(\d+)"><a href="/ranking/2026/university/\1">'
    r'<span data-tooltip="(.*?)" style=[^>]*>.*?</span><span[^>]*><img [^>]*\balt="([^"]+)"', re.S
)
VALUES = re.compile(r'class="publicationLink"[^>]*>([^<]+)</a>')


def get(url, form=None):
    body = urlencode(form).encode() if form is not None else None
    headers = {"User-Agent": "UniversiteAtlas/1.0"}
    if body is not None:
        headers["X-Requested-With"] = "XMLHttpRequest"
    with urlopen(Request(url, data=body, headers=headers), timeout=40) as response:
        return response.read()


def list_data(fractional):
    return get(LIST, {
        "field_id": 0, "continent_code": "", "country_code": "",
        "performance_dimension": 0 if fractional else 1,
        "ranking_indicator": 3 if fractional else 1,
        "fractional_counting": str(fractional).lower(), "core_pubs_only": "true",
        "number_of_publications": 0, "period_id": 16, "period_text": PERIOD, "order_by": "p",
    })


def registry(data):
    book = load_workbook(BytesIO(data), read_only=True, data_only=True)
    try:
        rows = iter(book["Universities"].values)
        if next(rows) != ("University", "ROR ID", "Country"):
            raise ValueError("Unexpected CWTS university registry headers")
        index = {}
        for name, ror, country in rows:
            key = (name.strip(), country.strip())
            if key in index:
                raise ValueError(f"Ambiguous CWTS university: {key}")
            index[key] = ror
        return index
    finally:
        book.close()


def read_list(data, fractional):
    markup = data.decode("utf-8")
    header = unescape(markup.partition("</thead>")[0])
    expected = 'id="pp_top_10"' if fractional else 'id="pp_collab"'
    if expected not in header or PERIOD not in header or ("counted fractionally" in header) != fractional:
        raise ValueError("Unexpected Leiden indicator, period, or counting mode")
    rows = {}
    for match in ROW.finditer(markup):
        row = match.group(1)
        identity = IDENTITY.search(row)
        if not identity:
            continue
        id_text, name, country = identity.groups()
        name, country = unescape(name).strip(), unescape(country).strip()
        values = VALUES.findall(row)
        if len(values) != 3 or id_text in rows:
            raise ValueError(f"Unexpected Leiden row for {name}")
        count = int(values[0].replace(",", ""))
        share = round(float(values[2].removesuffix("%")) / 100, 4) if fractional else None
        if fractional and not 0 <= share <= 1:
            raise ValueError(f"Invalid Leiden percentile share for {name}")
        rows[id_text] = (name, country, count, share)
    if not rows:
        raise ValueError("Empty Leiden list")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", nargs=3, type=Path, metavar=("REGISTRY", "FULL", "FRACTIONAL"))
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "dist/calculator/leiden-citations.json")
    args = parser.parse_args()
    data = [path.read_bytes() for path in args.inputs] if args.inputs else [get(UNIVERSITIES), list_data(False), list_data(True)]
    rors = registry(data[0])
    full = read_list(data[1], False)
    fractional = read_list(data[2], True)
    if full.keys() != fractional.keys():
        raise ValueError("Leiden full and fractional list institutions differ")
    rows = []
    for id_text in sorted(full, key=int):
        name, country, publications, _ = full[id_text]
        other_name, other_country, fractional_publications, rate = fractional[id_text]
        if (name, country) != (other_name, other_country) or fractional_publications > publications:
            raise ValueError(f"Leiden list mismatch for {name}")
        rows.append([int(id_text), name, country, rors.get((name, country)), publications, fractional_publications, rate])
    snapshot = {"edition": 2026, "period": PERIOD, "rows": rows}
    args.output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(rows)} institutions, {sum(bool(row[3]) for row in rows)} exact ROR matches")


if __name__ == "__main__":
    main()
