#!/usr/bin/env python3
"""Đưa hồ sơ Chanso lên App Store Connect bằng API: sản phẩm mua một lần (giá, bản dịch, ảnh review, phạm vi bán),
mô tả và từ khoá hai ngôn ngữ, tên và phụ đề, danh mục, độ tuổi, ảnh chụp 6,9". Chạy lại được nhiều lần (bỏ qua phần đã có).

    python3 Scripts/asc_setup.py
"""
import hashlib, json, os, re, ssl, sys, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asc import call  # noqa: E402

APP_ID = "6831969401"
VERSION_ID = "5281b12b-ae7c-45fe-8a5a-86129b5c10b0"
APPINFO_ID = "27aae421-14b9-4f7b-8c62-b27e58c6e998"
PRODUCT_ID = "buzz.livyatan.chanso.full"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def ok(status, out, what):
    if status >= 300:
        print(f"!! {what}: {status} {json.dumps(out, ensure_ascii=False)[:600]}")
        return False
    return True

def section(md_path, heading):
    """Lấy nội dung một mục '## heading' trong tệp metadata."""
    text = open(md_path, encoding="utf-8").read()
    m = re.search(rf"^## {re.escape(heading)}\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    return m.group(1).strip() if m else ""

def field(md_path, label):
    text = open(md_path, encoding="utf-8").read()
    m = re.search(rf"\*\*{re.escape(label)}[^*]*\*\*\s*(.+)", text)
    return m.group(1).strip() if m else ""

META = {
    "vi": {
        "path": f"{ROOT}/AppStore/metadata-vi.md",
        "name": "Chanso – Chặn số làm phiền", "subtitle": "Chặn cả dãy số, 10 triệu số",
        "desc_h": "Mô tả", "promo_h": "Chữ quảng bá (170 ký tự)", "keywords_label": "Từ khoá",
        "iap_name": "Chanso bản đầy đủ", "iap_desc": "Chặn không giới hạn, trả một lần",
    },
    "en-US": {
        "path": f"{ROOT}/AppStore/metadata-en.md",
        "name": "Chanso – Block Nuisance Calls", "subtitle": "Block ranges, 10M numbers",
        "desc_h": "Description", "promo_h": "Promotional text (170 chars)", "keywords_label": "Keywords",
        "iap_name": "Chanso Full", "iap_desc": "Unlimited blocking, one-time purchase",
    },
}
SUPPORT_URL = "https://chanso.livyatan.buzz/support"
PRIVACY_URL = "https://chanso.livyatan.buzz/privacy"

def upload_asset(create_path, type_name, file_path, extra_rel):
    size = os.path.getsize(file_path)
    body = {"data": {"type": type_name, "attributes": {"fileName": os.path.basename(file_path), "fileSize": size}, "relationships": extra_rel}}
    status, out = call("POST", create_path, body)
    if not ok(status, out, f"tạo {type_name}"):
        return None
    asset_id = out["data"]["id"]
    ops = out["data"]["attributes"]["uploadOperations"]
    ctx = ssl.create_default_context(cafile="/etc/ssl/cert.pem")
    with open(file_path, "rb") as f:
        for op in ops:
            f.seek(op["offset"])
            chunk = f.read(op["length"])
            req = urllib.request.Request(op["url"], data=chunk, method=op["method"])
            for h in op.get("requestHeaders", []):
                req.add_header(h["name"], h["value"])
            with urllib.request.urlopen(req, timeout=300, context=ctx) as resp:
                resp.read()
    md5 = hashlib.md5(open(file_path, "rb").read()).hexdigest()
    status, out = call("PATCH", f"{create_path}/{asset_id}", {"data": {"type": type_name, "id": asset_id, "attributes": {"uploaded": True, "sourceFileChecksum": md5}}})
    ok(status, out, f"xác nhận {type_name}")
    return asset_id

# ---------- 1. Mua trong app ----------
def setup_iap():
    status, out = call("GET", f"/v1/apps/{APP_ID}/inAppPurchasesV2")
    existing = [i for i in out.get("data", []) if i["attributes"].get("productId") == PRODUCT_ID]
    if existing:
        iap_id = existing[0]["id"]
        print("IAP đã có:", iap_id, existing[0]["attributes"].get("state"))
    else:
        body = {"data": {"type": "inAppPurchases", "attributes": {
            "name": "Chanso Full", "productId": PRODUCT_ID, "inAppPurchaseType": "NON_CONSUMABLE",
            "reviewNote": "Unlocks the app after the 3-day in-app trial. Non-consumable, one-time. Restored automatically on launch via StoreKit 2 entitlements."},
            "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}}
        status, out = call("POST", "/v2/inAppPurchases", body)
        if not ok(status, out, "tạo IAP"):
            return None
        iap_id = out["data"]["id"]
        print("Đã tạo IAP:", iap_id)

    # Bản dịch
    status, out = call("GET", f"/v2/inAppPurchases/{iap_id}/inAppPurchaseLocalizations")
    have = {l["attributes"]["locale"] for l in out.get("data", [])}
    for locale, m in META.items():
        if locale in have:
            continue
        body = {"data": {"type": "inAppPurchaseLocalizations", "attributes": {"locale": locale, "name": m["iap_name"], "description": m["iap_desc"]},
                "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}}}}}
        status, out = call("POST", "/v1/inAppPurchaseLocalizations", body)
        ok(status, out, f"IAP localization {locale}")

    # Giá: bậc 4,99 USD lấy Mỹ làm gốc, các nước khác Apple tự quy đổi.
    status, out = call("GET", f"/v2/inAppPurchases/{iap_id}/priceSchedule")
    if status == 200 and out.get("data"):
        print("Giá IAP đã đặt")
    else:
        status, out = call("GET", f"/v2/inAppPurchases/{iap_id}/pricePoints?filter[territory]=USA&limit=200")
        point = next((p for p in out.get("data", []) if p["attributes"].get("customerPrice") == "4.99"), None)
        if point is None:
            print("!! không tìm thấy bậc 4,99 USD", json.dumps(out)[:300])
        else:
            body = {"data": {"type": "inAppPurchasePriceSchedules",
                "relationships": {
                    "inAppPurchase": {"data": {"type": "inAppPurchases", "id": iap_id}},
                    "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
                    "manualPrices": {"data": [{"type": "inAppPurchasePrices", "id": "${price1}"}]}},
                }, "included": [{"type": "inAppPurchasePrices", "id": "${price1}", "attributes": {"startDate": None},
                    "relationships": {"inAppPurchasePricePoint": {"data": {"type": "inAppPurchasePricePoints", "id": point["id"]}}}}]}
            status, out = call("POST", "/v1/inAppPurchasePriceSchedules", body)
            ok(status, out, "đặt giá IAP")

    # Bán ở mọi quốc gia
    status, out = call("GET", f"/v2/inAppPurchases/{iap_id}/iapPriceSchedule")  # chỉ để chắc id còn hợp lệ
    status, terr = call("GET", "/v1/territories?limit=200")
    ids = [t["id"] for t in terr.get("data", [])]
    status, out = call("GET", f"/v2/inAppPurchases/{iap_id}/inAppPurchaseAvailability")
    if status == 200 and out.get("data"):
        print("Phạm vi bán IAP đã có")
    else:
        body = {"data": {"type": "inAppPurchaseAvailabilities", "attributes": {"availableInNewTerritories": True},
                "relationships": {"inAppPurchase": {"data": {"type": "inAppPurchases", "id": iap_id}},
                                  "availableTerritories": {"data": [{"type": "territories", "id": t} for t in ids]}}}}
        status, out = call("POST", "/v1/inAppPurchaseAvailabilities", body)
        ok(status, out, "phạm vi bán IAP")

    # Ảnh cho người duyệt IAP
    status, out = call("GET", f"/v2/inAppPurchases/{iap_id}/appStoreReviewScreenshot")
    if status == 200 and out.get("data"):
        print("Ảnh review IAP đã có")
    else:
        upload_asset("/v1/inAppPurchaseAppStoreReviewScreenshots", "inAppPurchaseAppStoreReviewScreenshots",
                     f"{ROOT}/screenshots/raw/vi/12-paywall.png",
                     {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}}})
        print("Đã tải ảnh review IAP")
    return iap_id

# ---------- 2. Mô tả phiên bản ----------
def setup_version_localizations():
    status, out = call("GET", f"/v1/appStoreVersions/{VERSION_ID}/appStoreVersionLocalizations")
    have = {l["attributes"]["locale"]: l["id"] for l in out.get("data", [])}
    for locale, m in META.items():
        attrs = {
            "description": section(m["path"], m["desc_h"]),
            "keywords": field(m["path"], m["keywords_label"]),
            "promotionalText": section(m["path"], m["promo_h"]),
            "supportUrl": SUPPORT_URL,
            "marketingUrl": "https://chanso.livyatan.buzz",
        }
        if locale in have:
            status, out = call("PATCH", f"/v1/appStoreVersionLocalizations/{have[locale]}",
                               {"data": {"type": "appStoreVersionLocalizations", "id": have[locale], "attributes": attrs}})
            ok(status, out, f"cập nhật mô tả {locale}")
        else:
            attrs["locale"] = locale
            status, out = call("POST", "/v1/appStoreVersionLocalizations",
                               {"data": {"type": "appStoreVersionLocalizations", "attributes": attrs,
                                         "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": VERSION_ID}}}}})
            if ok(status, out, f"tạo mô tả {locale}"):
                have[locale] = out["data"]["id"]
    status, out = call("PATCH", f"/v1/appStoreVersions/{VERSION_ID}",
                       {"data": {"type": "appStoreVersions", "id": VERSION_ID, "attributes": {"copyright": "© 2026 Dat Nguyen Quang", "releaseType": "AFTER_APPROVAL"}}})
    ok(status, out, "bản quyền")
    return have

# ---------- 3. Tên, phụ đề, chính sách, danh mục, độ tuổi ----------
def setup_app_info():
    status, out = call("GET", f"/v1/appInfos/{APPINFO_ID}/appInfoLocalizations")
    have = {l["attributes"]["locale"]: l["id"] for l in out.get("data", [])}
    for locale, m in META.items():
        attrs = {"name": m["name"], "subtitle": m["subtitle"], "privacyPolicyUrl": PRIVACY_URL}
        if locale in have:
            status, out = call("PATCH", f"/v1/appInfoLocalizations/{have[locale]}",
                               {"data": {"type": "appInfoLocalizations", "id": have[locale], "attributes": attrs}})
            ok(status, out, f"tên/phụ đề {locale}")
        else:
            attrs["locale"] = locale
            status, out = call("POST", "/v1/appInfoLocalizations",
                               {"data": {"type": "appInfoLocalizations", "attributes": attrs,
                                         "relationships": {"appInfo": {"data": {"type": "appInfos", "id": APPINFO_ID}}}}})
            ok(status, out, f"tạo tên/phụ đề {locale}")
    status, out = call("PATCH", f"/v1/appInfos/{APPINFO_ID}",
                       {"data": {"type": "appInfos", "id": APPINFO_ID, "relationships": {
                           "primaryCategory": {"data": {"type": "appCategories", "id": "UTILITIES"}},
                           "secondaryCategory": {"data": {"type": "appCategories", "id": "PRODUCTIVITY"}}}}})
    ok(status, out, "danh mục")
    status, out = call("GET", f"/v1/appInfos/{APPINFO_ID}/ageRatingDeclaration")
    if status == 200 and out.get("data"):
        decl = out["data"]["id"]
        none = {k: "NONE" for k in ["alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated", "gunsOrOtherWeapons",
                                      "horrorOrFearThemes", "matureOrSuggestiveThemes", "medicalOrTreatmentInformation",
                                      "profanityOrCrudeHumor", "sexualContentGraphicAndNudity", "sexualContentOrNudity",
                                      "violenceCartoonOrFantasy", "violenceRealistic", "violenceRealisticProlongedGraphicOrSadistic"]}
        none.update({k: False for k in ["advertising", "gambling", "healthOrWellnessTopics", "lootBox", "messagingAndChat",
                                        "parentalControls", "ageAssurance", "socialMedia", "unrestrictedWebAccess", "userGeneratedContent"]})
        status, out = call("PATCH", f"/v1/ageRatingDeclarations/{decl}", {"data": {"type": "ageRatingDeclarations", "id": decl, "attributes": none}})
        ok(status, out, "độ tuổi")

# ---------- 4. Ảnh chụp ----------
def setup_screenshots(localizations):
    folders = {"vi": f"{ROOT}/screenshots/store/vi", "en-US": f"{ROOT}/screenshots/store/en"}
    for locale, loc_id in localizations.items():
        status, out = call("GET", f"/v1/appStoreVersionLocalizations/{loc_id}/appScreenshotSets")
        sets = {s["attributes"]["screenshotDisplayType"]: s["id"] for s in out.get("data", [])}
        set_id = sets.get("APP_IPHONE_67")
        if set_id is None:
            status, out = call("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
                "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc_id}}}}})
            if not ok(status, out, f"bộ ảnh {locale}"):
                continue
            set_id = out["data"]["id"]
        status, out = call("GET", f"/v1/appScreenshotSets/{set_id}/appScreenshots?limit=50")
        have = {s["attributes"]["fileName"] for s in out.get("data", [])}
        files = sorted(f for f in os.listdir(folders[locale]) if f.endswith(".png"))[:10]
        for f in files:
            if f in have:
                continue
            upload_asset("/v1/appScreenshots", "appScreenshots", os.path.join(folders[locale], f),
                         {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}})
            print("Đã tải", locale, f)

if __name__ == "__main__":
    iap = setup_iap()
    locs = setup_version_localizations()
    setup_app_info()
    setup_screenshots(locs)
    print("Xong phần hồ sơ. IAP:", iap)
