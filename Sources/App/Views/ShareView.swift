import SwiftUI

struct ShareView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var name = ""
    @State private var isSending = false
    @State private var error: String?
    @State private var sent = false
    /// Các mục được chọn để gửi; mặc định chọn hết khi mở màn.
    @State private var selected: Set<UUID> = []
    @State private var didInit = false
    /// Nhóm của danh sách; bắt buộc chọn ít nhất 1 để người khác lọc theo nhóm.
    @State private var tags: Set<CommunityTag> = []

    private var country: Country { store.country }
    private var patterns: [BlockPattern] { store.patterns }
    private var singles: [BlockPattern] { store.singleNumbers }
    private var items: [BlockPattern] { patterns + singles }
    private var chosen: [BlockPattern] { items.filter { selected.contains($0.id) } }
    private var allSelected: Bool { !items.isEmpty && selected.count == items.count }
    /// Tên đã bỏ khoảng trắng thừa; bắt buộc có để quản trị viên xếp danh sách vào đúng nhóm.
    private var trimmedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canSend: Bool { !chosen.isEmpty && !trimmedName.isEmpty && !tags.isEmpty }
    /// Cùng giới hạn MAX_NAME của máy chủ (server/src/api.js).
    private static let maxNameLength = 80

    var body: some View {
        ScreenScaffold {
            BackLink(title: L("Cộng đồng")) { router.pop() }
            ScreenTitle(text: L("Chia sẻ danh sách"))

            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 16) {
                    StatusIcon(systemName: "square.and.arrow.up", color: .csBlue, tint: .csBlueTint)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(chosen.filter(\.isPattern).count) dãy số và \(chosen.filter { !$0.isPattern }.count) số").font(CSFont.subheading)
                        Text("Sẽ gửi lên để người khác dùng").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                    }
                }
            }
            .csCard()

            if !items.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        SectionHeader(text: L("Chọn mục muốn chia sẻ"))
                        Spacer()
                        Button(allSelected ? "Bỏ chọn tất cả" : "Chọn tất cả") {
                            selected = allSelected ? [] : Set(items.map(\.id))
                        }
                        .buttonStyle(TextLinkStyle())
                    }
                    VStack(spacing: 0) {
                        ForEach(items) { p in
                            let on = selected.contains(p.id)
                            Button {
                                if on { selected.remove(p.id) } else { selected.insert(p.id) }
                            } label: {
                                HStack(spacing: 14) {
                                    Image(systemName: on ? "checkmark.circle.fill" : "circle")
                                        .font(.system(size: 28, weight: .regular))
                                        .foregroundStyle(on ? Color.csBlue : Color.csSwitchOff)
                                        .frame(width: 30)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(p.display).font(CSFont.subheading).foregroundStyle(Color.csText).monospacedDigit().lineLimit(1)
                                        if p.isPattern {
                                            Text("\(p.expandedCount.formatted()) số").font(CSFont.small).foregroundStyle(Color.csTextSecondary)
                                        }
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
                                .frame(minHeight: 64)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(on ? .isSelected : [])
                            if p.id != items.last?.id { Divider().overlay(Color.csLine) }
                        }
                    }
                    .csCard(padding: 0)
                }
            }

            VStack(alignment: .leading, spacing: 4) {
                Text("Tên danh sách").font(CSFont.body)
                Text("Đặt tên theo loại cuộc gọi để mọi người dễ tìm, ví dụ Bảo hiểm, Bất động sản.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }

            TextField(L("Ví dụ: Bảo hiểm"), text: $name)
                .font(CSFont.subheading)
                .padding(.horizontal, 20)
                .frame(height: 64)
                .background(Color.csCard)
                .overlay(RoundedRectangle(cornerRadius: CSRadius.input).stroke(Color.csSwitchOff, lineWidth: 2))
                .clipShape(RoundedRectangle(cornerRadius: CSRadius.input))
                .submitLabel(.done)
                .onChange(of: name) { _, new in
                    if new.count > Self.maxNameLength { name = String(new.prefix(Self.maxNameLength)) }
                }

            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Nhóm cuộc gọi").font(CSFont.body)
                    Text("Chọn ít nhất 1 nhóm, chọn được nhiều nhóm.")
                        .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                }
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(CommunityTag.allCases) { tag in
                        TagChip(title: tag.label, symbol: tag.symbol, isOn: tags.contains(tag)) {
                            if tags.contains(tag) { tags.remove(tag) } else { tags.insert(tag) }
                        }
                    }
                }
            }

            VStack(alignment: .leading, spacing: 4) {
                Text("Có người xem trước khi đăng").font(CSFont.bodySemibold).foregroundStyle(Color.csBlue)
                Text("Quản trị viên duyệt trong khoảng 1 ngày rồi mới hiện cho mọi người.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }
            .csHintBox()

            HStack(spacing: 14) {
                Image(systemName: "lock.fill").font(.system(size: 22)).foregroundStyle(Color.csGreen).frame(width: 24)
                VStack(alignment: .leading, spacing: 6) {
                    Text("Chỉ gửi các số bạn đang chặn. Không gửi tên, số điện thoại hay danh bạ của bạn.")
                    Text("Kèm mã ẩn danh App Attest của Apple (khoá ngẫu nhiên mỗi lần cài app, không gắn với tên, số máy hay Apple ID) để máy chủ đếm máy thật, loại bản gửi giả.")
                }
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }
            .csCard(padding: 14)

            if let error {
                Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
            }
        } footer: {
            Button(isSending ? "Đang gửi…" : "Gửi lên để duyệt") { Task { await send() } }
                .buttonStyle(LargeButtonStyle())
                .disabled(isSending || !canSend)
                .opacity(canSend ? 1 : 0.5)
        }
        .onAppear {
            if !didInit {
                selected = Set(items.map(\.id))
                if Demo.isEnabled, Demo.route == "share", name.isEmpty {
                    name = L("Bảo hiểm")
                    tags = [.insurance]
                }
                didInit = true
            }
        }
        .alert("Đã gửi", isPresented: $sent) {
            Button("Xong") { router.pop() }
        } message: {
            Text("Cảm ơn bạn. Danh sách sẽ hiện cho mọi người sau khi được duyệt.")
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func send() async {
        guard canSend else { return }
        isSending = true
        error = nil
        defer { isSending = false }
        let submission = CommunitySubmission(
            name: trimmedName,
            countryCode: country.code,
            patterns: chosen.map(\.raw),
            appVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0",
            tags: CommunityTag.allCases.filter(tags.contains).map(\.rawValue),
            origins: Dictionary(chosen.map { ($0.raw, SubmissionOrigin($0.source)) }, uniquingKeysWith: { first, _ in first })
        )
        do {
            try await CommunityAPI.shared.submit(submission)
            sent = true
        } catch {
            self.error = error.localizedDescription
        }
    }
}
