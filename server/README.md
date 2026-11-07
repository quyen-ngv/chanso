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
| `GET /lists?country=VN` | `200` `[{id, name, countryCode, patternCount, numberCount, userCount, version, updatedAt}]`: các danh sách đã duyệt, không bị ẩn, của nước đó. Thiếu hoặc sai `country` thì `400`. |
| `GET /lists/{id}` | `200` `{id, name, countryCode, version, patterns, updatedAt}`. Không có hoặc bị ẩn thì `404`. |
| `POST /submissions` | Nhận `{name, countryCode, patterns, appVersion}`, trả `202` `{status: "pending", duplicate, accepted, rejected}`. Sai dữ liệu thì `422`, hàng chờ đầy thì `503`. |

Luật dãy số (giống app): chữ số và `x` (một chữ số bất kỳ), dạng nội địa như người dùng gõ, dài 6–13 ký tự, tối đa 6 chữ `x`. Máy chủ bỏ khoảng trắng, dấu chấm, gạch, ngoặc; đổi `X * # ?` thành `x`; bỏ trùng rồi sắp xếp. Dãy sai bị bỏ, nếu không còn dãy nào hợp lệ thì trả `422`. Mỗi lần gửi tối đa 2000 dãy, thân yêu cầu tối đa 128 KB. Bản gửi giống hệt một bản đang chờ (cùng nước, cùng dãy số) thì không thêm lần nữa (`duplicate: true`).

`numberCount` = tổng 10^(số chữ x) của từng dãy, không trừ phần trùng nhau giữa các dãy.

## Trang quản trị (`/admin`)

Đăng nhập bằng mã PIN 8 chữ số đặt qua biến `ADMIN_PIN` (ô nhập là bàn phím số trên điện thoại). Thiếu `ADMIN_PIN` hoặc không đúng 8 chữ số thì máy chủ báo lỗi và không chạy.

Chống đoán PIN (đếm trong bộ nhớ, mất khi khởi động lại):

- Một IP nhập sai 5 lần trong 15 phút thì bị chặn tới hết 15 phút đó. IP lấy từ `CF-Connecting-IP` (Cloudflare Tunnel) hoặc `X-Forwarded-For` (Caddy).
- Cả máy chủ có 30 lần sai trong 1 giờ thì khoá đăng nhập với mọi người tới hết giờ đó, để chặn dò từ nhiều IP. Với giới hạn này, đoán trúng một PIN ngẫu nhiên mất trung bình hàng trăm năm.
- Mỗi lần sai chờ 0,5 giây và ghi một dòng cảnh báo vào log (không ghi IP).

Vì vậy PIN nên là số ngẫu nhiên, đừng dùng ngày sinh hay `12345678`.

- **Hàng chờ**: xem từng bản gửi, sửa tên và dãy số rồi:
  - *Duyệt thành danh sách mới* (version 1),
  - *Gộp vào* một danh sách có sẵn cùng nước (hợp các dãy, version tăng 1 nếu có dãy mới),
  - *Từ chối* (xoá bản gửi).
- **Danh sách**: sửa tên, sửa dãy số, ẩn khỏi app, xoá. `version` chỉ tăng khi dãy số thay đổi; đổi tên hay ẩn/hiện chỉ cập nhật `updatedAt`.

Cookie đăng nhập ký HMAC (đổi PIN thì mọi phiên cũ mất hiệu lực), `HttpOnly`, `SameSite=Strict`, `Secure`, hết hạn sau 12 giờ; mọi yêu cầu POST tới `/admin` phải có `Origin` trùng tên miền.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `ADMIN_PIN` | (bắt buộc) | Mã PIN 8 chữ số vào trang quản trị. |
| `SESSION_SECRET` | ngẫu nhiên mỗi lần chạy | Khoá ký cookie. Đặt cố định để không phải đăng nhập lại sau mỗi lần khởi động lại. |
| `DATABASE_PATH` | `./data/chanso.db` | Tệp SQLite (Docker: `/data/chanso.db`). |
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Cổng lắng nghe. |
| `SEED` | `true` | `false` thì không nạp danh sách mẫu khi cơ sở dữ liệu trống. |
| `COOKIE_SECURE` | `true` | Đặt `false` khi chạy local bằng `http://`, nếu không trình duyệt không giữ cookie đăng nhập. |
| `MAX_PENDING` | `5000` | Số bản gửi tối đa trong hàng chờ. |

## Dữ liệu mẫu

Khi cơ sở dữ liệu còn trống, máy chủ nạp 3 danh sách VN để thử app: "Telesale Hà Nội", "Telesale TP.HCM", "Đầu số 1900, 024, 028" (xem `src/seed.js`). Đây là ví dụ, nên rà lại hoặc ẩn trước khi mở cho người dùng thật.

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

## Triển khai lên `chanso.livyatan.buzz`

Cần một máy chủ Linux có Docker (Docker Compose v2), mở cổng 80 và 443.

1. Trỏ DNS: tạo bản ghi `A` (và `AAAA` nếu có IPv6) cho `chanso.livyatan.buzz` về IP máy chủ. Nếu dùng Cloudflare, để chế độ "DNS only" (mây xám) lúc đầu để Caddy xin được chứng chỉ.
2. Chép thư mục `server/` lên máy chủ (ví dụ `git clone` dự án rồi `cd chanso/server`).
3. Tạo tệp `.env`:

   ```bash
   cp .env.example .env
   ```

   Điền `ADMIN_PIN` (8 chữ số ngẫu nhiên, xem lệnh tạo trong `.env.example`) và `SESSION_SECRET` (`openssl rand -hex 32`).
4. Chạy:

   ```bash
   docker compose up -d --build
   ```

   Caddy tự xin và gia hạn chứng chỉ Let's Encrypt, chuyển `http` sang `https`.
5. Kiểm tra:

   ```bash
   curl -s 'https://chanso.livyatan.buzz/api/v1/lists?country=VN'
   ```

   Rồi đăng nhập <https://chanso.livyatan.buzz/admin>.

Cập nhật mã: `git pull` rồi `docker compose up -d --build`. Xem log: `docker compose logs -f app`.

### Sao lưu

Dữ liệu nằm trong volume `chanso-data` (`/data/chanso.db`). Sao lưu an toàn khi máy chủ đang chạy:

```bash
docker compose exec app node -e "new (require('node:sqlite').DatabaseSync)('/data/chanso.db').exec(\"VACUUM INTO '/data/backup.db'\")"
```

```bash
docker compose cp app:/data/backup.db ./chanso-backup-$(date +%F).db
```

### Không dùng Docker

Chạy `npm ci --omit=dev && node src/index.js` dưới systemd với các biến môi trường ở trên, rồi đặt Caddy (cài từ gói hệ điều hành) trước nó với Caddyfile đổi `app:3000` thành `127.0.0.1:3000`.

## Cấu trúc

```
src/index.js     khởi động, đọc biến môi trường
src/app.js       ghép API và trang quản trị
src/api.js       /api/v1 cho app
src/admin.js     /admin: đăng nhập, hàng chờ, sửa danh sách (HTML dựng sẵn, không JS)
src/db.js        SQLite: bảng lists, submissions
src/patterns.js  chuẩn hoá và kiểm tra dãy số
src/seed.js      danh sách mẫu VN
test/            node --test
```
