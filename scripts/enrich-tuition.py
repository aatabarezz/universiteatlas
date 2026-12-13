"""Reconnect chart observations with their archived, cited tariff rows."""

import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import unicodedata

SHEETS = {
    "Mühendislik": "Mühendislik",
    "Tıp": "Tıp ve diş hekimliği",
    "Diğer": "Diğer",
    "Türkiye": "Türkiye · yerel YKS",
}
ROUTE_EVIDENCE = {
    ("New York University (NYU)", "Grossman School of Medicine, MD"): (
        "prior-university", "https://med.nyu.edu/education/md-degree/md-admissions/how-to-apply",
        "Uluslararası adayların kayıt öncesi ABD veya Kanada’daki akredite bir kurumdan lisans derecesi gerekir.",
    ),
    ("Université catholique de Louvain (UCLouvain)", "Tıp, ilk lisans döngüsü"): (
        "direct", "https://uclouvain.be/prog-2026-md1ba.pdf#page=16",
        "İlk döngü tıp. Yabancı lise yeterliliği ve Belçika Fransız Topluluğunun seçme koşulları uygulanır.",
    ),
    ("UCSI University", "Doctor of Medicine, ilk yıl"): (
        "direct", "https://www.ucsiuniversity.edu.my/programmes/doctor-medicine-md",
        "STPM, A-Level veya denk üniversite öncesi diploma ya da hazırlık programı kabul edilir.",
    ),
    ("Case Western Reserve University", "School of Dental Medicine, DMD"): (
        "prior-university",
        "https://case.edu/dental/prospective-students/doctor-dental-medicine-dmd/apply-cwru-sodm/checklist-dmd-applicants",
        "DMD için en az 90 üniversite kredisi gerekir. Bunların en az 60'ı ve önkoşul dersleri ABD veya Kanada'daki akredite kurumlardan olmalıdır.",
    ),
    ("Università Vita-Salute San Raffaele", "International Medical Doctor Program, 1. yıl"): (
        "direct", "https://www.unisr.it/en/servizi/ammissioni/international-medical-doctor-program",
        "Son sınıf öğrencileri ve yabancı lise diploması sahipleri, diploma değerlendirmesi ve programın seçme sınavıyla başvurabilir.",
    ),
    ("Al Ain University", "Bachelor of Dental Surgery — Abu Dabi, diş hekimliği"): (
        "direct", "https://dentistry.aau.ac.ae/en/admission/undergraduate/general-admission-requirements",
        "Beş yıllık Dental Surgery lisansına lise diploması, fen dersleri ve İngilizce koşullarıyla başvurulur.",
    ),
    ("Keio University", "Tıp — 6 yıl, Japonca"): (
        "direct", "https://www.keio.ac.jp/fixed-files/ryugaku_medicine_youkou.pdf",
        "2027 uluslararası birinci sınıf tıp başvurusu lise yeterliliği ve Japonca değerlendirme gerektirir.",
    ),
    ("Ajman University", "Doctor of Medicine, 6 yıllık giriş"): (
        "direct", "https://www.ajman.ac.ae/en/medicine/college-programs/programs/doctor-of-medicine-md-6-year-program",
        "Lise müfredatından başlayan altı yıllık 2+4 programdır. Yayımlanan ücret bu program içindir.",
    ),
    ("Saint Louis University", "Doctor of Medicine (MD)"): (
        "prior-university", "https://www.slu.edu/medicine/medical-education/md/admissions/requirements-standards.php",
        "Standart MD başvurusu üniversite düzeyindeki önkoşulları gerektirir. Uluslararası başvuruların 2028 döngüsünden itibaren ayrı koşulları vardır.",
    ),
    ("Yonsei University", "Pre-Medicine, Seoul – altı yıllık hekimlik rotası"): (
        "direct", "https://www2.yonsei.ac.kr/entrance/2026/intl/2026_3_docu/2026.3_Int_Application_Guide%28Eng%29.pdf#page=18",
        "Uluslararası Pre-Medicine başvurusu lise yeterliliği ve TOPIK 5 gerektirir.",
    ),
    ("China Medical University", "Doctor of Medicine – altı yıllık hekimlik programı"): (
        "direct", "https://cmucia.cmu.edu.tw/admission_international.html",
        "Tayvan’daki altı yıllık uluslararası tıp başvurusunun giriş yolu lise diplomasıdır.",
    ),
    ("University of Santo Tomas", "Doctor of Medicine (Manila), 1. yıl"): (
        "prior-university", "https://medadmission.ust.edu.ph/home?id=yellow",
        "MD kaydı öncesinde lisans derecesinin tamamlanması ve NMAT gereklidir.",
    ),
    ("The University of Notre Dame, Australia", "Doctor of Medicine (MD)"): (
        "prior-university", "https://www.notredame.edu.au/study/international-students/international-pathways-medicine",
        "Yayımlanan tarife dört yıllık MD aşamasına aittir. Liseden başlayan güvenceli yolda dahi MD öncesinde lisans aşaması vardır.",
    ),
    ("Lebanese American University", "Medicine MD, 1. yıl"): (
        "prior-university", "https://medicine.lau.edu.lb/admissions/",
        "MD kabulünde lisans notu, üniversite önkoşul dersleri ve MCAT değerlendirilir.",
    ),
    ("IMU University", "Bachelor of Medicine and Bachelor of Surgery (MBBS), IMU yolu"): (
        "direct", "https://imu.edu.my/academics/undergraduate/medicine/",
        "Beş yıllık IMU yolu A-Level veya denk lise sonrası hazırlık yeterlilikleriyle başlar.",
    ),
}
NYU_AID = "https://med.nyu.edu/education/md-degree/affordability-financial-aid/cost-attendance/"


def key(value):
    return " ".join(unicodedata.normalize("NFKC", str(value or "")).casefold().split())


def plain_key(value):
    folded = key(value).replace("ı", "i")
    return "".join(c for c in unicodedata.normalize("NFKD", folded) if not unicodedata.combining(c))


def url(cell):
    value = cell.hyperlink.target if cell.hyperlink else cell.value
    return value if isinstance(value, str) and value.startswith("https://") else None


def price_rows(book):
    by_school = defaultdict(list)
    for sheet, category in SHEETS.items():
        for cells in book[sheet].iter_rows(min_row=6):
            row = [cell.value for cell in cells]
            if not isinstance(row[7], (int, float)):
                continue
            _, _, school, _, _, program, year, usd, usd_max, status, currency, amount, amount_max, extra, extra_period, path, language, note, *_ = row
            source, secondary, third = map(url, cells[18:21])
            if not source or not currency or not isinstance(amount, (int, float)):
                raise ValueError(f"Missing original tariff evidence in {sheet} row {cells[0].row}: {school} / {program}")
            by_school[(key(school), category)].append({
                "category": category, "sheet": sheet, "row": cells[0].row, "school": school,
                "program": program, "academicYear": str(year), "usdMin": usd, "usdMax": usd_max,
                "tariffStatus": status, "currency": currency, "amount": amount, "amountMax": amount_max,
                "extraFee": extra, "extraFeePeriod": extra_period, "sourceUrl": source,
                "secondarySourceUrl": secondary, "thirdSourceUrl": third, "publishedRoute": path,
                "language": language, "eligibility": note,
            })
    return by_school


def fx_rates(book):
    rates = {}
    for _, code, _, usd_rate, date, source, *_ in book["Kurlar"].iter_rows(min_row=6):
        if not code.value:
            continue
        rates[code.value] = {
            "fxUsdPerUnit": usd_rate.value, "fxDate": str(date.value), "fxSourceUrl": url(source),
        }
    return rates


def match_observation(observation, by_school, used):
    _, fee, category, label, _, metadata = observation
    school = metadata["school"]
    suffix = label.split(" · QS ", 1)[1].split(" · ", 1)[1]
    local = category == SHEETS["Türkiye"]
    candidates = [
        x for x in by_school[(key(school), category)]
        if (x["sheet"], x["row"]) not in used
        and abs(x["usdMin"] - fee) <= (1e-7 if local else 0.501)
    ]
    if local:
        program_key = plain_key(suffix)
        candidates = [
            x for x in candidates if program_key.startswith(plain_key(x["program"].split(" · ", 1)[0]))
        ]
    else:
        label_key = key(suffix)
        candidates = [
            x for x in candidates if key(f'{x["program"]} ({x["academicYear"]})') == label_key
        ]
    if not candidates:
        raise ValueError(f"Unable to match an original tariff for {label} ({fee})")
    if len(candidates) > 1:
        business_keys = {
            (x["currency"], x["amount"], x["amountMax"], x["sourceUrl"], x["publishedRoute"]) for x in candidates
        }
        if len(business_keys) > 1:
            raise ValueError(f"Conflicting source candidates for {label} ({fee}): {candidates!r}")
    winner = candidates[0]
    used.add((winner["sheet"], winner["row"]))
    return winner


# Evidence may be in the structured entry column, the archived provider notes, or
# the linked programme title. Degree initials alone cannot classify a medical route.
AFTER_UNIVERSITY = re.compile(
    r"universite egitimi sonrasi|lisans sonrasi|lisans duzeyinde onkosul|lisans derecesi gerekir|"
    r"lisansi ve onkosul|graduate.entry|undergraduate credits required"
)
BEFORE_UNIVERSITY = re.compile(
    r"lise(?:den| sonrasi| diplomas| mezun| denk|nin son| programlari| notlari)|"
    r"lisenin son|lise dengi|denklikli lise|dogrudan hekimlik|egitimde 7.12|"
    r"ilk lisans dongusu|neet.ug|7.12. sinif"
)
UNDERGRADUATE = re.compile(r"\blisans\b|\bbachelor\b|\bundergraduate\b|\bpregrado\b|\blicenciatura\b|\bbsc\b|\bfirst.year\b")
ADMISSION_LINK = re.compile(
    r"admission|admiss|admisio|kabul|aday|applicat|apply|prospective|"
    r"convalidacion|enrol|requisitos|instructions-guidelines|yerlestirme|/yks|yuksekogretim-programlari",
    re.IGNORECASE,
)
FEE_LINK = re.compile(r"tuition|/fees?(?:/|$|[?#])|cost-of-attendance|fiyat|tarife", re.IGNORECASE)
ADMISSION_NOTE = re.compile(
    r"kabul|basvuru|denklik|kontenjan|yks|onceki egitim|pre.?requisite|"
    r"ilk kayit yolu|yabanci aday|ulkeler|sinav|diploma|lise|lisans sonrasi"
)


def admission_details(tariff):
    local = tariff["category"] == SHEETS["Türkiye"]
    medical = tariff["category"] == SHEETS["Tıp"]
    original_note = tariff["eligibility"] or ""
    note = plain_key(original_note)
    program = plain_key(tariff["program"])
    published = plain_key(tariff["publishedRoute"])
    evidence = ROUTE_EVIDENCE.get((tariff["school"], tariff["program"])) if medical else None
    available_links = [tariff[k] for k in ("secondarySourceUrl", "thirdSourceUrl", "sourceUrl") if tariff[k]]
    verified_link = next((
        link for link in available_links if ADMISSION_LINK.search(link) and not FEE_LINK.search(link)
    ), None)
    if evidence:
        entry, admission_page, addition = evidence
        original_note = f"{addition} {original_note}".strip()
        return entry, "official-admission-page", admission_page, original_note
    if local:
        return "direct", "yks-cohort", verified_link, original_note
    if AFTER_UNIVERSITY.search(published):
        return "prior-university", "published-entry-column", verified_link, original_note
    if BEFORE_UNIVERSITY.search(published):
        return "direct", "published-entry-column", verified_link, original_note
    if AFTER_UNIVERSITY.search(note):
        return "prior-university", "published-admission-note", verified_link, original_note
    if BEFORE_UNIVERSITY.search(note) or BEFORE_UNIVERSITY.search(program):
        return "direct", "published-admission-note", verified_link, original_note
    if not medical and UNDERGRADUATE.search(program):
        return "direct", "published-undergraduate-tariff", verified_link, original_note
    return None, None, verified_link, original_note


def complete_metadata(tariff, rates):
    route, route_basis, admission_page, eligibility = admission_details(tariff)
    metadata = {k: v for k, v in tariff.items() if k not in {"category", "school", "publishedRoute", "eligibility"}}
    metadata.update(rates[tariff["currency"]])
    metadata.update({
        "eligibility": eligibility or None,
        "eligibilityStatus": "documented-note" if eligibility and ADMISSION_NOTE.search(plain_key(eligibility)) else "not-detailed",
        "admissionUrl": admission_page,
        "periodStatus": "dated" if re.search(r"\b20\d{2}\b", tariff["academicYear"]) else "undated",
        "basis": "published-tariff",
        "netAmount": None, "netUsd": None, "netBasis": None, "netSourceUrl": None,
    })
    price_status = plain_key(tariff["tariffStatus"])
    title = plain_key(tariff["program"])
    if "kontenjan yok" in price_status:
        metadata["basis"] = "list-no-full-seat"
    elif re.search(r"^odenecek|%50 indirimli yks", f"{price_status} {title}"):
        metadata.update({
            "basis": "published-net-tariff",
            "netAmount": tariff["amount"],
            "netUsd": tariff["usdMin"],
            "netBasis": "published-local-cohort-scholarship",
            "netSourceUrl": tariff["sourceUrl"],
        })
    elif "brut tarife + otomatik burs" in price_status and "net ogrenim 0 usd" in plain_key(eligibility):
        metadata.update({
            "basis": "published-gross-with-automatic-aid",
            "netAmount": 0,
            "netUsd": 0,
            "netBasis": "automatic-full-tuition-scholarship",
            "netSourceUrl": NYU_AID,
        })
    elif "yaklasik" in price_status or "gosterge" in price_status:
        metadata["basis"] = "published-estimate"
    elif "tam ucretli kontenjan" in price_status:
        metadata["basis"] = "full-fee-seat"

    calculated = metadata["amount"] * metadata["fxUsdPerUnit"]
    calculated_max = metadata["amountMax"] * metadata["fxUsdPerUnit"]
    if abs(calculated - metadata["usdMin"]) > 1e-6 or abs(calculated_max - metadata["usdMax"]) > 1e-6:
        raise ValueError(f"Incorrect archived currency conversion for {tariff['school']}: {calculated} != {metadata['usdMin']}")
    return {"entryRoute": route, "entryRouteBasis": route_basis, "tuition": metadata}


def apply_source_updates(records):
    path = Path(__file__).with_name("tuition-source-updates.json")
    for update in json.loads(path.read_text()):
        record = records[update["index"]]
        if record["identity"] != update["identity"]:
            raise ValueError("Verified admissions update does not match the fee observation")
        record["entryRoute"] = update["entryRoute"]
        record["entryRouteBasis"] = update["entryRouteBasis"]
        tuition = record["tuition"]
        if update.get("admissionUrl"):
            tuition["admissionUrl"] = update["admissionUrl"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbook", type=Path, help="Original archived workbook .xlsx")
    parser.add_argument("--fees", type=Path, default=Path("dist/fees.json"))
    parser.add_argument("--sidecar", type=Path, default=Path("dist/tuition-provenance.json"))
    parser.add_argument("--merge", action="store_true", help="Apply the cited metadata in-place to --fees")
    parser.add_argument("--apply-updates", action="store_true", help="Refresh the sidecar with verified route sources")
    args = parser.parse_args()

    fee_data = json.loads(args.fees.read_text())
    if args.workbook is not None:
        from openpyxl import load_workbook

        workbook = load_workbook(args.workbook, data_only=True)
        matched = price_rows(workbook)
        rates = fx_rates(workbook)
        used = set()
        records = []
        for index, row in enumerate(fee_data["rows"]):
            tariff = match_observation(row, matched, used)
            records.append({
                "index": index, "identity": [row[1], row[2], row[3]],
                **complete_metadata(tariff, rates),
            })
        if len(used) != sum(map(len, matched.values())):
            raise ValueError("Some workbook tariff rows were not matched")
        sidecar = {
            "version": 1,
            "workbook": args.workbook.name,
            "workbookSha256": hashlib.sha256(args.workbook.read_bytes()).hexdigest(),
            "records": records,
        }
    else:
        sidecar = json.loads(args.sidecar.read_text())

    records = sidecar["records"]
    if len(fee_data["rows"]) != len(records) or any(
        record["index"] != i or record["identity"] != row[1:4]
        for i, (row, record) in enumerate(zip(fee_data["rows"], records))
    ):
        raise ValueError("Provenance rows do not match the current fee snapshot")
    if args.workbook is not None or args.apply_updates:
        apply_source_updates(records)
        args.sidecar.write_text(json.dumps(sidecar, ensure_ascii=False, separators=(",", ":")) + "\n")
    if args.merge:
        for row, record in zip(fee_data["rows"], records):
            row[5].update({name: record[name] for name in ("entryRoute", "entryRouteBasis", "tuition")})
        args.fees.write_text(json.dumps(fee_data, ensure_ascii=False, separators=(",", ":")) + "\n")

    print(json.dumps({
        "tariffs": len(records),
        "withAdmissionsLinks": sum(bool(record["tuition"]["admissionUrl"]) for record in records),
        "withDocumentedAdmissionNotes": sum(record["tuition"]["eligibilityStatus"] == "documented-note" for record in records),
        "withDatedPeriod": sum(record["tuition"]["periodStatus"] == "dated" for record in records),
        "withExplicitNetAmount": sum(record["tuition"]["netAmount"] is not None for record in records),
        "medicalRoutes": dict(Counter(
            record["entryRoute"] or "unknown" for row, record in zip(fee_data["rows"], records)
            if row[2] == SHEETS["Tıp"] or "medicine" in (row[4] or [])
        )),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
