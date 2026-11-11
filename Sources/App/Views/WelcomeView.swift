import SwiftUI

struct WelcomeView: View {
    @EnvironmentObject private var settings: AppSettings
    @EnvironmentObject private var storeKit: StoreService

    var body: some View {
        ScreenScaffold(padding: CSSpacing.wideScreenPadding, background: .csCard) {
            VStack(spacing: 18) {
                Image(systemName: "checkmark.shield.fill")
                    .font(.system(size: 60, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(width: 104, height: 104)
                    .background(Color.csBlue)
                    .clipShape(RoundedRectangle(cornerRadius: 26))
                Text("Chanso").font(CSFont.size(40, .heavy)).foregroundStyle(Color.csText)
                Text("Chặn cuộc gọi làm phiền").font(CSFont.size(22, .medium)).foregroundStyle(Color.csTextSecondary)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 48)

            VStack(alignment: .leading, spacing: 22) {
                step(1, "Nhập số hoặc dãy số bạn muốn chặn.")
                step(2, "Chụp màn hình danh sách cuộc gọi, app tự tìm số gọi lặp lại cho bạn.")
                step(3, "Bật Chanso trong Cài đặt của iPhone một lần duy nhất.")
            }
            .padding(.top, 40)
        } footer: {
            // Ảnh chụp cho App Store không được nhắc giá hay "miễn phí" (Guideline 2.3.7), nên chế độ demo ẩn đi.
            Button(Demo.isEnabled ? "Bắt đầu" : "Dùng thử 3 ngày miễn phí") { settings.hasOnboarded = true }
                .buttonStyle(LargeButtonStyle())
            if !Demo.isEnabled {
                Text("Đủ mọi tính năng trong 3 ngày. Sau đó mua một lần \(storeKit.displayPrice), không thu phí hằng tháng.")
                    .font(CSFont.secondary)
                    .foregroundStyle(Color.csTextSecondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func step(_ n: Int, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 16) {
            StepBadge(number: n)
            Text(text).font(CSFont.body).foregroundStyle(Color.csText).padding(.top, 6)
        }
    }
}
