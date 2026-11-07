#!/usr/bin/env python3
"""Nộp phiên bản 1.0 cho App Review: gắn phiên bản vào bản nộp rồi bấm nộp. Chạy lại được; in rõ lý do nếu Apple từ chối."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asc import call

A = "6831969401"
V = "5281b12b-ae7c-45fe-8a5a-86129b5c10b0"

def errors(out):
    seen = []
    for e in out.get("errors", []):
        for k, v in (e.get("meta", {}).get("associatedErrors", {}) or {}).items():
            for a in v:
                d = f"{k} → {a.get('detail')}"
                if d not in seen: seen.append(d)
        if not e.get("meta"):
            seen.append(e.get("detail"))
    return seen

st, out = call("GET", f"/v1/apps/{A}/reviewSubmissions?filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES")
subs = out.get("data", []) if st == 200 else []
if subs:
    sub = subs[0]["id"]
    print("bản nộp:", sub, subs[0]["attributes"].get("state"))
else:
    st, out = call("POST", "/v1/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"}, "relationships": {"app": {"data": {"type": "apps", "id": A}}}}})
    sub = out["data"]["id"]
    print("tạo bản nộp:", sub)

st, out = call("GET", f"/v1/reviewSubmissions/{sub}/items?include=appStoreVersion")
has_version = any(i.get("relationships", {}).get("appStoreVersion", {}).get("data") for i in out.get("data", []))
if not has_version:
    st, out = call("POST", "/v1/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
        "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub}},
        "appStoreVersion": {"data": {"type": "appStoreVersions", "id": V}}}}})
    if st >= 300:
        print("Chưa gắn được phiên bản 1.0:")
        for d in errors(out): print("  -", d)
        sys.exit(1)
    print("đã gắn phiên bản 1.0")

st, out = call("PATCH", f"/v1/reviewSubmissions/{sub}", {"data": {"type": "reviewSubmissions", "id": sub, "attributes": {"submitted": True}}})
if st >= 300:
    print("Chưa nộp được:")
    for d in errors(out): print("  -", d)
    sys.exit(1)
print("ĐÃ NỘP DUYỆT:", out["data"]["attributes"].get("state"), out["data"]["attributes"].get("submittedDate"))
