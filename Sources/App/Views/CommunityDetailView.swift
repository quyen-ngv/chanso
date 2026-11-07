import SwiftUI

/// Chi tiết một danh sách cộng đồng: các dãy số bên trong, rồi tải về hoặc cập nhật / gỡ.
struct CommunityDetailView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    var summary: CommunityListSummary

    @State private var patterns: [String]?
    @State private var error: String?
    @State private var isBusy = false

    private var country: Country { Country.byCode(summary.countryCode) ?? store.country }
    private var installed: InstalledCommunityList? { store.installedList(id: summary.id) }
    private var expandedTotal: Int {
        (patterns ?? []).reduce(0) { $0 + BlockPattern(raw: $1, countryCode: country.code).expandedCount }
    }
    private var tooBig: Bool {
        guard patterns != nil, installed == nil else { return false }
        return store.totalCount + expandedTotal > BlockPattern.maxTotalNumbers
    }

    var body: some View {
        ScreenScaffold {
            BackLink(title: L("Cộng đồng")) { router.pop() }
            ScreenTitle(text: summary.name)
            HStack(spacing: 12) {
                Text("\(summary.patternCount) dãy số · \(summary.userCount.formatted()) người dùng")
                    .font(CSFont.body).foregroundStyle(Color.csTextSecondary).monospacedDigit().lineLimit(1)
                Spacer(minLength: 0)
                if installed != nil { CSBadge(text: L("Đang dùng"), tone: .green) }
            }

            if let error {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Chưa tải được").font(CSFont.subheading).foregroundStyle(Color.csRed)
                    Text(error).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    Button("Thử lại") { Task { await load() } }.buttonStyle(MediumButtonStyle(tone: .blue))
                }
                .csCard(border: .csRed)
            } else if let patterns {
                VStack(alignment: .leading, spacing: 10) {
                    SectionHeader(text: L("Các dãy số sẽ chặn · \(patterns.count)"))
                    VStack(spacing: 0) {
                        ForEach(Array(patterns.enumerated()), id: \.offset) { index, raw in
                            let p = BlockPattern(raw: raw, countryCode: country.code)
                            HStack {
                                Text(p.display).font(CSFont.subheading).monospacedDigit().lineLimit(1)
                                Spacer()
                                Text("\(p.expandedCount.formatted()) số").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).monospacedDigit()
                            }
                            .padding(EdgeInsets(top: 14, leading: 20, bottom: 14, trailing: 20))
                            if index < patterns.count - 1 { Divider().overlay(Color.csLine) }
                        }
                    }
                    .csCard(padding: 0)
                }
                HStack {
                    Text("Tổng cộng").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    Spacer()
                    Text("\(expandedTotal.formatted()) số").font(CSFont.subheading).monospacedDigit()
                }
                .csCard(padding: 16)
                if tooBig {
                    Text("Quá lớn: cộng với số đang chặn sẽ vượt \(BlockPattern.maxTotalNumbers.formatted()) số iPhone nạp được.")
                        .font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
                }
            } else {
                HStack(spacing: 14) {
                    ProgressView().tint(.csBlue)
                    Text("Đang tải nội dung…").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                }
                .csCard()
            }
        } footer: {
            if let installed {
                Button(isBusy ? "Đang tải…" : "Cập nhật danh sách") { Task { await install() } }
                    .buttonStyle(LargeButtonStyle())
                    .disabled(isBusy || patterns == nil)
                Button("Gỡ khỏi máy") {
                    store.removeCommunity(id: installed.id)
                    router.push(.reload(ReloadJob(summary: installed.name, isRemoval: true)))
                }
                .buttonStyle(TextLinkStyle())
            } else {
                Button(isBusy ? "Đang tải…" : tooBig ? "Không tải được" : "Tải về và dùng") { Task { await install() } }
                    .buttonStyle(LargeButtonStyle(tone: tooBig ? .gray : .blue))
                    .disabled(isBusy || tooBig || patterns == nil)
            }
        }
        .task { await load() }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func load() async {
        error = nil
        if Demo.isEnabled { patterns = Demo.communityDetails[summary.id] ?? installed?.patterns ?? []; return }
        do {
            let detail = try await CommunityAPI.shared.list(id: summary.id, preview: true)
            patterns = detail.patterns.filter { BlockPattern.validate($0, country: country) == nil }.map(BlockPattern.normalize)
        } catch {
            if let installed { patterns = installed.patterns } else { self.error = error.localizedDescription }
        }
    }

    private func install() async {
        isBusy = true
        defer { isBusy = false }
        do {
            let detail: CommunityListDetail
            if Demo.isEnabled {
                detail = CommunityListDetail(id: summary.id, name: summary.name, countryCode: summary.countryCode, version: summary.version, patterns: patterns ?? [], updatedAt: Date())
            } else {
                detail = try await CommunityAPI.shared.list(id: summary.id)
            }
            let valid = detail.patterns.filter { BlockPattern.validate($0, country: country) == nil }.map(BlockPattern.normalize)
            let list = InstalledCommunityList(id: detail.id, name: detail.name, countryCode: detail.countryCode,
                                              version: detail.version, patterns: valid, updatedAt: detail.updatedAt)
            try store.install(list: list)
            router.push(.reload(ReloadJob(summary: L("Danh sách \(detail.name)"))))
        } catch {
            self.error = error.localizedDescription
        }
    }
}
