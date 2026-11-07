#!/usr/bin/env python3
"""Sinh Resources/Localizable.xcstrings từ các khoá tiếng Việt trong mã nguồn (tiếng Việt là ngôn ngữ gốc)
và bản dịch tiếng Anh trong Scripts/en.json.

Cách dùng: build app một lần (SWIFT_EMIT_LOC_STRINGS=YES) rồi chạy
    python3 Scripts/build_strings.py build/DerivedData
Khoá chưa có bản dịch được liệt kê ra để bổ sung vào Scripts/en.json.
"""
import glob, json, os, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
derived = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "build/DerivedData")
catalog_path = os.path.join(root, "Resources/Localizable.xcstrings")
en_path = os.path.join(root, "Scripts/en.json")

keys = set()
for f in glob.glob(os.path.join(derived, "**/chanso.build/Objects-normal/*/*.stringsdata"), recursive=True):
    with open(f) as fh:
        d = json.load(fh)
    for table in d.get("tables", {}).values():
        for s in table:
            if s["key"].strip():
                keys.add(s["key"])

en = json.load(open(en_path)) if os.path.exists(en_path) else {}
catalog = json.load(open(catalog_path)) if os.path.exists(catalog_path) else {"sourceLanguage": "vi", "strings": {}, "version": "1.0"}
strings = catalog.setdefault("strings", {})

missing = []
for k in sorted(keys):
    entry = strings.setdefault(k, {})
    if k in en and en[k]:
        entry.setdefault("localizations", {})["en"] = {"stringUnit": {"state": "translated", "value": en[k]}}
    else:
        missing.append(k)

catalog["sourceLanguage"] = "vi"
catalog["version"] = "1.0"
with open(catalog_path, "w") as fh:
    json.dump(catalog, fh, ensure_ascii=False, indent=2, sort_keys=True)
    fh.write("\n")

print(f"{len(keys)} khoá, {len(keys) - len(missing)} có tiếng Anh")
for k in missing:
    print("THIẾU:", k)
