# chanso · Android

Bản Android viết native (Kotlin + Jetpack Compose), cùng các màn và quy tắc giao diện với bản iOS ([../DESIGN.md](../DESIGN.md)).
Không cần Android Studio: chỉ cần JDK 17+ và Android SDK (platform 36, build-tools).

## Build và cài lên máy qua Wi-Fi

```powershell
cd android
.\gradlew.bat assembleDebug          # ra app\build\outputs\apk\debug\app-debug.apk
```

Ghép nối điện thoại (Android 11+), máy tính và điện thoại cùng mạng Wi-Fi:

1. Trên điện thoại: Cài đặt → Thông tin điện thoại → bấm 7 lần vào **Số hiệu bản tạo** để bật Tuỳ chọn nhà phát triển.
2. Tuỳ chọn nhà phát triển → bật **Gỡ lỗi không dây** → bấm vào dòng đó → **Ghép nối thiết bị bằng mã ghép nối**.
3. Trên máy tính, dùng IP:cổng và mã 6 số đang hiện trên điện thoại:

```powershell
adb pair 192.168.1.23:37123 123456      # cổng ghép nối (trong hộp thoại mã)
adb connect 192.168.1.23:41234          # cổng gỡ lỗi (ở màn Gỡ lỗi không dây, khác cổng ghép nối)
adb devices
.\gradlew.bat installDebug              # hoặc: adb install -r app\build\outputs\apk\debug\app-debug.apk
adb logcat -s Chanso                    # xem log, ví dụ khi có cuộc gọi bị chặn
```

Ghép nối chỉ làm một lần; các lần sau chỉ cần `adb connect` (cổng gỡ lỗi đổi mỗi lần bật lại Gỡ lỗi không dây).

## Khác bản iOS

| Việc | iOS | Android |
|---|---|---|
| Chặn cuộc gọi | Call Directory: nạp từng số vào iPhone (`numbers.bin`, vòng tiến độ) | `CallScreeningService` + vai trò `ROLE_CALL_SCREENING`: so số gọi đến với dãy số lúc có cuộc gọi. Thêm/bỏ chặn có hiệu lực ngay, không có bước "đưa số vào máy", không giới hạn 100 triệu số |
| Bật chặn | Cài đặt → Điện thoại → Chặn cuộc gọi & Nhận dạng | Hộp thoại hệ thống "Đặt Chanso làm ứng dụng chặn cuộc gọi" ngay trong app |
| Phạm vi chặn | Mọi số trong danh sách | Android chỉ gọi dịch vụ chặn cho số **không có trong danh bạ** |
| Đọc số từ ảnh | Vision | ML Kit Text Recognition (chạy trên máy) |
| Mua | StoreKit 2 | Google Play Billing 8, tên gói `com.onion.chanso`, mã sản phẩm `com.onion.chanso.full` (phải tạo trong Play Console) |
| Dùng thử | Keychain + iCloud KVS | SharedPreferences `trial.xml`, được Android Auto Backup sao lưu (máy tắt sao lưu thì cài lại được thử lại) |
| Thông báo | APNs từ máy chủ + nhắc trên máy | Chỉ nhắc hết dùng thử trên máy (AlarmManager). Chưa có thông báo đẩy: cần Firebase Cloud Messaging và sửa máy chủ |
| Gửi danh sách | Kèm App Attest | Gửi như bản chưa xác thực (máy chủ vẫn nhận), `appVersion` = `android-x.y` |
| Nhật ký đã chặn | Không có (iOS không cho app biết cuộc gọi nào bị chặn) | Màn "Cuộc gọi đã chặn", dòng đếm 7 ngày ở Trang chính và màn mua. Chỉ lưu trên máy (`blocked.json`, không sao lưu) |
| Cập nhật danh sách cộng đồng | Thông báo đẩy báo có bản mới, người dùng bấm Cập nhật | Tự kiểm tra khi mở app, tối đa mỗi 24 giờ, chỉ khi còn quyền chặn |
| Chặn quốc tế, số ẩn | Không làm được | Hai công tắc trong Cài đặt → Chặn thêm, mặc định tắt |
| Chỉ người quen mới đổ chuông | Không làm được | Công tắc trong Cài đặt → Chặn thêm: số ngoài danh bạ không đổ chuông (`setSilenceCall`), vẫn hiện là cuộc gọi nhỡ. Không cần quyền đọc danh bạ vì Android chỉ đưa số ngoài danh bạ cho app |

## Cấu trúc

- `model/` – quốc gia, mã nước, dãy số, nhóm danh sách (port từ `Sources/Shared`).
- `data/` – kho dữ liệu, quyết định chặn (`CallMatcher`), nhật ký đã chặn, dùng thử, mua, API cộng đồng và tự cập nhật, OCR, gợi ý chặn.
- `screening/` – dịch vụ chặn cuộc gọi và trạng thái vai trò.
- `reminders/` – nhắc hết dùng thử.
- `ui/` – điều hướng 3 tab, bộ thành phần theo DESIGN.md, các màn trong `ui/screens/`.
- `i18n/Lang.kt` – chuỗi trong mã là tiếng Việt, 17 ngôn ngữ khác ở `assets/<mã>.json` (en, es, pt, fr, de, it, pl, ru, tr, id, ms, hi, th, ja, ko, zh-Hans, zh-Hant); thiếu chuỗi thì lấy tiếng Anh. Lần đầu mở app theo ngôn ngữ của máy, đổi trong Cài đặt → Ngôn ngữ. Thêm chuỗi mới thì phải thêm vào mọi tệp. Bản dịch do máy làm, chưa có người bản ngữ soát. Tiếng Nga và Ba Lan dùng 3 dạng số nhiều: `{1:một|vài|nhiều}`.
  Câu có số đếm dùng `{n:một|nhiều}` theo tham số thứ n, ví dụ `"Blocking %1$d {1:pattern|patterns}"`.

## Thử

```powershell
.\gradlew.bat testDebugUnitTest      # bài thử JVM: so số, chặn quốc tế/số ẩn, nhật ký, tự cập nhật, số nhiều
```
