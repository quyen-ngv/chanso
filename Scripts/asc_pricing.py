#!/usr/bin/env python3
"""Đặt giá app miễn phí (gốc Mỹ), bán ở mọi quốc gia, và thử API khai báo quyền riêng tư."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from asc import call

A = "6831969401"

def show(label, st, out):
    print(label, st, json.dumps(out, ensure_ascii=False)[:300] if not isinstance(out, (bytes, str)) else out[:300])

# 1. Giá app: miễn phí
st, out = call("GET", f"/v1/apps/{A}/appPriceSchedule")
if st == 200 and out.get("data"):
    print("giá app đã đặt")
else:
    st, out = call("GET", f"/v1/apps/{A}/appPricePoints?filter[territory]=USA&limit=5")
    points = out.get("data", [])
    free = next((p for p in points if str(p["attributes"].get("customerPrice")) in ("0", "0.0", "0.00")), None)
    print("free point:", free["id"][:20] if free else None, [(p["attributes"].get("customerPrice")) for p in points[:3]])
    if free:
        body = {
            "data": {
                "type": "appPriceSchedules",
                "relationships": {
                    "app": {"data": {"type": "apps", "id": A}},
                    "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
                    "manualPrices": {"data": [{"type": "appPrices", "id": "${p0}"}]},
                },
            },
            "included": [{
                "type": "appPrices", "id": "${p0}", "attributes": {"startDate": None},
                "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free["id"]}}},
            }],
        }
        st, out = call("POST", "/v1/appPriceSchedules", body)
        show("price schedule:", st, out)

# 2. Phạm vi bán
st, out = call("GET", f"/v2/appAvailabilities?filter[app]={A}")
st2, terr = call("GET", "/v1/territories?limit=200")
ids = [t["id"] for t in terr.get("data", [])]
body = {
    "data": {
        "type": "appAvailabilities",
        "attributes": {"availableInNewTerritories": True},
        "relationships": {
            "app": {"data": {"type": "apps", "id": A}},
            "territoryAvailabilities": {"data": [{"type": "territoryAvailabilities", "id": f"${{t{i}}}"} for i in range(len(ids))]},
        },
    },
    "included": [{
        "type": "territoryAvailabilities", "id": f"${{t{i}}}", "attributes": {"available": True},
        "relationships": {"territory": {"data": {"type": "territories", "id": t}}},
    } for i, t in enumerate(ids)],
}
st, out = call("POST", "/v2/appAvailabilities", body)
show("availability:", st, out)

# 3. Quyền riêng tư qua API (thử)
st, out = call("GET", f"/v1/apps/{A}/dataUsages")
show("dataUsages:", st, out)
st, out = call("GET", f"/v1/apps/{A}/dataUsagePublishState")
show("publishState:", st, out)
