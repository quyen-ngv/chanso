import SwiftUI

/// Màn 9 và 10: đang đưa số vào iPhone, rồi đã chặn xong (hoặc lỗi).
struct ReloadView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var callDirectory: CallDirectoryService
    @EnvironmentObject private var router: Router
    @EnvironmentObject private var storeKit: StoreService
    @EnvironmentObject private var trial: TrialManager

    var job: ReloadJob

    enum Phase { case saving, loading, done, failed(String) }
    @State private var phase: Phase = .saving
    @State private var total = 0

    var body: some View {
        Group {
            switch phase {
            case .saving, .loading: loading
            case .done: done
            case .failed(let message): failed(message)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .navigationBarBackButtonHidden(true)
        .task { await run() }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }

    // MARK: Đang nạp

    private var fraction: Double {
        switch phase {
        case .saving: return 0.05
        case .loading: return max(0.08, callDirectory.progress?.fraction ?? 0.08)
        case .done: return 1
        case .failed: return 0
        }
    }

    private var loading: some View {
        ScreenScaffold(padding: CSSpacing.wideScreenPadding, background: .csCard) {
            Spacer(minLength: 40)
            ProgressRing(fraction: fraction).frame(width: 200, height: 200).frame(maxWidth: .infinity)
            Text("Đang đưa số vào iPhone").font(CSFont.title).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.top, 20)
            Text(countText).font(CSFont.body).foregroundStyle(Color.csTextSecondary).monospacedDigit()
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 14) {
                row(done: true, active: false, "Đã lưu vào app")
                row(done: false, active: true, "Đang đưa vào danh sách chặn của iPhone")
                row(done: false, active: false, "Bắt đầu chặn cuộc gọi")
            }
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.csBackground)
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.card))
            .padding(.top, 16)
        } footer: {
            VStack(alignment: .leading, spacing: 4) {
                Text("Đừng thoát app cho đến khi xong").font(CSFont.bodySemibold).foregroundStyle(Color.csBlue)
                Text("Mất khoảng 1 phút với danh sách lớn. Màn hình sẽ không tự tắt trong lúc này.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }
            .csHintBox()
        }
    }

    private var countText: String {
        if case .saving = phase { return L("Đang chuẩn bị danh sách…") }
        let added = callDirectory.progress?.added ?? 0
        return L("Đã nạp \(added.formatted()) trong \(total.formatted()) số")
    }

    private func row(done: Bool, active: Bool, _ text: LocalizedStringKey) -> some View {
        HStack(spacing: 14) {
            Image(systemName: done ? "checkmark" : active ? "clock" : "circle")
                .font(.system(size: 24, weight: .semibold))
                .foregroundStyle(done ? Color.csGreen : active ? Color.csBlue : Color.csChevron)
                .frame(width: 30)
            Text(text).font(active ? CSFont.bodySemibold : CSFont.body)
                .foregroundStyle(active ? Color.csBlue : done ? Color.csText : Color.csTextSecondary)
        }
    }

    // MARK: Xong

    private var done: some View {
        ScreenScaffold(padding: CSSpacing.wideScreenPadding, background: .csCard) {
            Spacer(minLength: 40)
            Image(systemName: "checkmark").font(.system(size: 80, weight: .bold)).foregroundStyle(Color.csGreen)
                .frame(width: 160, height: 160).background(Color.csGreenTint).clipShape(Circle())
                .frame(maxWidth: .infinity)
            Text(job.isRemoval ? "Đã cập nhật xong" : "Đã chặn xong").font(CSFont.title).foregroundStyle(Color.csGreen)
                .frame(maxWidth: .infinity).padding(.top, 20)
            Text(job.isRemoval ? "Đã bỏ chặn \(job.summary). Danh sách trong iPhone đã được cập nhật." : "\(job.summary) đã vào danh sách chặn của iPhone.").font(CSFont.body)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)
            Text(job.isRemoval ? "Các số đó gọi đến sẽ đổ chuông trở lại." : "Từ giờ các số này gọi đến sẽ không đổ chuông.").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)
            HStack {
                Text("Tổng số đang chặn").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                Spacer()
                Text("\(total.formatted()) số").font(CSFont.subheading).monospacedDigit()
            }
            .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
            .background(Color.csBackground).clipShape(RoundedRectangle(cornerRadius: CSRadius.card))
            .padding(.top, 16)
        } footer: {
            Button("Về trang chính") { router.go(to: .home) }.buttonStyle(LargeButtonStyle())
            Button("Xem danh sách chặn") { router.go(to: .list) }.buttonStyle(TextLinkStyle())
        }
    }

    // MARK: Lỗi

    private func failed(_ message: String) -> some View {
        ScreenScaffold {
            ScreenTitle(text: L("Chưa đưa được vào iPhone")).padding(.top, 36)
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 14) {
                    StatusIcon(systemName: "exclamationmark.circle.fill", color: .csRed, tint: .csRedTint)
                    Text("Danh sách đã lưu trong app, chỉ chưa vào iPhone.").font(CSFont.body)
                }
                Text(message).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                Button("Mở Cài đặt") { callDirectory.openSettings() }.buttonStyle(MediumButtonStyle(tone: .red))
            }
            .csCard(border: .csRed)
            VStack(alignment: .leading, spacing: 8) {
                step(1, "Vào **Cài đặt** → **Điện thoại**")
                step(2, "Chọn **Chặn cuộc gọi & Nhận dạng**")
                step(3, "Gạt công tắc **Chanso** sang màu xanh, rồi quay lại đây bấm Thử lại")
            }
            .csCard()
        } footer: {
            Button("Thử lại") { Task { await run() } }.buttonStyle(LargeButtonStyle())
            Button("Để sau") { router.popToRoot() }.buttonStyle(TextLinkStyle())
        }
    }

    private func step(_ n: Int, _ text: LocalizedStringKey) -> some View {
        HStack(spacing: 12) {
            StepBadge(number: n, compact: true)
            Text(text).font(CSFont.body)
        }
    }

    // MARK: Chạy

    private func run() async {
        phase = .saving
        do {
            total = Demo.isEnabled ? store.totalCount : try await store.writeNumberFile()
        } catch {
            phase = .failed(error.localizedDescription)
            return
        }
        phase = .loading
        do {
            try await callDirectory.reload(expectedTotal: total)
            store.markReloaded(count: total)
            phase = .done
            // Lần chặn đầu trong lúc dùng thử: xin quyền thông báo để báo trước khi hết hạn (BlockingGate lớp 3).
            if !storeKit.isPurchased, trial.isActive, !Demo.isEnabled {
                await BlockingGate.scheduleTrialNotifications(trialEnd: trial.endDate, askPermission: true)
            }
        } catch {
            phase = .failed(error.localizedDescription)
        }
    }
}

/// Vòng tiến độ 200, nét 16, phần trăm 48/800 ở giữa.
struct ProgressRing: View {
    var fraction: Double

    var body: some View {
        ZStack {
            Circle().stroke(Color.csLine, lineWidth: 16)
            Circle().trim(from: 0, to: fraction)
                .stroke(Color.csBlue, style: StrokeStyle(lineWidth: 16, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.easeInOut(duration: 0.3), value: fraction)
            Text("\(Int(fraction * 100))%").font(CSFont.display).foregroundStyle(Color.csBlue).monospacedDigit()
        }
        .accessibilityElement()
        .accessibilityLabel(Text("Tiến độ nạp số"))
        .accessibilityValue(Text("\(Int(fraction * 100)) phần trăm"))
    }
}
