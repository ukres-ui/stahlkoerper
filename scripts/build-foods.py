"""Builds src/data/foods.builtin.json from the Bundeslebensmittelschlüssel (BLS) 4.0.

The BLS is published by the Max Rubner-Institut under CC BY 4.0 (https://blsdb.de/download).
Download the archive there, unpack it and run:

    python scripts/build-foods.py path/to/BLS_4_0_Daten_2025_DE.xlsx

Requires openpyxl.
"""

import json
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SELECTION = ROOT / "scripts" / "foods-selection.txt"
TARGET = ROOT / "src" / "data" / "foods.builtin.json"

COLUMNS = {
    "kcal": "ENERCC ",
    "protein": "PROT625 ",
    "carbs": "CHO ",
    "fat": "FAT ",
    "sugar": "SUGAR ",
    "fiber": "FIBT ",
    "salt": "NACL ",
}


def number(value, digits):
    if isinstance(value, str):
        value = value.strip().replace(",", ".")
    try:
        return round(float(value), digits)
    except (TypeError, ValueError):
        return None


def main(path):
    book = openpyxl.load_workbook(path, read_only=True)
    rows = book.worksheets[0].iter_rows(values_only=True)
    header = next(rows)
    index = {}
    for key, prefix in COLUMNS.items():
        index[key] = next(
            i for i, name in enumerate(header) if name and name.startswith(prefix) and "[" in name
        )
    table = {row[0]: row for row in rows if row[0]}

    categories, foods, missing, seen = [], [], [], set()
    for line in SELECTION.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("="):
            categories.append(line[1:].strip())
            continue
        code, name, *rest = line.split("|")
        row = table.get(code)
        if row is None or code in seen:
            missing.append(line)
            continue
        seen.add(code)
        values = [number(row[index[k]], 0 if k == "kcal" else 2 if k == "salt" else 1) for k in COLUMNS]
        if values[0] is None or values[1] is None:
            missing.append(line + "  (no energy or protein)")
            continue
        serving = int(rest[0]) if rest and rest[0] else None
        foods.append([code, name, len(categories) - 1, serving, *values])

    data = {
        "source": "Max Rubner-Institut: Bundeslebensmittelschlüssel (BLS) 4.0, CC BY 4.0, "
        "DOI 10.25826/Data20251217-134202-0",
        "fields": ["code", "name", "category", "servingG", *COLUMNS],
        "categories": categories,
        "foods": foods,
    }
    lines = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[")
    TARGET.write_text(lines + "\n", encoding="utf-8", newline="\n")
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{len(foods)} foods in {len(categories)} categories written to {TARGET.name}")
    for entry in missing:
        print("skipped:", entry)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
