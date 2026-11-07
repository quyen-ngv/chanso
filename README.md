# chanso

App iOS chặn cuộc gọi làm phiền theo dãy số, cho người lớn tuổi. Quy tắc giao diện ở [DESIGN.md](DESIGN.md).

## Cấu trúc

- `Sources/App` – app SwiftUI (iOS 17+). `Views/` một tệp mỗi màn, `Services/` lưu trữ, CallKit, OCR, gợi ý, dùng thử, StoreKit, API cộng đồng, `Theme/` màu, chữ, nút theo DESIGN.md.
- `Sources/CallDirectory` – Call Directory Extension, nạp số từ App Group vào iOS.
- `Sources/Shared` – dùng chung cho cả hai: quốc gia, dãy số, tệp số, tiến độ.
- `Resources` – Assets, `Localizable.xcstrings` (tiếng Việt gốc, tiếng Anh), `chanso.storekit` để thử mua trên simulator.
- `Scripts/` – sinh bảng dịch từ mã nguồn.
- `project.yml` – XcodeGen sinh `chanso.xcodeproj` (không commit project).

## Chạy

```bash
brew install xcodegen
xcodegen generate
open chanso.xcodeproj
```

Chạy trên simulator được mọi màn, trừ bước đưa số vào iPhone: Call Directory Extension chỉ chạy trên iPhone thật có chữ ký. Để chạy trên máy thật:

1. Trong Xcode chọn target `chanso` và `chansoCallDirectory`, mục Signing, chọn Team của bạn (hoặc thêm `DEVELOPMENT_TEAM` vào `project.yml` rồi `xcodegen generate`).
2. App Group `group.buzz.livyatan.chanso` phải được bật cho cả hai target (Xcode tự tạo khi có Team).
3. Cài lên iPhone, mở Cài đặt → Điện thoại → Chặn cuộc gọi & Nhận dạng → bật chanso.

Build dòng lệnh cho simulator:

```bash
xcodebuild -project chanso.xcodeproj -scheme chanso -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO build
```

## Bảng dịch

Chuỗi trong mã là tiếng Việt. Sau khi build, chạy để cập nhật `Resources/Localizable.xcstrings` và xem khoá nào còn thiếu tiếng Anh trong `Scripts/en.json`:

```bash
python3 Scripts/build_strings.py build/DerivedData
```

## Máy chủ cộng đồng

App gọi `https://chanso.livyatan.buzz/api/v1`, JSON, ngày theo ISO 8601:

| Gọi | Trả về |
|---|---|
| `GET /lists?country=VN` | `[{id, name, countryCode, patternCount, numberCount, userCount, version, updatedAt}]` các danh sách đã duyệt của nước đó |
| `GET /lists/{id}` | `{id, name, countryCode, version, patterns: ["0241234xxx", ...], updatedAt}` |
| `POST /submissions` | nhận `{name, countryCode, patterns: [...], appVersion}`, trả 2xx; vào hàng chờ duyệt |

`patterns` là chuỗi chữ số và `x`, dạng người dùng gõ (có số 0 đầu), không mã nước. App chỉ gửi mã nước và các dãy số, không gửi gì về người dùng. Phần duyệt làm trên web, không có trong app.

## Mua và dùng thử

- Sản phẩm StoreKit không tiêu hao `buzz.livyatan.chanso.full`, tạo trong App Store Connect với bậc giá tương đương 130.000₫ (khoảng 5 USD).
- Dùng thử 3 ngày tính trong app từ lần mở đầu, lưu ở Keychain và iCloud Key-Value Store. Để iCloud KVS hoạt động cần bật capability iCloud → Key-value storage cho target `chanso` trong Xcode (không bắt buộc, không có thì chỉ dùng Keychain).
