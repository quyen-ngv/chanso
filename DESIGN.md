# chanso · Bộ quy tắc thiết kế

Phiên bản 1 · 07/11/2026. Mọi màn hình phải tuân theo bảng này. Không có cỡ, màu hay bo góc nào ngoài danh sách.
Bản mẫu trên canvas: https://claude.ai/artifact/Y9wuHedXVsNrM9ZGBQ7g5F

## 0. Quy tắc tuyệt đối

- **Chữ trong nút không bao giờ xuống 2 dòng.** SwiftUI: `.lineLimit(1)` và `.fixedSize(horizontal: false, vertical: true)` cho mọi nút; không đủ chỗ thì rút ngắn chữ, cho nút chiếm cả dòng, hoặc đưa cả nhóm nút xuống dòng riêng dưới phần chữ. Kiểm tra với mọi ngôn ngữ và cỡ chữ AX2.
- Nhóm nút trong thẻ luôn nằm ở dòng riêng, không chung dòng với chữ mô tả.
- Nội dung mỗi màn phải vừa 844 điểm (iPhone 15/16 thường) ở cỡ chữ mặc định để nút lớn luôn thấy ngay. Dài hơn thì cắt chữ, hoặc cho phần giữa cuộn (ScrollView) còn nút lớn đứng yên ở đáy (safeAreaInset). Nút và ô nhập không bao giờ bị ép thấp hơn cỡ quy định.

## 1. Màu sắc

Chỉ 3 màu mang nghĩa: xanh dương = hành động, xanh lá = đang tốt, đỏ = cần làm ngay. Không gradient, không bóng đổ.

| Tên | Hex | Dùng ở đâu |
|---|---|---|
| Xanh chính | `#0B63CE` | Nút chính, liên kết, tab đang chọn, viền ô nhập |
| Xanh nhấn | `#094FA6` | Khi đang bấm nút xanh |
| Nền xanh nhạt | `#E8F0FC` | Huy hiệu số bước, ô xem trước, phím x (`#D6E4F7`) |
| Xanh lá | `#1B873F` | Đang an toàn, nút Chặn trong thẻ, công tắc bật |
| Nền lá nhạt | `#E3F3E8` | Nền biểu tượng trạng thái tốt |
| Đỏ | `#C8102E` | Chưa bật, nút Bỏ chặn, nút Mở Cài đặt, viền thẻ cảnh báo |
| Nền đỏ nhạt | `#FBE4E8` | Nhãn "Gọi 4 lần", nền nút Bỏ chặn |
| Cam mức vừa | chữ `#8A5300` / nền `#FFF0D6` | Nhãn "Gọi 2 lần" |
| Chữ chính | `#1C1C1E` | |
| Chữ phụ | `#5C5C61` | Tương phản 6:1 trên trắng |
| Nền màn | `#F2F2F7` | |
| Thẻ | `#FFFFFF` | Không bóng |
| Kẻ / nút xám | `#E5E5EA` | Đường kẻ 1 px, nút Bỏ qua, phím xoá |
| Công tắc tắt | `#C7C7CC` | Mũi tên trang trí `#8E8E93` |

SwiftUI: khai báo trong `Assets.xcassets` làm Color Set, có biến thể Dark Mode ở bản sau.

## 2. Chữ · 7 cỡ

Font SF Pro (hệ thống). Số điện thoại luôn `monospacedDigit()` và tách 4-3-3: `0241 234 xxx`. Hỗ trợ Dynamic Type đến AX2, nút cao thêm chứ không cắt chữ.

| Cỡ / đậm | Dùng ở đâu |
|---|---|
| 48 / 800 | Giá, phần trăm tiến độ. 1 chỗ mỗi màn |
| 34 / 800 | Tiêu đề màn, căn trái (căn giữa ở màn kết quả) |
| 26 / 800 | Dãy số trong thẻ gợi ý |
| 22 / 600–700 | Chữ nút lớn (600), số trong dòng danh sách (700), tên ô lớn, tiêu đề thẻ trạng thái |
| 20 / 400–600 | Nội dung, nhãn công tắc, nút quay lại (500), chữ nút vừa và liên kết chữ (600). Nhỏ nhất cho nội dung chính |
| 17 / 400–600 | Chữ phụ, giải thích dưới số, tiêu đề mục (600 màu phụ), chữ nút nhỏ (600) |
| 15 / 600–700 | Chữ dưới tab, nhãn (huy hiệu), dòng phụ trong danh sách. Không có gì nhỏ hơn |

Bản Android (Roboto rộng hơn SF Pro, màn 384 dp) dùng bảng nhỏ hơn khoảng 15%: 40, 28, 22, 19 (nút lớn 18), 17, 15, 13. Chữ vẫn theo cỡ chữ hệ thống của máy.

## 3. Nút · đúng 3 cỡ

| Thành phần | Cao | Bo | Chữ | Quy tắc |
|---|---|---|---|---|
| Nút lớn | 60 | 16 | 22 / 600 | Rộng hết màn, ở đáy. Đúng 1 nút mỗi màn. Xanh dương; đỏ khi bắt buộc (Mở Cài đặt) |
| Nút vừa | 52 | 14 | 20 / 600 | Trong thẻ, luôn ở dòng riêng dưới chữ. Tối đa 2 cạnh nhau, tỉ lệ 2:1, khe 10. Màu theo nghĩa: xanh lá Chặn, xanh dương Cập nhật, xám Bỏ qua, đỏ nhạt Gỡ |
| Nút nhỏ | 44 | 12 | 17 / 600 | Trong dòng danh sách, đệm ngang 16. Đỏ nhạt chữ đỏ cho Bỏ chặn. Nút biểu tượng: tròn 44 nền xám |
| Liên kết chữ | 44 | – | 20 / 600 | Xanh, không gạch chân, dưới nút lớn cách 14 |
| Bộ chọn 2 ngả | 52 | 14 | 20 / 600 | Tối đa 2 lựa chọn; đang bật: nền trắng chữ xanh 700 |
| Phím số | 52 | 12 | 26 / 500 | Lưới 3 cột khe 8. Phím x nền xanh nhạt chữ xanh 700, phím xoá nền xám |
| Ô nhập số | 64 | 16 | 30 / 700 | Viền 2 px xanh khi nhập, xám `#C7C7CC` khi không. Đệm ngang 20 |
| Ô nhập chữ | 64 | 16 | 22 / 600 | Chỉ cho tên danh sách chia sẻ, luôn có sẵn giá trị. Viền như ô nhập số |
| Công tắc | 36 | 18 | – | Rộng 62, nút tròn 32. Bật xanh lá, tắt `#C7C7CC`. Luôn có nhãn 20 bên trái |
| Thanh tab | 90 | – | 15 / 600 | Đúng 3 tab, biểu tượng 30, luôn có chữ |

Vùng chạm tối thiểu 44, khe giữa hai vùng chạm tối thiểu 8.

## 4. Khoảng cách và bo góc

- Mọi số đo là bội của 4. Bộ khe: 4, 8, 10, 12, 14, 16, 20, 24, 32.
- Lề màn 20 (28 ở màn chào mừng, kết quả, mua).
- Đầu màn 64 đến tiêu đề; 56 khi có nút quay lại. Đáy 32 (44 khi không có thanh tab).
- Đệm trong thẻ 20. Dòng danh sách 14 dọc / 20 ngang, cao tối thiểu 72.
- Khe giữa các thẻ 16; trong thẻ 10 đến 14.
- Bo góc: thẻ 20, nút lớn 16, nút vừa 14, nút nhỏ và nhãn 12, ô nhập 16, biểu tượng tròn hoàn toàn.
- Không bóng đổ. Phân tách bằng màu nền và đường kẻ 1 px.

## 5. Thành phần khác

- Thẻ trạng thái: biểu tượng tròn 60 trên nền nhạt cùng tông, tiêu đề 22/700 mang màu nghĩa, dòng phụ 20 màu phụ. Thẻ cảnh báo thêm viền 2 px đỏ.
- Huy hiệu số bước: tròn 44, nền xanh nhạt, chữ 22/700 xanh. Trong thẻ chật: tròn 32, nền xám, chữ 17/700.
- Nhãn: 15/700, đệm 6×12, bo 12. Đỏ nhạt từ 3 lần gọi, cam ở 2 lần.
- Ô lớn trên trang chính: cao 104, bo 20, biểu tượng 40, tên 22/700, phụ 17, mũi tên 28. Ô ưu tiên nền xanh chữ trắng.
- Vòng tiến độ: 200, nét 16, nền `#E5E5EA`, phần xong xanh dương, phần trăm 48/800 ở giữa.
- Ô xem trước / ô giải thích: nền xanh nhạt `#E8F0FC`, bo 16, đệm 14×18, tiêu đề 20/600 xanh chính, nội dung 17 chữ phụ. Không màu chữ khác.
- Thẻ thông tin phụ (riêng tư, ghi chú): thẻ trắng bo 20, đệm 14×20, biểu tượng 24 + chữ 17 chữ phụ. Không để chữ trần ngoài thẻ.
- Biểu tượng: SF Symbols nét 2 đến 2.4, cỡ 20 (nút nhỏ, nhãn), 24 (dòng, nút quay lại), 30 (tab, bước, thẻ trạng thái), 40 (ô lớn). Không emoji.

## 6. Quy tắc cho người lớn tuổi

1. Mỗi màn trả lời đúng một câu hỏi và có đúng một nút lớn.
2. Không thao tác ẩn: không vuốt để xoá, không nhấn giữ, không chạm hai lần. Mọi việc có nút ghi chữ.
3. Vùng chạm tối thiểu 44, khe 8.
4. Nói trước điều sắp xảy ra: "Sẽ chặn 1.000 số", "Mất khoảng 1 phút".
5. Luôn có đường lui: nút quay lại ghi tên màn trước.
6. Việc nguy hiểm (bỏ chặn, mua) hỏi lại một lần bằng hộp thoại hệ thống.
7. Trạng thái dùng cả màu và chữ, không bao giờ chỉ đổi màu.
8. Không bước bắt buộc nào yêu cầu gõ chữ, chỉ gõ số; ô gõ chữ (tên danh sách chia sẻ) luôn có giá trị mặc định. Không đăng nhập.
9. Nút lớn viền xanh nền trắng chỉ dùng cho việc phụ nhưng quan trọng ở màn không có việc chính ("Chia sẻ danh sách của tôi").

## 7. Từ ngữ trong app

| Thuật ngữ kỹ thuật | Từ dùng trong app |
|---|---|
| regex, pattern, prefix | dãy số |
| wildcard | x (số bất kỳ) |
| block / unblock / delete | chặn / bỏ chặn |
| OCR | đọc số từ ảnh |
| spam, telesale | số làm phiền |
| Call Directory Extension | danh sách chặn của iPhone |
| reload extension | đưa số vào iPhone |
| paywall, in-app purchase | mua bản đầy đủ |
| restore purchase | Đã mua rồi? Khôi phục |
| settings, enable | Cài đặt, bật |

## 8. Danh sách màn hình

1. Chào mừng · 2. Trang chính · 3. Chặn số mới · 4. Hướng dẫn chụp màn hình · 5. Gợi ý chặn · 6. Danh sách chặn · 7. Cài đặt và bật chặn · 8. Mua một lần 130.000₫ · 9. Đang đưa số vào iPhone · 10. Đã chặn xong · 11. Danh sách cộng đồng · 12. Chia sẻ danh sách.

Luồng lần đầu: 1 → 2. Không có bước nhập danh sách chặn cũ (đã bỏ).

## 10. Dùng thử và mua

- Dùng thử 3 ngày, đủ mọi tính năng, không cần đăng nhập hay nhập thẻ.
- Ngày bắt đầu lưu ở iCloud Key-Value Store và Keychain để xoá app cài lại không được thêm 3 ngày. Không có iCloud thì chỉ dùng Keychain. Riêng khi hết dùng thử đã quá 30 ngày mà cài lại app thì được thử lại 3 ngày.
- Hết hạn: mở app hiện màn 8. Danh sách đã chặn vẫn hoạt động trong iPhone (extension vẫn giữ số). Không mua thì không thêm số mới, không đọc số từ ảnh, không nhận cập nhật cộng đồng.
- Mua một lần 130.000₫ là sản phẩm không tiêu hao (non-consumable) qua StoreKit 2, có nút Khôi phục. Dùng thử là logic của app, không phải introductory offer của Apple (Apple chỉ cho introductory offer với gói đăng ký).
- Trang chính và Cài đặt luôn hiện số ngày dùng thử còn lại (17/600 xanh).

## 11. Nhiều quốc gia và ngôn ngữ

- **Quốc gia** lấy theo vùng của iPhone (`Locale.current.region`) lần đầu mở, đổi được ở Cài đặt → Quốc gia và bằng nút quốc gia ngay trên màn Cộng đồng. Một quốc gia tại một thời điểm.
- Quốc gia quyết định: mã nước khi đưa số vào iPhone (Call Directory cần E.164, ví dụ 84xxxxxxxxx), độ dài số hợp lệ và cách tách nhóm khi hiển thị (Việt Nam 4-3-3, Mỹ 3-3-4), bộ dãy số gợi ý sẵn, và danh sách cộng đồng được tải. Dùng thư viện PhoneNumberKit để kiểm tra và định dạng số theo nước.
- Số người dùng gõ luôn là số nội địa, không có mã nước; app tự thêm mã nước khi nạp vào iPhone. Mẫu `x` vẫn là một chữ số bất kỳ ở mọi nước.
- **Cộng đồng theo quốc gia:** máy chủ lưu mỗi danh sách kèm mã nước; app chỉ gọi lấy danh sách của nước đang chọn. Gửi lên kèm mã nước của người gửi. Quản trị viên duyệt theo từng nước.
- **Ngôn ngữ:** mọi chữ qua String Catalog, có tiếng Việt và tiếng Anh ngay bản đầu, thêm ngôn ngữ khác sau. Ngôn ngữ theo iPhone, người dùng đổi riêng cho app trong Cài đặt của iOS. Nhãn nút khi dịch không dài hơn 1,3 lần bản gốc; vẫn phải một dòng ở cỡ chữ AX2.
- Tên app "chanso" giữ nguyên ở mọi ngôn ngữ. Giá hiện theo StoreKit (đồng tiền của từng cửa hàng), đặt bậc tương đương 130.000₫ cho các nước khác.
- Ngày, số đếm (1.000 / 1,000) định dạng theo locale của người dùng.

## 9. Danh sách cộng đồng (máy chủ)

- Máy chủ: `https://chanso.livyatan.buzz`. App chỉ gọi 3 việc: lấy danh sách đã duyệt, tải một danh sách, gửi danh sách của mình lên để duyệt.
- Gửi lên chỉ gồm các dãy số và số đang chặn cùng tên danh sách. Không gửi tên người dùng, số điện thoại, danh bạ hay định danh máy.
- Danh sách gửi lên ở trạng thái "chờ duyệt"; quản trị viên duyệt trên web rồi mới công khai. Trong app không có màn duyệt.
- Danh sách đã tải về tự cập nhật khi app mở (nếu được); thẻ luôn có nút nhỏ "Cập nhật" (xanh nhạt) để gọi bằng tay khi tự động không chạy, và nút nhỏ "Gỡ" (đỏ nhạt). Dòng phụ ghi bản đang có trên máy và có bản mới hay không.
- Không hiện tên miền máy chủ trong giao diện.
