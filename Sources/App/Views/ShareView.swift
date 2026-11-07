import SwiftUI

struct ShareView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var name = ""
    @State private var isSending = false
    @State private var error: String?
    @State private var sent = false

    private var country: Country { store.country }
    private var patterns: [BlockPattern] { store.patterns }
    private var singles: [BlockPattern] { store.singleNumbers }

    var body: some View {
        ScreenScaffold {
            BackLink(title: String(localized: "Cộng đồng")) { router.pop() }
            ScreenTitle(text: String(localized: "Chia sẻ danh sách"))

            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 16) {
                    StatusIcon(systemName: "square.and.arrow.up", color: .csBlue, tint: .csBlueTint)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(patterns.count) dãy số và \(singles.count) số").font(CSFont.subheading)
                        Text("Sẽ gửi lên để người khác dùng").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                    }
                }
                Text(summaryLine).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).monospacedDigit().lineLimit(2)
            }
            .csCard()

            Text("Tên danh sách ") .font(CSFont.body) + Text("(không bắt buộc)").font(CSFont.body).foregroundStyle(Color.csTextSecondary)

            TextField(defaultName, text: $name)
                .font(CSFont.subheading)
                .padding(.horizontal, 20)
                .frame(height: 64)
                .background(Color.csCard)
                .overlay(RoundedRectangle(cornerRadius: CSRadius.input).stroke(Color.csSwitchOff, lineWidth: 2))
                .clipShape(RoundedRectangle(cornerRadius: CSRadius.input))
                .submitLabel(.done)

            VStack(alignment: .leading, spacing: 4) {
                Text("Có người xem trước khi đăng").font(CSFont.bodySemibold).foregroundStyle(Color.csBlue)
                Text("Quản trị viên duyệt trong khoảng 1 ngày rồi mới hiện cho mọi người.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }
            .csHintBox()

            HStack(spacing: 14) {
                Image(systemName: "lock.fill").font(.system(size: 22)).foregroundStyle(Color.csGreen).frame(width: 24)
                Text("Chỉ gửi các số bạn đang chặn. Không gửi tên, số điện thoại hay danh bạ của bạn.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }
            .csCard(padding: 14)

            if let error {
                Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
            }
        } footer: {
            Button(isSending ? "Đang gửi…" : "Gửi lên để duyệt") { Task { await send() } }
                .buttonStyle(LargeButtonStyle())
                .disabled(isSending || store.data.patterns.isEmpty)
                .opacity(store.data.patterns.isEmpty ? 0.5 : 1)
        }
        .alert("Đã gửi", isPresented: $sent) {
            Button("Xong") { router.pop() }
        } message: {
            Text("Cảm ơn bạn. Danh sách sẽ hiện cho mọi người sau khi được duyệt.")
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var defaultName: String {
        String(localized: "Số làm phiền · \(Date().formatted(.dateTime.day().month()))")
    }

    private var summaryLine: String {
        let shown = (patterns + singles).prefix(4).map(\.display)
        let rest = store.data.patterns.count - shown.count
        var s = shown.joined(separator: " · ")
        if rest > 0 { s += String(localized: " và \(rest) mục khác") }
        return s
    }

    private func send() async {
        isSending = true
        error = nil
        defer { isSending = false }
        let submission = CommunitySubmission(
            name: name.trimmingCharacters(in: .whitespaces).isEmpty ? defaultName : name,
            countryCode: country.code,
            patterns: store.data.patterns.map(\.raw),
            appVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
        )
        do {
            try await CommunityAPI.shared.submit(submission)
            sent = true
        } catch {
            self.error = error.localizedDescription
        }
    }
}
