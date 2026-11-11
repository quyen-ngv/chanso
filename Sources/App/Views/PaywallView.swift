import SwiftUI

struct PaywallView: View {
    @EnvironmentObject private var storeKit: StoreService
    @EnvironmentObject private var trial: TrialManager
    @EnvironmentObject private var router: Router
    @Environment(\.dismiss) private var dismiss
    @Environment(\.purchase) private var purchaseAction

    var canClose: Bool

    var body: some View {
        Group {
            if storeKit.justPurchased, let receipt = storeKit.receipt {
                receiptView(receipt)
            } else {
                paywall
            }
        }
        .interactiveDismissDisabled(!canClose || storeKit.justPurchased)
    }

    /// Mua xong: cảm ơn và biên nhận giao dịch (Guideline 2.1(b): người mua phải thấy xác nhận thanh toán).
    private func receiptView(_ r: StoreService.Receipt) -> some View {
        ScreenScaffold(padding: CSSpacing.wideScreenPadding, background: .csCard) {
            VStack(spacing: 14) {
                Image(systemName: "checkmark").font(.system(size: 50, weight: .bold)).foregroundStyle(Color.csGreen)
                    .frame(width: 104, height: 104).background(Color.csGreenTint).clipShape(Circle())
                Text("Mua thành công").font(CSFont.title).foregroundStyle(Color.csGreen).multilineTextAlignment(.center)
                Text("Cảm ơn bạn. Chanso bản đầy đủ đã mở khoá, chặn số không giới hạn.")
                    .font(CSFont.body).foregroundStyle(Color.csTextSecondary).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 40)

            VStack(spacing: 0) {
                receiptRow("Sản phẩm", r.productName)
                Divider().overlay(Color.csLine)
                receiptRow("Số tiền", r.price)
                Divider().overlay(Color.csLine)
                receiptRow("Ngày mua", r.date.formatted(date: .abbreviated, time: .shortened))
                Divider().overlay(Color.csLine)
                receiptRow("Mã giao dịch", String(r.transactionID))
            }
            .background(Color.csBackground)
            .clipShape(RoundedRectangle(cornerRadius: 16))

            Text("Apple cũng gửi hoá đơn tới email tài khoản Apple của bạn.")
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)
        } footer: {
            Button("Xong") {
                storeKit.justPurchased = false
                router.showPaywall = false
                dismiss()
            }
            .buttonStyle(LargeButtonStyle())
        }
    }

    private func receiptRow(_ title: LocalizedStringKey, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(title).font(CSFont.body).foregroundStyle(Color.csTextSecondary)
            Spacer(minLength: 8)
            Text(value).font(CSFont.bodySemibold).multilineTextAlignment(.trailing).monospacedDigit()
        }
        .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
        .accessibilityElement(children: .combine)
    }

    private var paywall: some View {
        ScreenScaffold(padding: CSSpacing.wideScreenPadding, background: .csCard) {
            HStack {
                Spacer()
                if canClose {
                    Button { dismiss() } label: {
                        Image(systemName: "xmark").font(.system(size: 20, weight: .semibold)).foregroundStyle(Color.csText)
                            .frame(width: 44, height: 44).background(Color.csBackground).clipShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text("Đóng"))
                }
            }
            .frame(height: 44)

            VStack(spacing: 14) {
                Image(systemName: "checkmark.shield.fill").font(.system(size: 50, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 88, height: 88).background(Color.csBlue).clipShape(RoundedRectangle(cornerRadius: 22))
                Text(trial.isActive ? "Chặn không giới hạn" : "Hết 3 ngày dùng thử")
                    .font(CSFont.title).multilineTextAlignment(.center)
                Text(storeKit.displayPrice).font(CSFont.display).foregroundStyle(Color.csBlue).monospacedDigit()
                Text("Trả một lần, dùng mãi.\nKhông thu phí hằng tháng.")
                    .font(CSFont.body).foregroundStyle(Color.csTextSecondary).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 18) {
                benefit("Chặn tới 100 triệu số làm phiền")
                benefit("Tìm số làm phiền từ ảnh không giới hạn")
                benefit("Dùng trên mọi iPhone cùng tài khoản Apple")
                benefit("Không quảng cáo, không gửi dữ liệu đi đâu")
            }
            .padding(.top, 12)

            Text(trial.isActive ? "Hết dùng thử mà chưa mua thì chặn số sẽ tạm ngưng. Danh sách của bạn vẫn được giữ." : "Chặn số đang tạm ngưng. Mua để bật lại ngay, danh sách của bạn vẫn được giữ.")
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)
                .padding(12).background(Color.csBackground).clipShape(RoundedRectangle(cornerRadius: 14))

            if let error = storeKit.lastError {
                Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed).frame(maxWidth: .infinity)
            }
        } footer: {
            Button { Task { await storeKit.purchase(using: purchaseAction) } } label: {
                if storeKit.busyAction == .purchase {
                    ProgressView().tint(.white)
                } else {
                    Text("Mua · \(storeKit.displayPrice)")
                }
            }
                .buttonStyle(LargeButtonStyle())
                .disabled(storeKit.isBusy)
            // Apple bắt buộc có nút khôi phục (Guideline 3.1.1). Trong 3 ngày dùng thử đã có ở Cài đặt;
            // hết dùng thử thì màn này khoá app, không vào được Cài đặt nên phải hiện ở đây.
            if !trial.isActive {
                Button { Task { await storeKit.restore() } } label: {
                    HStack(spacing: 8) {
                        if storeKit.busyAction == .restore { ProgressView().tint(.csBlue) }
                        Text("Đã mua? Khôi phục")
                    }
                }
                    .buttonStyle(TextLinkStyle())
                    .disabled(storeKit.isBusy)
            }
        }
        .onChange(of: storeKit.isPurchased) { _, purchased in
            // Khôi phục (hoặc mua ở máy khác) thì đóng luôn; mua ngay tại đây thì ở lại màn biên nhận.
            if purchased, !storeKit.justPurchased { router.showPaywall = false; dismiss() }
        }
    }

    private func benefit(_ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "checkmark").font(.system(size: 24, weight: .bold)).foregroundStyle(Color.csGreen).frame(width: 30)
            Text(text).font(CSFont.body)
        }
    }
}
