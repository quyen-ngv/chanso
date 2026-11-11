import SwiftUI

/// Lời mời bật thông báo, hiện một lần ở màn "Đã chặn xong" (lúc người dùng vừa thấy app có ích) trước hộp thoại của iOS.
/// Nói rõ từng loại thông báo; nhắc mua là một ô chọn riêng để người dùng tự đồng ý (Guideline 4.5.4).
struct NotificationInvite: View {
    @ObservedObject private var push = PushService.shared
    @EnvironmentObject private var storeKit: StoreService
    @State private var busy = false

    var body: some View {
        if push.status == .notDetermined, !push.inviteHandled {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) {
                    Image(systemName: "bell.badge.fill").font(.system(size: 22, weight: .semibold)).foregroundStyle(Color.csBlue)
                    Text("Bật thông báo").font(CSFont.bodySemibold)
                }
                Text(storeKit.isPurchased
                     ? "Báo khi danh sách bạn chia sẻ được duyệt, khi có danh sách cộng đồng mới và khi danh sách bạn dùng có số mới."
                     : "Báo khi danh sách bạn chia sẻ được duyệt, khi có danh sách cộng đồng mới, khi danh sách bạn dùng có số mới, và nhắc trước khi hết dùng thử.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    .fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 12) {
                    Button("Để sau") { push.inviteHandled = true }
                        .buttonStyle(MediumButtonStyle(tone: .blueTint))
                    Button(busy ? "Đang bật…" : "Bật") {
                        busy = true
                        Task {
                            await push.enable(reminders: !storeKit.isPurchased)
                            busy = false
                        }
                    }
                    .buttonStyle(MediumButtonStyle(tone: .blue))
                    .disabled(busy)
                }
            }
            .padding(16)
            .background(Color.csBackground)
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.card))
        }
    }
}

/// Mục "Thông báo" trong Cài đặt: một công tắc cho mọi loại (kể cả nhắc mua khi chưa mua, ghi rõ ở dòng mô tả
/// để người dùng tự đồng ý theo Guideline 4.5.4). iOS đang chặn thông báo thì công tắc mở Cài đặt của iPhone.
struct NotificationSettingsCard: View {
    @ObservedObject private var push = PushService.shared
    @EnvironmentObject private var storeKit: StoreService

    private var isOn: Binding<Bool> {
        Binding(
            get: { push.isAuthorized && push.prefs.anyOn },
            set: { on in
                if on, !push.isAuthorized {
                    if push.status == .denied {
                        if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
                    } else {
                        Task { await push.enable(reminders: !storeKit.isPurchased) }
                    }
                } else {
                    push.prefs = on ? .allOn(reminders: !storeKit.isPurchased) : .allOff
                }
            })
    }

    var body: some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Thông báo").font(CSFont.bodySemibold)
                Text(push.status == .denied
                     ? "Đang tắt trong Cài đặt của iPhone."
                     : storeKit.isPurchased
                        ? "Danh sách được duyệt, danh sách cộng đồng mới và có số mới."
                        : "Danh sách được duyệt, có danh sách hay số mới, và nhắc trước khi hết dùng thử.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .tint(.csBlue)
        .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
        .csCard(padding: 0)
        .task { await push.refreshStatus() }
    }
}
