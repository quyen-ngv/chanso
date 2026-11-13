# Máy chủ cộng đồng chanso

Máy chủ cho tính năng "danh sách cộng đồng" của app chanso: người dùng gửi danh sách dãy số lên, quản trị viên duyệt trên web, rồi danh sách hiện cho người dùng cùng nước tải về.

Node 22.13 trở lên (dùng `node:sqlite` có sẵn, không cần biên dịch module native), Hono, SQLite. Tên miền: `chanso.livyatan.buzz`, HTTPS qua Caddy.

## Quyền riêng tư

Máy chủ không lưu gì về người gửi. Một bản gửi chỉ giữ tên danh sách, mã nước, các dãy số và ngày gửi (không có giờ). `appVersion` được nhận nhưng bỏ đi. Không lưu IP, không ghi access log (Caddyfile không bật `log`). Duyệt hoặc từ chối xong thì bản gửi bị xoá khỏi hàng chờ.

`userCount` mà app hiển thị là **số lượt tải** danh sách (`GET /lists/{id}`), chỉ là một bộ đếm, không định danh ai. Một người tải lại nhiều lần thì được đếm nhiều lần.

## API (`/api/v1`)

Ngày theo ISO 8601 dạng `2026-11-07T10:00:00Z`, không có phần mili giây, vì `JSONDecoder` `.iso8601` của Swift không đọc được dạng có mili giây.

| Gọi | Kết quả |
|---|---|
| `GET /lists?country=VN` | `200` `[{id, name, countryCode, patternCount, numberCount, userCount, version, updatedAt, tags, reporters, verified, scans, sourceCount}]`: các danh sách đã duyệt, không bị ẩn, trong giới hạn số, của nước đó. Huy hiệu xác minh tính lại tối đa mỗi phút. Thiếu hoặc sai `country` thì `400`. |
| `GET /lists/{id}` | `200` `{id, name, countryCode, version, patterns, updatedAt, tags, sources: [{title, url}], reporters, verified, scans, patternStats: {dãy: {reporters, verified, scans}}}`. Mỗi lần gọi tính một lượt tải (`userCount`); thêm `?preview=1` khi app chỉ mở xem các dãy bên trong thì không tính. Không có, bị ẩn hoặc vượt giới hạn số thì `404`. |
| `POST /submissions` | Nhận `{name, countryCode, patterns, appVersion, tags?, origins?: {dãy: scan\|manual\|community}, challenge?}`, có thể kèm header `X-Chanso-Key-Id` + `X-Chanso-Assertion` (App Attest ký SHA-256 của body). Trả `202` `{status: "pending", duplicate, accepted, rejected, verified, attestError?}`; xác thực hỏng (`unknown_key`, `invalid`, `challenge`) vẫn nhận bản gửi, chỉ không tính là máy đã xác thực. Sai dữ liệu thì `422`; vượt giới hạn số thì `422` kèm `{error, code: "too_many_numbers", numberCount, maxNumberCount}`; hàng chờ đầy thì `503`. |
| `GET /attest/challenge` | `200` `{challenge}`: dùng một lần, hết hạn sau 5 phút, chỉ giữ trong bộ nhớ. |
| `POST /attest` | Nhận `{keyId, attestation, challenge}` (clientDataHash = SHA-256 của challenge), kiểm chuỗi chứng chỉ về Apple App Attestation Root CA, App ID `46G9SW9UYL.buzz.livyatan.chanso`, nonce, keyId. Đúng thì `200` và lưu khoá công khai; sai thì `400` `{code: "attest_invalid" \| "challenge"}`. |

**Mã danh sách** (`id`) là số tăng dần `"1"`, `"2"`, … nhưng trả dạng chuỗi JSON (app đọc `id` là `String`). Mã không bao giờ dùng lại, kể cả khi danh sách bị xoá, vì app giữ mã của danh sách đã tải để nhận bản cập nhật.

**Cho phép trùng tên.** Nhiều danh sách cùng nước có thể cùng tên (ví dụ hai người cùng gửi "VPBank" với dãy khác nhau); mã số phân biệt chúng. App hiện từng danh sách với `patternCount`, `numberCount`, và khi người dùng chạm vào thì gọi `GET /lists/{id}?preview=1` để xem các dãy bên trong trước khi tải.

Luật dãy số (giống app): chữ số và `x` (một chữ số bất kỳ), dạng nội địa như người dùng gõ, dài 6–13 ký tự, tối đa 6 chữ `x`. Máy chủ bỏ khoảng trắng, dấu chấm, gạch, ngoặc; đổi `X * # ?` thành `x`; bỏ trùng rồi sắp xếp. Dãy sai bị bỏ, nếu không còn dãy nào hợp lệ thì trả `422`. Mỗi lần gửi tối đa 2000 dãy, thân yêu cầu tối đa 128 KB. Bản gửi giống hệt một bản đang chờ (cùng nước, cùng dãy số) thì không thêm lần nữa (`duplicate: true`).

### Giới hạn số mỗi danh sách

Mỗi danh sách nở ra **tối đa 100.000.000 số** (`MAX_NUMBERS_PER_LIST` trong `src/patterns.js`), và mỗi dãy tối đa 7 chữ `x` (`MAX_WILDCARDS`). Đo trên iPhone (iOS 27.2), 10 triệu số nạp xong sau khoảng 82 giây; 100 triệu chưa đo. App Chanso mới giới hạn tổng mọi danh sách chặn của người dùng ở 100.000.000 (bản cũ: 10.000.000 và tối đa 6 chữ `x`) và tự so `numberCount` với chỗ còn trống trước khi tải. Bản gửi lên không có tên được lưu tên "Chưa đặt tên" để quản trị viên đặt lại khi duyệt.

- Số nở ra của một dãy = 10^(số chữ `x`): `0241234xxx` là 1.000 số, `024712xxxxx` là 100.000 số, 6 chữ `x` là 1.000.000 số.
- `numberCount` = tổng số nở ra của các dãy trong danh sách, không trừ phần trùng nhau giữa các dãy. Đây là cận trên của số app thực sự nạp, nên app có thể so trực tiếp với giới hạn của iPhone trước khi tải. `GET /lists` trả đúng con số này.
- Kiểm tra ở mọi chỗ ghi (vượt 100.000.000 thì từ chối): `POST /submissions`, quản trị duyệt, gộp (tính trên danh sách sau khi gộp) và sửa. Vượt thì từ chối, báo rõ số nở ra và giới hạn.
- Danh sách có từ trước khi có giới hạn mà vượt thì bị ẩn khỏi `GET /lists`, `GET /lists/{id}` trả `404`, trang quản trị đánh dấu "vượt giới hạn" cho tới khi bớt dãy.

### Tag và huy hiệu xác minh

- **Tag** (`src/tags.js`): bộ cố định `telesale, loan, insurance, real_estate, debt, scam, bank, other`, cùng mã với app. App bắt buộc chọn ít nhất một tag khi chia sẻ; máy chủ không bắt buộc (app cũ không gửi) và bỏ tag lạ. Duyệt thì danh sách mới nhận tag của bản gửi (quản trị viên sửa được); gộp thì thêm tag bản gửi vào danh sách đích.
- **Nguồn web**: quản trị viên nhập trên trang sửa danh sách, mỗi dòng `tiêu đề | https://…`. Đổi tag hay nguồn không tăng `version` (app không phải tải lại dãy số).
- **Huy hiệu** (`listStats` trong `src/repeats.js`, từ bảng `reports`): `reporters` = số người đã gửi các dãy của danh sách (tính cả dãy chứa/nằm trong); một máy đã xác thực App Attest tính một lần, bản gửi chưa xác thực mỗi lần tính một. `verified` = số máy khác nhau đã xác thực. `scans` = số máy đã xác thực gửi dãy đó từ ảnh chụp. Chỉ tin dấu "từ ảnh chụp" khi máy đã xác thực, vì app giả có thể gắn dấu tuỳ ý.
- **App Attest** (`src/appattest.js`): chứng minh bản gửi đến từ app thật trên iPhone thật, không chứng minh ảnh chụp là thật. Simulator và iPhone không hỗ trợ thì gửi như cũ, không xác thực.

### Thông báo đẩy (`src/push.js`, `src/apns.js`)

- `POST /api/v1/devices` `{token, environment: production|sandbox, countryCode, language, trialEnd, purchased, prefs: {approved, newLists, listUpdates, reminders}, installed: [listId]}`: app gọi mỗi lần mở khi đã cho phép thông báo. `DELETE /api/v1/devices/{token}` khi tắt hết.
- Bản gửi có `pushToken` thì duyệt hoặc gộp xong báo người gửi ngay (qua Telegram, Mini App hay /admin đều được).
- Mỗi 10 phút quét: danh sách mới (báo máy cùng nước, `newLists`), danh sách tăng version (báo máy đang cài, `listUpdates`), mốc nhắc mua (`REMINDER_OFFSETS`: −1, 0, +1, +3, +7 ngày so với hết dùng thử; chỉ khi `reminders` = true, mặc định tắt theo Guideline 4.5.4). Đúng lúc hết hạn gửi thêm thông báo ẩn để app tạm ngưng chặn. Lần chạy đầu coi mọi danh sách có sẵn là đã báo.
- Token chết (410, `Unregistered`, `BadDeviceToken`) tự xoá.
- Bật bằng `APNS_KEY_PATH` (tệp `.p8`, quyền 600) và `APNS_KEY_ID`; `APNS_TEAM_ID` mặc định `46G9SW9UYL`. Thiếu thì tắt thông báo đẩy.

## Trang công khai cho máy tìm kiếm (`src/site.js`)

Để người tìm "cách chặn số trên iPhone" trên Google thấy Chanso.

| Trang | Nội dung |
|---|---|
| `GET /` | Bài hướng dẫn chặn số trên iPhone (chặn một số, tắt tiếng số lạ, chặn cả dãy bằng Chanso), ô tra số, câu hỏi thường gặp. Có JSON-LD `Article`, `FAQPage`, `HowTo`, `MobileApplication`. |
| `GET /en` | Bản tiếng Anh của trang chủ. Hai bản trỏ `hreflang` sang nhau; không có ô tra số vì kết quả tra chỉ có tiếng Việt. |
| `GET /so/{số hoặc dãy}` | Tra một số: nằm trong dãy của danh sách công khai thì `200`, không có thì `404`. Luôn `noindex`, và `robots.txt` chặn `/so`. `/so?q=…` và cách viết có dấu chuyển về địa chỉ chuẩn. Không tính lượt tải. |
| `GET /sitemap.xml`, `GET /robots.txt` | Sitemap chỉ có trang chủ, `/en`, `/support` và `/en/support`. |

**Tự nhận ngôn ngữ theo nước.** Vào `/` hoặc `/support` từ IP ngoài Việt Nam (header `CF-IPCountry` của Cloudflare) thì được chuyển (`302`) sang `/en` hoặc `/en/support`. Không có header hoặc không rõ nước thì giữ bản tiếng Việt. Trình thu thập (Googlebot…) không bị chuyển, để bản tiếng Việt vẫn được lập chỉ mục. Liên kết "Tiếng Việt" ở bản tiếng Anh dùng `?hl=vi` để không bị chuyển ngược lại. Máy chủ chỉ đọc mã nước, không thấy và không lưu IP. Cần bật IP Geolocation ở Cloudflare (mặc định bật).

**Không đăng danh sách số lên web.** Phần lớn dãy số lấy từ nguồn khác, nên không có trang nào liệt kê tên danh sách hay các dãy; trang chỉ trả lời từng số khi có người tra. Địa chỉ gốc cho canonical và sitemap lấy từ `PUBLIC_URL`. Sau khi triển khai, gửi `https://chanso.livyatan.buzz/sitemap.xml` trong Google Search Console.

## Trang tĩnh cho App Store

| Trang | Nội dung |
|---|---|
| `GET /privacy` | Chính sách quyền riêng tư, tiếng Việt và tiếng Anh (`#vi`, `#en`). Dùng làm Privacy Policy URL trong App Store Connect: `https://chanso.livyatan.buzz/privacy`. |
| `GET /support` | Hỗ trợ: bật Chanso trong Cài đặt, tìm số từ ảnh chụp Gần đây, giới hạn số, số trong Danh bạ có thể không bị chặn, email liên hệ. Chỉ tiếng Việt, đầu trang có liên kết sang bản tiếng Anh. Support URL: `https://chanso.livyatan.buzz/support`. |
| `GET /en/support` | Bản tiếng Anh của trang Hỗ trợ. Hai bản trỏ `hreflang` sang nhau. |

Nội dung ở `src/pages.js`. Trang quyền riêng tư nói máy chủ không ghi IP người dùng app, đúng với cấu hình hiện tại: Hono không có access log, cơ sở dữ liệu không có cột IP, cloudflared của tunnel chạy mức log mặc định chỉ ghi lỗi và sự kiện kết nối (không ghi IP người gửi yêu cầu). Nếu bật access log ở proxy (ví dụ dùng Caddy với `log`, hoặc cloudflared `--loglevel debug`) thì phải sửa trang này.

## Trang quản trị web (`/admin`): tắt mặc định

Từ 08/11/2026 quản trị qua bot Telegram (xem mục Bot Telegram bên dưới); `/admin` trả 404. Muốn bật lại (ví dụ khi Telegram có sự cố), đặt `ADMIN_WEB=true` trong `.env` rồi khởi động lại dịch vụ. Phần dưới mô tả trang này khi được bật. Lúc bật, trang Quyền riêng tư tự hiện thêm đoạn về việc giữ IP đăng nhập sai.

Đăng nhập bằng mã PIN 8 chữ số đặt qua biến `ADMIN_PIN` (ô nhập là bàn phím số trên điện thoại). Khi `ADMIN_WEB=true` mà thiếu `ADMIN_PIN` hoặc không đúng 8 chữ số thì máy chủ báo lỗi và không chạy.

Chống đoán PIN (đếm trong bộ nhớ, mất khi khởi động lại):

- Một IP nhập sai 5 lần trong 15 phút thì bị chặn tới hết 15 phút đó. IP lấy từ `CF-Connecting-IP` (Cloudflare Tunnel) hoặc `X-Forwarded-For` (Caddy).
- Cả máy chủ có 30 lần sai trong 1 giờ thì khoá đăng nhập với mọi người tới hết giờ đó, để chặn dò từ nhiều IP. Với giới hạn này, đoán trúng một PIN ngẫu nhiên mất trung bình hàng trăm năm.
- Mỗi lần sai chờ 0,5 giây và ghi một dòng cảnh báo vào log (không ghi IP).

Vì vậy PIN nên là số ngẫu nhiên, đừng dùng ngày sinh hay `12345678`.

- **Hàng chờ**: xem từng bản gửi, sửa tên và dãy số rồi:
  - *Duyệt thành danh sách mới* (version 1, mã số mới), kể cả khi trùng tên danh sách có sẵn,
  - *Gộp vào* một danh sách có sẵn cùng nước (ô chọn ghi `#mã tên (số dãy, số số, version)` để phân biệt danh sách trùng tên) (hợp các dãy, version tăng 1 nếu có dãy mới),
  - *Từ chối* (xoá bản gửi).
- **Danh sách**: sửa tên, sửa dãy số, ẩn khỏi app, xoá. `version` chỉ tăng khi dãy số thay đổi; đổi tên hay ẩn/hiện chỉ cập nhật `updatedAt`.

Cookie đăng nhập ký HMAC (đổi PIN thì mọi phiên cũ mất hiệu lực), `HttpOnly`, `SameSite=Strict`, `Secure`, hết hạn sau 12 giờ; mọi yêu cầu POST tới `/admin` phải có `Origin` trùng tên miền.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `ADMIN_WEB` | `false` | `true` thì bật trang web `/admin`. |
| `ADMIN_PIN` | | Mã PIN 8 chữ số vào trang `/admin`, bắt buộc khi `ADMIN_WEB=true`. |
| `SESSION_SECRET` | ngẫu nhiên mỗi lần chạy | Khoá ký cookie. Đặt cố định để không phải đăng nhập lại sau mỗi lần khởi động lại. |
| `DATABASE_PATH` | `./data/chanso.db` | Tệp SQLite (Docker: `/data/chanso.db`). |
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Cổng lắng nghe. |
| `SEED` | `true` | `false` thì không nạp danh sách mẫu khi cơ sở dữ liệu trống. |
| `COOKIE_SECURE` | `true` | Đặt `false` khi chạy local bằng `http://`, nếu không trình duyệt không giữ cookie đăng nhập. |
| `MAX_PENDING` | `5000` | Số bản gửi tối đa trong hàng chờ. |

## Dữ liệu mẫu

Khi cơ sở dữ liệu còn trống, máy chủ nạp 3 danh sách VN để thử app (xem `src/seed.js`), mỗi dãy 5 chữ `x` (100.000 số):

| Danh sách | Dãy | Số |
|---|---|---|
| Telesale Hà Nội | `024221xxxxx`, `024399xxxxx`, `024712xxxxx`, `024730xxxxx` | 400.000 |
| Telesale TP.HCM | `028710xxxxx`, `028730xxxxx`, `028999xxxxx` | 300.000 |
| Đầu số 1900, 024, 028 | `1900xxxx`, `19001xxxxx`, `19006xxxxx`, `024700xxxxx`, `028700xxxxx` | 410.000 |

Bản mẫu đầu tiên nở ra 3–5 triệu số mỗi danh sách, quá lớn cho iPhone. Mỗi lần khởi động, máy chủ thay bản cũ bằng bản trên nếu dãy số còn đúng như bản cũ (quản trị chưa sửa), và tăng `version` để app biết có bản mới. Đây là ví dụ, nên rà lại hoặc ẩn trước khi mở cho người dùng thật.

## Bước sửa dữ liệu một lần (`src/migrations.js`)

Thay đổi dữ liệu cần có trên máy chủ thật được viết thành bước chạy đúng một lần khi khởi động, ghi lại trong bảng `migrations`. Sau đó quản trị sửa tiếp trên web mà không bị ghi đè ở lần khởi động sau.

| Mã | Việc |
|---|---|
| `2026-11-07-vpbank` | Tạo danh sách VN "VPBank" (mã số tự cấp), hoặc cập nhật danh sách VN đã có trùng tên: `0248900xxx`, `02xx8900xxx`, `02xx889xxxx`, `02x899xxxxx`, `02xx899xxxx`, tổng 3.101.000 số. |
| `2026-11-07-numeric-ids` | Đổi mã chữ của bản đầu (ví dụ `vn-telesale-ha-noi`) sang mã số theo thứ tự tạo. App đã tải danh sách theo mã cũ không nhận được cập nhật cho tới khi tải lại. |

Thêm bước mới: thêm một mục vào `MIGRATIONS` với mã chưa dùng, rồi triển khai lại.

## Chạy local

```bash
cd server
npm install
ADMIN_PIN=12345678 COOKIE_SECURE=false npm run dev
```

Thử API:

```bash
curl -s 'http://localhost:3000/api/v1/lists?country=VN'
curl -s http://localhost:3000/api/v1/lists/vn-telesale-ha-noi
curl -s -X POST http://localhost:3000/api/v1/submissions -H 'Content-Type: application/json' -d '{"name":"Lừa đảo bảo hiểm","countryCode":"VN","patterns":["0901234xxx"],"appVersion":"1.0"}'
```

Trang quản trị: <http://localhost:3000/admin>.

Kiểm thử:

```bash
npm test
```

## Triển khai lên `chanso.livyatan.buzz` (VM tcbs-agent, đang dùng)

Chạy chung VM `tcbs-agent` (GCP, zone `us-central1-a`, Debian 12, e2-micro 1 GB RAM) theo cùng cách tcbs-agent: dịch vụ systemd, ra Internet qua Cloudflare Tunnel sẵn có. HTTPS do Cloudflare lo, không cần Caddy hay mở cổng trên VM.

| Mục | Giá trị |
|---|---|
| Thư mục | `~/chanso-server` (Node riêng ở `~/chanso-server/node`, không cài gói hệ thống) |
| Cổng | `127.0.0.1:8001` (tcbs-agent dùng `8000`) |
| Dịch vụ | `chanso-server` ([deploy/chanso-server.service](deploy/chanso-server.service)), `MemoryMax=200M` |
| Bí mật | `~/chanso-server/.env` trên VM (quyền 600, không có trong git): `ADMIN_PIN`, `SESSION_SECRET`, `PORT`, `HOST`, `DATABASE_PATH`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS`, `PUBLIC_URL` |
| Dữ liệu | `~/chanso-server/data/chanso.db` |

### 1. Triển khai (lần đầu và mỗi lần cập nhật)

Từ máy local, đã `gcloud auth login`:

```bash
./server/deploy/deploy-vm.sh
```

Script đóng gói `src/`, chép lên qua IAP, cài Node v24 (kiểm sha256) nếu chưa có, `npm ci`, thử import. Lần đầu nó tạo `.env` với `ADMIN_PIN` ngẫu nhiên (không in ra), rồi cài và khởi động lại dịch vụ, gọi thử API ở `127.0.0.1:8001`. Script không đụng `.env` hay `data/` đã có, và không đụng tcbs-agent.

Xem PIN (chỉ người quản trị):

```bash
gcloud compute ssh tcbs-agent --zone us-central1-a --tunnel-through-iap --command 'grep ^ADMIN_PIN= ~/chanso-server/.env'
```

Đổi PIN: sửa dòng `ADMIN_PIN=` trong `~/chanso-server/.env` trên VM (8 chữ số) rồi `sudo systemctl restart chanso-server`.

### 2. Đưa tên miền vào Cloudflare Tunnel (một lần)

Tunnel của tcbs-agent được quản lý từ xa (chạy `cloudflared tunnel run` bằng token, không có tệp cấu hình trên VM), hiện phục vụ `livyatan.buzz` và `bot.livyatan.buzz` → `http://localhost:8000`. Thêm một host cho chanso:

1. Cloudflare dashboard → Zero Trust → Networks → Tunnels → chọn tunnel đang trỏ `bot.livyatan.buzz` → Public Hostname → Add a public hostname.
2. Subdomain `chanso`, Domain `livyatan.buzz`, Service type `HTTP`, URL `localhost:8001`. Lưu.

Cloudflare tự tạo bản ghi DNS `CNAME chanso → <tunnel-id>.cfargotunnel.com` (đã proxy) và cấp HTTPS. Không cần bản ghi `A`, không cần khởi động lại tcbs-agent (cloudflared tự nhận cấu hình mới).

Lưu ý: cloudflared đang là tiến trình con của tcbs-agent (`run.py`), nên khi tcbs-agent dừng thì `chanso.livyatan.buzz` cũng không vào được (dịch vụ chanso vẫn chạy).

### Cache (máy chủ và Cloudflare)

- Huy hiệu xác minh tính trong worker thread (`src/statscache.js`, `src/stats-worker.js`), chỉ tính lại khi dữ liệu đổi (`store.rev`). Đang tính thì trả bản cũ.
- `/lists` và `/lists/:id` trả câu trả lời dựng sẵn kèm `ETag`; `If-None-Match` khớp thì trả 304.
- Cloudflare: Cache Rule "chanso lists 60s" ở zone livyatan.buzz (Caching → Cache Rules) giữ `GET /api/v1/lists` và `GET /api/v1/lists/:id?preview=1` theo `Cache-Control: public, max-age=60` của máy chủ (khoá cache gồm query). Danh sách mới, huy hiệu mới hay nội dung xem trước có thể chậm tối đa 60 giây. **Không** cache lần tải thật `/lists/:id` (không có `preview=1`, máy chủ gửi `private, no-cache`) vì máy chủ cần đếm lượt tải và app phải nhận ngay bản mới sau thông báo "Danh sách có bản mới".

### 3. Kiểm tra

```bash
curl -s 'https://chanso.livyatan.buzz/api/v1/lists?country=VN'
```

Rồi nhắn `/start` cho @chanso_livyatan_bot và mở nút **Quản trị**.

Log và trạng thái:

```bash
gcloud compute ssh tcbs-agent --zone us-central1-a --tunnel-through-iap --command 'systemctl is-active chanso-server && sudo journalctl -u chanso-server -n 30 --no-pager'
```

### Sao lưu

```bash
gcloud compute ssh tcbs-agent --zone us-central1-a --tunnel-through-iap --command 'cd ~/chanso-server && node/bin/node -e "const s=require(\"node:sqlite\"); s.backup(new s.DatabaseSync(\"data/chanso.db\"), \"/tmp/chanso-backup.db\").then(()=>console.log(\"ok\"))"'
```

```bash
gcloud compute scp --zone us-central1-a --tunnel-through-iap tcbs-agent:/tmp/chanso-backup.db ./chanso-backup-$(date +%F).db
```

## Bot Telegram quản trị (@chanso_livyatan_bot)

Có `TELEGRAM_BOT_TOKEN` thì máy chủ bật bot. Không có thì mọi thứ chạy như cũ.

- **Số trùng.** Mỗi bản gửi được ghi vào bảng `reports` (chỉ dãy số, mã nước, ngày; giữ 365 ngày, kể cả sau khi duyệt hoặc từ chối). Mỗi bản gửi tính là một người. Số lẻ nằm trong dãy, hoặc dãy nằm trong dãy, được tính cho nhau; hai dãy chỉ chồng một phần thì không. Mã: `src/repeats.js`.
  - Tin bản gửi mới có thêm đoạn **🔁 Đã có người khác gửi**: tối đa 10 dòng có từ 2 người, kèm "có trong #id" nếu đã nằm trong một danh sách. Còn dòng chưa nằm trong danh sách nào thì có nút **➕ Thêm số trùng vào danh sách** (mở tab Số trùng, chọn sẵn các dòng đó).
- **Bản gửi mới.** Bot nhắn cho từng người quản trị: tên, nước, số dãy, tổng số và tối đa 25 dãy đầu. Tin có nút **✅ Duyệt**, **❌ Từ chối**, **⏳ Để sau** và **✏️ Sửa hoặc gộp** (mở Mini App ở đúng bản gửi đó).
- **Bấm xong, tin tự đổi trạng thái.** Ví dụ "✅ Đã duyệt thành danh sách #6 … · Đạt", "❌ Đã từ chối", hay "⏳ Để sau · vẫn trong hàng chờ" (bỏ nút Để sau, còn Duyệt và Từ chối).
  - Xử lý trong Mini App (hoặc ở `/admin` nếu bật lại) thì tin Telegram cũng được sửa theo.
  - Duyệt bằng nút trong tin là dùng nguyên tên và dãy người dùng gửi. Muốn sửa tên, bớt dãy hay gộp vào danh sách có sẵn thì dùng "Sửa hoặc gộp".
- **Lượt tải.** Mỗi lần app tải một danh sách (không tính xem trước), bot gom trong 30 giây rồi nhắn một tin: "📥 Có người tải danh sách · VPBank (#4): +2 lượt · tổng 120". Không có thông tin gì về người tải.
- **Lệnh trong bot.**
  - `/start`: số bản đang chờ và nút mở trang quản trị.
  - `/cho`: gửi lại các bản đang chờ, tối đa 10, kèm nút.
- **Mini App.** Ở `/tg`, mở bằng nút **Quản trị** cạnh ô chat. Có hai tab:
  - **Hàng chờ:** sửa tên và dãy, duyệt, từ chối, gộp.
    - Gộp phải qua bước **Xem trước khi gộp**: hiện danh sách sau khi gộp, dòng thêm mới, dòng cũ bị bỏ vì dãy mới đã chứa, và dòng gửi lên không được thêm (đã có, hoặc nằm trong dãy khác).
    - Nếu danh sách bị sửa sau lúc xem trước thì máy chủ không gộp (409) và Mini App tự xem trước lại.
  - **Gợi ý** (trước đây là Số trùng; mã ở `src/analysis.js`): mở từ một bản gửi thì phân tích từng dòng của bản gửi đó.
    - Mỗi dòng cho biết: đã có đúng dòng này trong danh sách nào, hay nằm trong dãy nào của danh sách nào; đã có bao nhiêu người khác gửi trước đó (không tính chính bản gửi).
    - **Nên thêm cả dãy:** số lẻ chưa có ở đâu mà cùng đầu với các số đã biết (số trong danh sách, số người khác gửi, số trong cùng bản gửi) thì gợi ý dãy thay vì từng số. Cần từ 3 số cùng đầu cho dãy 100 hoặc 1.000 số, từ 4 số cho dãy 10.000 số; dãy được thu hẹp về đúng phần đầu chung. Mỗi gợi ý xem được các số làm căn cứ, và đổi được sang "chỉ thêm các số lẻ".
    - Bên dưới là gợi ý từ mọi bản gửi: các dãy gợi ý khác và dòng lẻ có từ 2 người gửi mà chưa nằm trong danh sách. Dòng đã có trong danh sách, hoặc mới một người gửi, chỉ được đếm chứ không liệt kê.
    - Danh sách đích chọn sẵn là nơi đã chứa nhiều số cùng đầu nhất. Tick các dòng, **Xem trước khi thêm** rồi **Thêm vào**. Thêm kiểu này không đụng tới hàng chờ.
  - Thẻ bản gửi ở **Hàng chờ** có ba con số tóm tắt (chưa có ở đâu, đã có trong danh sách, đã có người gửi), dãy gợi ý nếu có, và liên kết sang phần phân tích.
  - Khi duyệt, gộp và lưu, dòng nằm trọn trong một dãy khác cùng độ dài bị bỏ (vd. `02738891234` nằm trong `0273889xxxx`, `0273889xxxx` nằm trong `02xx889xxxx`). Hai dãy chỉ chồng một phần thì giữ cả hai, nên tổng số vẫn có thể hơi dư.
  - **Danh sách:** sửa, ẩn, xoá.
- **Bảo mật.**
  - Mini App không dùng PIN. Máy chủ kiểm chữ ký `initData` của Telegram bằng token bot (hạn 24 giờ) và chỉ nhận ID trong `TELEGRAM_ADMIN_IDS`.
  - Webhook `/telegram/webhook` chỉ nhận yêu cầu có `X-Telegram-Bot-Api-Secret-Token` đúng. Mã này băm từ token, nên không cần đặt riêng.
  - Người lạ nhắn bot chỉ nhận lại ID của chính họ.

Mã: `src/telegram.js` (bot, webhook, API Mini App), `src/miniapp.js` (giao diện), `src/moderation.js` (duyệt, gộp, từ chối, sửa: dùng chung cho `/admin`, bot và Mini App).

### Cài lần đầu

1. Triển khai mã: `./server/deploy/deploy-vm.sh`.
2. Đặt token: `./server/deploy/telegram-env.sh`. Script hỏi token (nhập ẩn); ô ID để trống. Lúc khởi động, máy chủ tự gọi `setWebhook` tới `https://chanso.livyatan.buzz/telegram/webhook`.
3. Nhắn `/start` cho @chanso_livyatan_bot. Bot trả lời "ID Telegram của bạn: …".
4. Chạy lại `./server/deploy/telegram-env.sh`. Lần này Enter để giữ token, rồi nhập ID đó. Khởi động lại xong, nút **Quản trị** hiện cạnh ô chat.

Kiểm tra webhook:

```bash
gcloud compute ssh tcbs-agent --zone us-central1-a --tunnel-through-iap --command 'sudo journalctl -u chanso-server -n 30 --no-pager | grep -i telegram'
```

## Triển khai khác: máy chủ riêng với Docker + Caddy

Dùng khi chạy trên một máy chủ có Docker, mở cổng 80 và 443, không qua Cloudflare Tunnel. Khi đó trỏ bản ghi `A` của `chanso.livyatan.buzz` về IP máy chủ (Cloudflare để "DNS only" lúc đầu để Caddy xin được chứng chỉ).

```bash
cd server
cp .env.example .env
```

Điền `ADMIN_PIN` và `SESSION_SECRET` (`openssl rand -hex 32`), rồi:

```bash
docker compose up -d --build
```

Caddy tự xin và gia hạn chứng chỉ Let's Encrypt. Cập nhật: `git pull` rồi `docker compose up -d --build`. Dữ liệu nằm trong volume `chanso-data` (`/data/chanso.db`).

## Cấu trúc

```
src/index.js     khởi động, đọc biến môi trường
src/app.js       ghép API và trang quản trị
src/api.js       /api/v1 cho app
src/pages.js     /privacy, /support (song ngữ)
src/admin.js     /admin: đăng nhập, hàng chờ, sửa danh sách (HTML dựng sẵn, không JS)
src/db.js        SQLite: bảng lists, submissions
src/patterns.js  chuẩn hoá và kiểm tra dãy số
src/seed.js      danh sách mẫu VN
src/migrations.js bước sửa dữ liệu một lần (ví dụ danh sách VPBank)
test/            node --test
deploy/          script và systemd unit cho VM tcbs-agent
```

## Báo mua qua App Store (`POST /appstore/notifications`)

App Store Connect gửi App Store Server Notifications V2 tới `https://chanso.livyatan.buzz/appstore/notifications`, cả bản thật lẫn Sandbox. Đặt ở App Information → App Store Server Notifications, hoặc qua API bằng các trường `subscriptionStatusUrl…` của app. Máy chủ kiểm chữ ký JWS: chuỗi `x5c` phải về Apple Root CA - G3, đúng OID của Apple, còn hạn và chữ ký ES256 đúng (`src/appstore.js`). Sai thì trả `400`.

Bot báo cho người quản trị khi có `ONE_TIME_CHARGE` (mua), `REFUND` (hoàn tiền), `REFUND_REVERSED` hoặc `TEST`. Tin gồm giá, tiền tệ, nước của App Store và ghi "Sandbox (thử)" nếu là giao dịch thử. Máy chủ không lưu gì về giao dịch.
