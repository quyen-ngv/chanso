# chanso Android · Kế hoạch cải tiến

Lập ngày 15/11/2026, sau khi bản Android đầu tiên chạy được trên máy thật (Galaxy A56, Android 16).
Thứ tự: việc chỉ sửa trong app trước, việc cần quyền mới hoặc sửa máy chủ sau, phát hành cuối cùng.

| Đợt | Nội dung | Đụng tới | Chờ quyết định |
|---|---|---|---|
| 1 | Nhật ký đã chặn, tự cập nhật danh sách, chặn quốc tế và số ẩn, sửa chữ | Chỉ app | Không · **đã làm 15/11/2026** |
| 2 | Đọc thẳng nhật ký cuộc gọi thay cho chụp màn hình | App, trang Quyền riêng tư | A |
| 3 | Thông báo đẩy, xác thực bản gửi, nội dung web cho Android | App và máy chủ | B |
| 4 | Phát hành Google Play | Play Console, khoá ký | C |

Quyết định cần chủ dự án trả lời:

- **A.** Có xin quyền `READ_CALL_LOG` không. Google Play xếp quyền này vào nhóm hạn chế, phải nộp Permissions Declaration Form. Chưa xác nhận được app chặn spam có thuộc diện ngoại lệ hay không: đọc trang "Use of SMS or Call Log permission groups" trước khi viết dòng mã nào của đợt 2.
- **B.** Ai tạo project Firebase và giữ khoá service account trên máy chủ.
- **C.** Đã có tài khoản Google Play Developer chưa, đăng dưới tên ai.

---

## Đợt 1 · Chỉ sửa trong app

### 1.1 Nhật ký cuộc gọi đã chặn

Vì sao: app chặn xong mà người dùng không thấy gì. iOS không biết được cuộc gọi nào bị chặn, Android thì biết.

- `data/BlockLog.kt` (mới): lưu `filesDir/blocked.json`, mỗi mục `{number, reason, at}`, giữ 500 mục mới nhất, `StateFlow` cho giao diện. `reason` là dãy khớp (`0241234xxx`), `international` hoặc `hidden` (xem 1.3).
- `screening/ChansoScreeningService.kt`: sau khi từ chối cuộc gọi thì `BlockLog.add(...)`.
- `res/xml/data_extraction_rules.xml`, `backup_rules.xml`: không thêm `blocked.json`, nhật ký không rời máy.
- Giao diện:
  - Trang chính, thẻ trạng thái: thêm dòng "Đã chặn N cuộc gọi trong 7 ngày qua" khi N > 0.
  - Màn mới `Route.BlockedCalls` (mở từ một dòng trên Trang chính): danh sách số, giờ, lý do; nút nhỏ "Xoá nhật ký" có hỏi lại.
  - Màn mua: thêm dòng "Chanso đã chặn N cuộc gọi cho bạn" khi N > 0.
- Thử: bài thử JVM cho thêm mục, cắt ở 500, đếm 7 ngày. Trên máy: gọi từ số không có trong danh bạ khớp dãy đã chặn, xem `adb logcat -s Chanso` và màn nhật ký.

### 1.2 Tự cập nhật danh sách cộng đồng

Vì sao: `DESIGN.md` mục 9 ghi "tự cập nhật khi app mở" nhưng chưa bản nào làm. Android không có thông báo đẩy nên danh sách đã tải sẽ cũ mãi.

- `data/CommunityUpdater.kt` (mới): `refresh()` chạy khi
  - lần kiểm tra trước đã quá 24 giờ (lưu trong `settings.xml`), và
  - `Access.isActive()` (mục 10 của DESIGN: không mua thì không nhận cập nhật cộng đồng).
- Cách chạy: với mỗi mã nước của các danh sách đang cài, gọi `GET /lists?country=`; danh sách nào `autoUpdate` và `version` trên máy chủ lớn hơn thì `GET /lists/{id}` rồi `BlockStore.install`. Danh sách không còn trên máy chủ thì giữ nguyên bản đang có.
- Gọi từ `MainActivity.onResume`. Chưa dùng WorkManager: cập nhật nền khi không mở app để sau, nếu thấy cần.
- Lỗi mạng thì bỏ qua im lặng, lần mở sau thử lại. Nút "Cập nhật" bằng tay vẫn giữ.
- Lưu ý: mỗi lần tự cập nhật tính một lượt tải (`userCount`), giống bấm tay.
- Thử: bài thử JVM cho điều kiện 24 giờ và so `version` (tách phần quyết định thành hàm thuần). Trên máy: sửa `version` một danh sách trên máy chủ thử, mở app, xem ngày cập nhật đổi.

### 1.3 Chặn cuộc gọi quốc tế và số ẩn

Vì sao: cuộc gọi lừa đảo từ đầu số nước ngoài phổ biến, dãy số hiện tại không diễn đạt được "mọi số không phải +84".

- `model/BlockPattern.kt` → `BlockData`: thêm `blockInternational` và `blockHidden`, mặc định tắt.
- `data/BlockStore.kt`: `match()` trả về lý do chặn thay vì chỉ `BlockPattern`:
  - số ẩn: `handle` rỗng hoặc `handlePresentation` khác `PRESENTATION_ALLOWED`;
  - quốc tế: số có `+` hoặc `00` mà không bắt đầu bằng mã nước đang chọn;
  - còn lại so dãy như cũ.
- `ui/screens/SettingsScreens.kt`: thẻ "Chặn thêm" với 2 công tắc, mỗi công tắc có dòng mô tả. Ghi rõ "Người thân ở nước ngoài đã lưu trong danh bạ vẫn gọi được" (Android không đưa số trong danh bạ cho app chặn).
- Trang chính: dòng "Đã chặn … dãy số và … số" thêm "· quốc tế · số ẩn" khi bật.
- Thử: bài thử JVM `+14155550100`, `0014155550100`, `+84…`, `84…`, số rỗng. Trên máy: không dễ có cuộc gọi quốc tế thật, dựa vào bài thử và `adb emu gsm call` trên máy ảo.

### 1.4 Sửa chữ

- **Số trong danh bạ:** màn "Đã chặn xong" thêm một dòng "Số đã lưu trong danh bạ vẫn đổ chuông". Không xin quyền danh bạ.
- **Chữ bị cắt:** ô gợi ý ở màn Chặn số mới cho tiêu đề 2 dòng (tiếng Anh "Will block every number starting…" đang mất phần đầu số). Rà mọi `maxLines = 1` với bản tiếng Anh.
- **Số nhiều tiếng Anh:** `i18n/Lang.kt` thêm tra khoá `…#1` khi đếm bằng 1 ("1 pattern"), áp cho các câu có số đếm.

Xong đợt 1 khi: 4 mục trên chạy trên máy thật, bài thử JVM qua, `README.md` cập nhật bảng khác biệt với iOS.

---

## Đợt 2 · Đọc thẳng nhật ký cuộc gọi

Chỉ bắt đầu sau quyết định A.

- `AndroidManifest.xml`: thêm `READ_CALL_LOG`.
- `data/CallLogReader.kt` (mới): đọc `CallLog.Calls` 30 ngày gần nhất, loại cuộc gọi đến, nhỡ, bị từ chối; bỏ số có tên trong danh bạ (`CACHED_NAME`); gom theo số, đếm số lần → `List<OcrNumber>`. Màn Gợi ý chặn và `SuggestionEngine` dùng lại nguyên, không sửa.
- `ui/screens/ScanScreens.kt`: nút lớn thành "Xem cuộc gọi gần đây" (xin quyền ngay lúc bấm, có câu giải thích trước hộp thoại hệ thống). Đường chụp màn hình còn lại dưới dạng liên kết chữ "Dùng ảnh chụp màn hình", dùng khi người dùng từ chối quyền.
- Máy chủ `src/pages.js`: trang Quyền riêng tư thêm đoạn về nhật ký cuộc gọi (chỉ đọc trên máy, không gửi đi).
- Play Console: Permissions Declaration Form, video minh hoạ luồng dùng quyền.
- Sau một bản phát hành ổn định: xem có bỏ thư viện đọc chữ (ML Kit) không. Bỏ thì APK nhẹ đi khoảng hai phần ba, nhưng người từ chối quyền mất đường dự phòng.
- Thử trên máy: cấp quyền → ra đúng các số gọi lặp lại; từ chối quyền → vẫn đi được đường ảnh chụp.

---

## Đợt 3 · Cần sửa máy chủ

### 3.1 Thông báo đẩy qua Firebase

- App: thêm `firebase-messaging`, `google-services.json`; gửi token lên `POST /devices` kèm `platform: "android"`; nhận thông báo `list` và `paywall` rồi mở đúng màn. Công tắc Thông báo trong Cài đặt thành một công tắc cho mọi loại như iOS; lời nhắc hẹn trên máy (`reminders/`) chỉ còn chạy khi chưa có token.
- Máy chủ:
  - `src/db.js`: bảng `devices` thêm cột `platform`, mặc định `ios` (một bước trong `migrations.js`).
  - `src/fcm.js` (mới, cỡ `apns.js`): gửi qua FCM HTTP v1 bằng service account.
  - `src/push.js`: hàm `send` chọn APNs hay FCM theo `platform`; token chết (`UNREGISTERED`) tự xoá.
  - Thông báo ẩn lúc hết dùng thử không cần cho Android: dịch vụ chặn tự kiểm tra quyền mỗi cuộc gọi.
- Thử: bài thử máy chủ cho định tuyến theo `platform`; trên máy: duyệt một bản gửi thử, thông báo tới và bấm vào mở đúng danh sách.

### 3.2 Xác thực bản gửi từ Android

Vì sao: máy chủ chỉ tin huy hiệu "máy xác thực" và "quét từ ảnh" khi có App Attest. Bản gửi Android luôn tính là chưa xác thực, mỗi lần gửi tính một người.

- Cách làm đề nghị: Android Key Attestation, tương đương gần nhất với App Attest (khoá trong phần cứng, chuỗi chứng chỉ về gốc của Google, mỗi máy một khoá nên "một máy tính một lần" vẫn đúng). Play Integrity không cho mã máy ổn định nên không thay được.
- App: `data/AttestService.kt` tạo khoá EC trong Keystore với challenge của máy chủ, ký thân bản gửi.
- Máy chủ: `src/keyattest.js` kiểm chuỗi chứng chỉ, tên gói và chữ ký app trong phần mở rộng attestation; `POST /attest` và `POST /submissions` nhận thêm loại khoá Android.
- Việc lớn nhất của kế hoạch. Chỉ làm khi lượng bản gửi từ Android đủ nhiều để đáng công.

### 3.3 Nội dung web cho Android

- `src/site.js`: trang chủ thêm phần "chặn số trên Android" (vi và en), JSON-LD `MobileApplication` thêm Android.
- `src/pages.js`: trang Hỗ trợ thêm mục Android (bật chặn cuộc gọi, số trong danh bạ không bị chặn); trang Quyền riêng tư nhắc Google Play.

---

## Đợt 4 · Phát hành Google Play

1. Play Console: tạo app `buzz.livyatan.chanso`, sản phẩm mua một lần `buzz.livyatan.chanso.full` giá 130.000₫, thêm tài khoản thử mua.
2. Khoá ký phát hành: tạo keystore, đọc từ `keystore.properties` (không commit). Bỏ dòng ký bản release bằng khoá debug trong `app/build.gradle.kts`.
3. `.\gradlew.bat bundleRelease` ra AAB; Play tự tách theo kiến trúc máy.
4. Khai báo: Data safety (không thu thập gì; bản gửi cộng đồng chỉ gồm dãy số và mã nước), đối tượng, ảnh cửa hàng.
5. Kênh thử nội bộ: thử mua, khôi phục, hết dùng thử, cài lại. Sau đó mới mở công khai.
6. Commit thư mục `android/` lên một nhánh của repo.

Rủi ro đã biết, chưa có cách xử lý rẻ: xoá dữ liệu app là được dùng thử lại 3 ngày (Android không có chỗ lưu tương đương Keychain). Tạm chấp nhận.
