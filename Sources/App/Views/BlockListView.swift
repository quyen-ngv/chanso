import SwiftUI

struct BlockListView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var toRemove: BlockPattern?
    @State private var listToRemove: InstalledCommunityList?

    var body: some View {
        TabScreen {
            ScreenTitle(text: String(localized: "Danh sách chặn"))

            if store.isDirty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Có thay đổi chưa đưa vào iPhone").font(CSFont.bodySemibold).foregroundStyle(Color.csBlue)
                    Button("Đưa vào iPhone ngay") {
                        router.push(.reload(ReloadJob(summary: String(localized: "Danh sách chặn mới nhất"))))
                    }
                    .buttonStyle(MediumButtonStyle(tone: .blue))
                }
                .csHintBox()
            }

            if store.data.patterns.isEmpty && store.communityLists.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Chưa chặn số nào").font(CSFont.subheading)
                    Text("Bấm Chặn số mới bên dưới, hoặc về Trang chính để tìm số làm phiền từ ảnh.")
                        .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                }
                .csCard()
            }

            if !store.patterns.isEmpty {
                section(String(localized: "Dãy số · \(store.patterns.count)"), store.patterns) { p in
                    String(localized: "\(p.expandedCount.formatted()) số")
                }
            }
            if !store.singleNumbers.isEmpty {
                section(String(localized: "Số cụ thể · \(store.singleNumbers.count)"), store.singleNumbers) { _ in nil }
            }
            if !store.communityLists.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    SectionHeader(text: String(localized: "Danh sách cộng đồng · \(store.communityLists.count)"))
                    VStack(spacing: 0) {
                        ForEach(store.communityLists) { list in
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(list.name).font(CSFont.subheading).lineLimit(1)
                                    Text("\(list.patterns.count) dãy số").font(CSFont.small).foregroundStyle(Color.csTextSecondary)
                                }
                                Spacer()
                                Button("Gỡ") { listToRemove = list }.buttonStyle(SmallButtonStyle(tone: .redTint))
                            }
                            .padding(EdgeInsets(top: 14, leading: 20, bottom: 14, trailing: 16))
                            if list.id != store.communityLists.last?.id { Divider().overlay(Color.csLine) }
                        }
                    }
                    .csCard(padding: 0)
                }
            }

            Button("Chặn số mới") { router.push(.addBlock) }
                .buttonStyle(LargeButtonStyle())
                .padding(.top, 8)
        }
        .confirmationDialog(
            toRemove.map { String(localized: "Bỏ chặn \($0.display)?") } ?? "",
            isPresented: Binding(get: { toRemove != nil }, set: { if !$0 { toRemove = nil } }),
            titleVisibility: .visible
        ) {
            Button("Bỏ chặn", role: .destructive) {
                if let p = toRemove { store.remove(id: p.id) }
                toRemove = nil
            }
            Button("Giữ nguyên", role: .cancel) { toRemove = nil }
        } message: {
            Text("Các số này sẽ gọi được đến bạn sau khi bạn đưa thay đổi vào iPhone.")
        }
        .confirmationDialog(
            listToRemove.map { String(localized: "Gỡ danh sách \($0.name)?") } ?? "",
            isPresented: Binding(get: { listToRemove != nil }, set: { if !$0 { listToRemove = nil } }),
            titleVisibility: .visible
        ) {
            Button("Gỡ", role: .destructive) {
                if let l = listToRemove { store.removeCommunity(id: l.id) }
                listToRemove = nil
            }
            Button("Giữ nguyên", role: .cancel) { listToRemove = nil }
        }
    }

    private func section(_ title: String, _ items: [BlockPattern], subtitle: @escaping (BlockPattern) -> String?) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeader(text: title)
            VStack(spacing: 0) {
                ForEach(items) { p in
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.display).font(CSFont.subheading).monospacedDigit().lineLimit(1)
                            if let s = subtitle(p) {
                                Text(s).font(CSFont.small).foregroundStyle(Color.csTextSecondary)
                            }
                        }
                        Spacer()
                        Button("Bỏ chặn") { toRemove = p }.buttonStyle(SmallButtonStyle(tone: .redTint))
                    }
                    .padding(EdgeInsets(top: 14, leading: 20, bottom: 14, trailing: 16))
                    if p.id != items.last?.id { Divider().overlay(Color.csLine) }
                }
            }
            .csCard(padding: 0)
        }
    }
}
