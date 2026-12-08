# 0004: Built-in foods from BLS 4.0, products from Open Food Facts

Status: accepted

The German Bundeslebensmittelschlüssel 4.0 is free under CC BY 4.0 and gives measured values for basic foods.
`scripts/build-foods.py` turns a hand picked selection into `src/data/foods.builtin.json`. Branded products come from
Open Food Facts at runtime (barcode via API v2, name search via the older v1 endpoint, only on request).
