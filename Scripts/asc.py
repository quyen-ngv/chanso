#!/usr/bin/env python3
"""Gọi App Store Connect API bằng khoá API (ES256 JWT, dùng thư viện cryptography, không cần PyJWT).

Dùng:  python3 Scripts/asc.py GET /v1/apps
       python3 Scripts/asc.py POST /v1/inAppPurchases/v2 '{"data": {...}}'
Biến môi trường: ASC_KEY_ID (mặc định F53H2J65PY), ASC_ISSUER_ID, ASC_KEY_PATH (mặc định ~/.appstoreconnect/private_keys/AuthKey_<id>.p8).
"""
import base64, json, os, ssl, sys, time, urllib.request, urllib.error
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

KEY_ID = os.environ.get("ASC_KEY_ID", "F53H2J65PY")
ISSUER = os.environ.get("ASC_ISSUER_ID", "797f59d3-fe50-4645-9b90-42d24e4a6578")
KEY_PATH = os.environ.get("ASC_KEY_PATH", os.path.expanduser(f"~/.appstoreconnect/private_keys/AuthKey_{KEY_ID}.p8"))
BASE = "https://api.appstoreconnect.apple.com"

def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

def token() -> str:
    with open(KEY_PATH, "rb") as f:
        key = serialization.load_pem_private_key(f.read(), password=None)
    now = int(time.time())
    header = {"alg": "ES256", "kid": KEY_ID, "typ": "JWT"}
    payload = {"iss": ISSUER, "iat": now, "exp": now + 1200, "aud": "appstoreconnect-v1"}
    signing = f"{b64(json.dumps(header, separators=(',', ':')).encode())}.{b64(json.dumps(payload, separators=(',', ':')).encode())}"
    der = key.sign(signing.encode(), ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    sig = r.to_bytes(32, "big") + s.to_bytes(32, "big")
    return f"{signing}.{b64(sig)}"

def call(method: str, path: str, body=None, content_type="application/json", raw=False):
    url = path if path.startswith("http") else BASE + path
    data = None
    if body is not None:
        data = body if isinstance(body, (bytes, bytearray)) else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token()}")
    if data is not None:
        req.add_header("Content-Type", content_type)
    # Python từ python.org không có kho chứng chỉ gốc; dùng certifi nếu có, không thì bộ của macOS.
    try:
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = ssl.create_default_context(cafile="/etc/ssl/cert.pem")
    try:
        with urllib.request.urlopen(req, timeout=120, context=ctx) as resp:
            text = resp.read()
            if raw or not text:
                return resp.status, text
            return resp.status, json.loads(text)
    except urllib.error.HTTPError as e:
        text = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(text)
        except Exception:
            return e.code, text

if __name__ == "__main__":
    method, path = sys.argv[1], sys.argv[2]
    body = json.loads(sys.argv[3]) if len(sys.argv) > 3 else None
    status, out = call(method, path, body)
    print(status)
    print(json.dumps(out, ensure_ascii=False, indent=2) if not isinstance(out, (bytes, str)) else out)
