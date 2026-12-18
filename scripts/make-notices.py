"""Collects the licence texts of everything the app ships into public/third-party-licenses.txt."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODULES = ROOT / "node_modules"
TARGET = ROOT / "public" / "third-party-licenses.txt"

PACKAGES = [
    "preact",
    "@preact/signals",
    "@preact/signals-core",
    "dexie",
    "leaflet",
    "barcode-detector",
    "zxing-wasm",
    "workbox-window",
    "@fontsource-variable/inter",
    "@fontsource/newsreader",
]

HEADER = """Third-party software, fonts, model and data shipped with Stahlkoerper

MediaPipe Tasks Vision (WebAssembly files) and the Pose Landmarker full model are by Google LLC and are
licensed under the Apache License 2.0, reproduced below in the Dexie section.
The barcode reader contains ZXing C++ (https://github.com/zxing-cpp/zxing-cpp), Apache License 2.0.
Built-in food values: Max Rubner-Institut, Bundeslebensmittelschluessel (BLS) 4.0, CC BY 4.0,
https://creativecommons.org/licenses/by/4.0/, DOI 10.25826/Data20251217-134202-0.
"""

parts = [HEADER]
for name in PACKAGES:
    folder = MODULES / name
    files = sorted(f for f in folder.iterdir() if f.name.upper().startswith(("LICENSE", "NOTICE")))
    parts.append(f"\n{'=' * 72}\n{name}\n{'=' * 72}\n")
    parts.extend(f.read_text(encoding="utf-8").strip() + "\n" for f in files)

TARGET.write_text("\n".join(parts), encoding="utf-8", newline="\n")
print(f"{TARGET.name}: {TARGET.stat().st_size} bytes")
