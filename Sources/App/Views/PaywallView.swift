import SwiftUI

struct PaywallView: View {
    @EnvironmentObject private var storeKit: StoreService
    @EnvironmentObject private var trial: TrialManager
    @EnvironmentObject private var router: Router
    @Environment(\.dismiss) private var dismiss

    var canClose: Bool

    var body: some View {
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
                benefit("Chặn tới 10 triệu số làm phiền")
                benefit("Tìm số làm phiền từ ảnh không giới hạn")
                benefit("Dùng trên mọi iPhone cùng tài khoản Apple")
                benefit("Không quảng cáo, không gửi dữ liệu đi đâu")
            }
            .padding(.top, 12)

            Text("Các số đã chặn vẫn được giữ nguyên.")
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)
                .padding(12).background(Color.csBackground).clipShape(RoundedRectangle(cornerRadius: 14))

            if let error = storeKit.lastError, !storeKit.isLoadingProduct {
                VStack(spacing: 6) {
                    Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
                    if let at = storeKit.lastAttempt {
                        Text("Lần thử: \(at.formatted(date: .omitted, time: .standard)) · Cửa hàng: \(storeKit.storefront ?? "?")")
                            .font(CSFont.small).foregroundStyle(Color.csTextSecondary).monospacedDigit()
                    }
                }
                .frame(maxWidth: .infinity)
            }
        } footer: {
            Button {
                Task { if storeKit.product == nil { await storeKit.load() } else { await storeKit.purchase() } }
            } label: {
                HStack(spacing: 12) {
                    if storeKit.isLoadingProduct || storeKit.isBusy { ProgressView().tint(.white) }
                    Text(storeKit.isLoadingProduct ? "Đang kết nối App Store…"
                         : storeKit.product == nil ? "Thử kết nối lại App Store"
                         : "Mua · \(storeKit.displayPrice)")
                }
            }
            .buttonStyle(LargeButtonStyle())
            .disabled(storeKit.isBusy || storeKit.isLoadingProduct)
        }
        .onChange(of: storeKit.isPurchased) { _, purchased in
            if purchased { router.showPaywall = false; dismiss() }
        }
        .interactiveDismissDisabled(!canClose)
    }

    private func benefit(_ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "checkmark").font(.system(size: 24, weight: .bold)).foregroundStyle(Color.csGreen).frame(width: 30)
            Text(text).font(CSFont.body)
        }
    }
}
