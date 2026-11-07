import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var callDirectory: CallDirectoryService
    @EnvironmentObject private var trial: TrialManager
    @EnvironmentObject private var storeKit: StoreService
    @EnvironmentObject private var router: Router

    var body: some View {
        TabScreen {
            ScreenTitle(text: String(localized: "Trang chính"))

            statusCard

            Button { router.push(.scanGuide) } label: {
                tile(icon: "photo.on.rectangle", title: "Tìm số làm phiền", subtitle: "Từ ảnh chụp màn hình cuộc gọi", primary: true)
            }
            .buttonStyle(.plain)

            Button { router.push(.addBlock) } label: {
                tile(icon: "phone.down.fill", title: "Chặn một số", subtitle: "Nhập số hoặc dãy số", primary: false)
            }
            .buttonStyle(.plain)

            Button { router.push(.community) } label: {
                HStack(spacing: 18) {
                    Image(systemName: "person.2.fill").font(.system(size: 34)).foregroundStyle(Color.csBlue).frame(width: 40)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Danh sách cộng đồng").font(CSFont.subheading).foregroundStyle(Color.csText).lineLimit(1).minimumScaleFactor(0.8)
                        Text("Tải về dùng ngay").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    }
                    Spacer(minLength: 8)
                    ChevronIcon()
                }
                .csCard(padding: 16)
            }
            .buttonStyle(.plain)

            if store.isDirty {
                dirtyBanner
            }

            if let latest = store.data.patterns.first {
                VStack(alignment: .leading, spacing: 10) {
                    SectionHeader(text: String(localized: "Mới chặn gần đây"))
                    HStack {
                        Text(latest.display).font(CSFont.subheading).monospacedDigit()
                        Spacer()
                        Text(latest.isPattern ? "Dãy số" : "Một số").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    }
                    .csCard(padding: 16)
                }
            }
        }
        .task { await callDirectory.refreshStatus() }
    }

    private var statusCard: some View {
        let enabled = callDirectory.status == .enabled
        return VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 16) {
                StatusIcon(systemName: enabled ? "checkmark.shield.fill" : "exclamationmark.circle.fill",
                           color: enabled ? .csGreen : .csRed,
                           tint: enabled ? .csGreenTint : .csRedTint)
                VStack(alignment: .leading, spacing: 4) {
                    Text(enabled ? "Đang bảo vệ" : "Chưa bật chặn cuộc gọi")
                        .font(CSFont.size(24, .bold))
                        .foregroundStyle(enabled ? Color.csGreen : Color.csRed)
                        .lineLimit(1).minimumScaleFactor(0.8)
                    Text("Đã chặn \(store.patterns.count) dãy số và \(store.singleNumbers.count) số")
                        .font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                    if !enabled {
                        Button("Bật trong Cài đặt") { router.go(to: .settings) }
                            .buttonStyle(TextLinkStyle())
                    } else if !storeKit.isPurchased {
                        Button("Còn \(trial.daysLeft) ngày dùng thử · Mua \(storeKit.displayPrice)") { router.showPaywall = true }
                            .buttonStyle(TextLinkStyle())
                            .font(CSFont.secondarySemibold)
                    }
                }
            }
        }
        .csCard(border: enabled ? nil : .csRed)
    }

    private var dirtyBanner: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Có thay đổi chưa đưa vào iPhone").font(CSFont.bodySemibold).foregroundStyle(Color.csBlue)
            Button("Đưa vào iPhone ngay") {
                router.push(.reload(ReloadJob(summary: String(localized: "Danh sách chặn mới nhất"))))
            }
            .buttonStyle(MediumButtonStyle(tone: .blue))
        }
        .csHintBox()
    }

    private func tile(icon: String, title: LocalizedStringKey, subtitle: LocalizedStringKey, primary: Bool) -> some View {
        HStack(spacing: 18) {
            Image(systemName: icon).font(.system(size: 34)).foregroundStyle(primary ? .white : Color.csBlue).frame(width: 40)
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(CSFont.subheading).foregroundStyle(primary ? .white : Color.csText).lineLimit(1).minimumScaleFactor(0.8)
                Text(subtitle).font(CSFont.secondary).foregroundStyle(primary ? Color.white.opacity(0.92) : Color.csTextSecondary)
            }
            Spacer(minLength: 8)
            Image(systemName: "chevron.right").font(.system(size: 22, weight: .semibold))
                .foregroundStyle(primary ? .white : Color.csChevron)
        }
        .padding(EdgeInsets(top: 22, leading: 20, bottom: 22, trailing: 20))
        .frame(maxWidth: .infinity, minHeight: 104, alignment: .leading)
        .background(primary ? Color.csBlue : Color.csCard)
        .clipShape(RoundedRectangle(cornerRadius: CSRadius.card))
    }
}
