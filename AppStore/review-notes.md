# Ghi chú cho App Review (dán vào mục "Notes" khi nộp)

## Notes for the reviewer (English)

Chanso is a call-blocking app built on the CallKit Call Directory extension.

How to test:
1. Launch the app and tap "Try free for 3 days". No account or sign-in is needed.
2. Turn the extension on: Settings → Phone → Call Blocking & Identification → enable "Chanso". The app's Settings tab shows the status and a button that opens this screen.
3. Home → "Block numbers" → choose "Pattern", type 0241234xxx on the in-app keypad and tap "Block this pattern". The app writes the expanded numbers to the shared App Group file and asks iOS to reload the extension in batches; a progress ring shows the progress, then "All blocked".
4. "Find nuisance numbers" lets the user pick screenshots of the Phone app's Recents list. Text is recognized on device with the Vision framework; nothing is uploaded. The app suggests numbers that called 2+ times or share a prefix.
5. "Community lists" downloads reviewed pattern lists from https://chanso.livyatan.buzz/api/v1 (only the country code is sent). "Share my list" submits the user's patterns for moderation; no personal data is included.

In-app purchase: one non-consumable product "buzz.livyatan.chanso.full" unlocks the app after the 3-day trial. The trial is implemented in the app (start date kept in Keychain and iCloud Key-Value Store), not as an introductory offer. Purchases are restored automatically on launch via StoreKit 2 current entitlements.

Privacy: the app has no accounts, no analytics, no ads. The only network calls are to the community-list server above.

## In-App Purchase (tạo trong App Store Connect → Monetization → In-App Purchases)

- Loại: Non-Consumable
- Reference name: Chanso Full
- Product ID: buzz.livyatan.chanso.full
- Giá: bậc 4,99 USD (Việt Nam hiện tương đương 130.000₫ tuỳ bảng giá Apple)
- Tên hiển thị (vi): Chanso bản đầy đủ · Mô tả: Chặn không giới hạn, trả một lần
- Display name (en): Chanso Full · Description: Unlimited blocking, one-time purchase
- Ảnh chụp cho review IAP: dùng screenshots/store/vi/12-paywall.png

## App Privacy (mục "App Privacy")

- Data not collected: chọn "No, we do not collect data from this app" nếu máy chủ cộng đồng không ghi địa chỉ IP vào nhật ký; nếu có ghi IP trong log máy chủ thì khai "Other diagnostic data, not linked to the user, not used for tracking".

## Ảnh chụp

- iPhone 6,9": thư mục screenshots/store/vi (tiếng Việt) và screenshots/store/en (tiếng Anh), 12 ảnh mỗi bộ, 1320×2868.

## Thông tin khác

- Tuổi: 4+
- Bản quyền: © 2026 Dat Nguyen Quang
- Export compliance: không dùng mã hoá riêng (ITSAppUsesNonExemptEncryption = false đã có trong Info.plist)
