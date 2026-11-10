#!/usr/bin/env python3
"""Ra phiên bản mới: tạo phiên bản, cập nhật từ khoá và "Có gì mới", thay ảnh chụp đã đổi, gắn build, nộp duyệt.
Chạy lại được; bước nào đã xong thì bỏ qua.

    python3 Scripts/asc_release.py 1.1 5 [--submit] [--replace en-US:07-done.png ...]
"""
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asc import call
from asc_setup import APP_ID, META, ROOT, ok, section, field, upload_asset

WHATS_NEW = {"vi": "Có gì mới (phiên bản {v})", "en-US": "What's New ({v})"}
FOLDERS = {"vi": f"{ROOT}/screenshots/store/vi", "en-US": f"{ROOT}/screenshots/store/en"}

def version_id(v):
    st, out = call("GET", f"/v1/apps/{APP_ID}/appStoreVersions?filter[versionString]={v}&filter[platform]=IOS")
    if out.get("data"):
        vid = out["data"][0]["id"]; print("phiên bản", v, "đã có:", vid, out["data"][0]["attributes"]["appStoreState"]); return vid
    st, out = call("POST", "/v1/appStoreVersions", {"data": {"type": "appStoreVersions",
        "attributes": {"platform": "IOS", "versionString": v, "releaseType": "AFTER_APPROVAL"},
        "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})
    if not ok(st, out, "tạo phiên bản"): sys.exit(1)
    print("đã tạo phiên bản", v); return out["data"]["id"]

def localizations(vid, v):
    st, out = call("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations")
    have = {l["attributes"]["locale"]: l["id"] for l in out.get("data", [])}
    for locale, m in META.items():
        attrs = {"keywords": field(m["path"], m["keywords_label"]),
                 "whatsNew": section(m["path"], WHATS_NEW[locale].format(v=v)),
                 "description": section(m["path"], m["desc_h"]),
                 "promotionalText": section(m["path"], m["promo_h"]),
                 "supportUrl": "https://chanso.livyatan.buzz/support", "marketingUrl": "https://chanso.livyatan.buzz"}
        assert attrs["whatsNew"] and len(attrs["keywords"]) <= 100, (locale, attrs["keywords"])
        if locale in have:
            st, out = call("PATCH", f"/v1/appStoreVersionLocalizations/{have[locale]}",
                           {"data": {"type": "appStoreVersionLocalizations", "id": have[locale], "attributes": attrs}})
        else:
            attrs["locale"] = locale
            st, out = call("POST", "/v1/appStoreVersionLocalizations", {"data": {"type": "appStoreVersionLocalizations", "attributes": attrs,
                "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
            if st < 300: have[locale] = out["data"]["id"]
        if ok(st, out, f"mô tả {locale}"): print("đã cập nhật từ khoá và Có gì mới:", locale)
    return have

def screenshots(have, replace):
    """Bộ ảnh 6,9": đủ 10 ảnh đầu theo thứ tự tên tệp; tệp trong `replace` thì xoá ảnh cũ cùng tên rồi tải lại."""
    for locale, loc_id in have.items():
        st, out = call("GET", f"/v1/appStoreVersionLocalizations/{loc_id}/appScreenshotSets")
        sets = {s["attributes"]["screenshotDisplayType"]: s["id"] for s in out.get("data", [])}
        set_id = sets.get("APP_IPHONE_67")
        if set_id is None:
            st, out = call("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
                "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc_id}}}}})
            set_id = out["data"]["id"]
        st, out = call("GET", f"/v1/appScreenshotSets/{set_id}/appScreenshots?limit=50")
        existing = {s["attributes"]["fileName"]: s["id"] for s in out.get("data", [])}
        files = sorted(f for f in os.listdir(FOLDERS[locale]) if f.endswith(".png"))[:10]
        for f in files:
            if f"{locale}:{f}" in replace and f in existing:
                st, o = call("DELETE", f"/v1/appScreenshots/{existing.pop(f)}"); ok(st, o, f"xoá ảnh cũ {f}")
            if f not in existing:
                upload_asset("/v1/appScreenshots", "appScreenshots", os.path.join(FOLDERS[locale], f),
                             {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}})
                print("đã tải ảnh", locale, f)
        # Giữ đúng thứ tự tên tệp.
        st, out = call("GET", f"/v1/appScreenshotSets/{set_id}/appScreenshots?limit=50")
        order = sorted(out.get("data", []), key=lambda s: s["attributes"]["fileName"])
        st, o = call("PATCH", f"/v1/appScreenshotSets/{set_id}/relationships/appScreenshots",
                     {"data": [{"type": "appScreenshots", "id": s["id"]} for s in order]})
        ok(st, o, f"sắp thứ tự ảnh {locale}")

def attach_build(vid, v, b):
    for _ in range(60):
        st, out = call("GET", f"/v1/builds?filter[app]={APP_ID}&filter[version]={b}&filter[preReleaseVersion.version]={v}")
        builds = out.get("data", [])
        if builds and builds[0]["attributes"]["processingState"] == "VALID":
            bid = builds[0]["id"]; break
        print("chờ Apple xử lý build", b, builds[0]["attributes"]["processingState"] if builds else "(chưa thấy)")
        time.sleep(30)
    else:
        sys.exit("build chưa xử lý xong")
    st, out = call("PATCH", f"/v1/builds/{bid}", {"data": {"type": "builds", "id": bid, "attributes": {"usesNonExemptEncryption": False}}})
    st, out = call("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", {"data": {"type": "builds", "id": bid}})
    if ok(st, out, "gắn build"): print("đã gắn build", b)

def submit(vid):
    st, out = call("GET", f"/v1/apps/{APP_ID}/reviewSubmissions?filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES&filter[platform]=IOS")
    # Có thể có bản nộp khác đang chờ (vd. ảnh Header/Search Results nộp riêng), nên ưu tiên bản nộp
    # đã chứa phiên bản này, rồi tới bản chưa gửi; bản đang chờ/đang duyệt thì không thêm mục được.
    def has_version(s):
        st, items = call("GET", f"/v1/reviewSubmissions/{s['id']}/items?include=appStoreVersion")
        return any((i.get("relationships", {}).get("appStoreVersion", {}).get("data") or {}).get("id") == vid
                   for i in items.get("data", []))
    subs = out.get("data", [])
    mine = [s for s in subs if has_version(s)] or [s for s in subs if s["attributes"]["state"] == "READY_FOR_REVIEW"]
    if mine:
        sub = mine[0]["id"]
    else:
        st, out = call("POST", "/v1/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
            "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}}}})
        if not ok(st, out, "tạo bản nộp"): sys.exit(1)
        sub = out["data"]["id"]
    st, out = call("GET", f"/v1/reviewSubmissions/{sub}/items?include=appStoreVersion")
    if not any((i.get("relationships", {}).get("appStoreVersion", {}).get("data") or {}).get("id") == vid for i in out.get("data", [])):
        st, out = call("POST", "/v1/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
        if not ok(st, out, "gắn phiên bản vào bản nộp"): sys.exit(1)
    # Bản bị từ chối (UNRESOLVED_ISSUES): phải đánh dấu mục đã xử lý, không thì Apple báo
    # "Version is not ready to be submitted yet".
    st, out = call("GET", f"/v1/reviewSubmissions/{sub}/items")
    for i in out.get("data", []):
        if i["attributes"].get("state") == "REJECTED":
            st, o = call("PATCH", f"/v1/reviewSubmissionItems/{i['id']}",
                         {"data": {"type": "reviewSubmissionItems", "id": i["id"], "attributes": {"resolved": True}}})
            ok(st, o, "đánh dấu mục bị từ chối đã xử lý")
    st, out = call("PATCH", f"/v1/reviewSubmissions/{sub}", {"data": {"type": "reviewSubmissions", "id": sub, "attributes": {"submitted": True}}})
    if ok(st, out, "nộp duyệt"):
        print("ĐÃ NỘP DUYỆT:", sub, out["data"]["attributes"].get("state"))

if __name__ == "__main__":
    v, b = sys.argv[1], sys.argv[2]
    replace = set(a for a in sys.argv[3:] if ":" in a)
    vid = version_id(v)
    have = localizations(vid, v)
    screenshots(have, replace)
    attach_build(vid, v, b)
    if "--submit" in sys.argv: submit(vid)
