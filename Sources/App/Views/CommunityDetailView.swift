import SwiftUI

/// Chi tiết một danh sách cộng đồng: các dãy số bên trong, rồi tải về hoặc cập nhật / gỡ.
struct CommunityDetailView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    var summary: CommunityListSummary

    @State private var patterns: [String]?
    /// Bản tải về để xem (tag, nguồn, số liệu xác minh); nil khi chưa tải hoặc không có mạng.
    @State private var detail: CommunityListDetail?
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
    /// Lỗi thiếu dung lượng trống nếu tải danh sách này (tính cả khi cập nhật danh sách đang dùng).
    private var spaceError: String? {
        guard let patterns else { return nil }
        let list = InstalledCommunityList(id: summary.id, name: summary.name, countryCode: country.code,
                                          version: summary.version, patterns: patterns, updatedAt: Date())
        return store.spaceError(forTotal: store.totalCount(ifInstalling: list))?.localizedDescription
    }
    private var blocked: Bool { tooBig || spaceError != nil }
    private var tags: [CommunityTag] { detail?.tags ?? summary.tags }
    private var stats: CommunityStats { detail?.stats ?? summary.stats }
    private var sources: [CommunitySource] { (detail?.sources ?? []).filter { $0.link != nil } }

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
            if !tags.isEmpty || !stats.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    TagLabels(tags: tags, background: .csCard)
                    VerificationLine(stats: stats)
                }
            }

            if !sources.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    SectionHeader(text: L("Nguồn trên internet · \(sources.count)"))
                    VStack(spacing: 0) {
                        ForEach(Array(sources.enumerated()), id: \.offset) { index, source in
                            if let url = source.link {
                                Link(destination: url) {
                                    HStack(spacing: 12) {
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(source.title.isEmpty ? source.host : source.title)
                                                .font(CSFont.bodySemibold).foregroundStyle(Color.csBlue).lineLimit(2)
                                                .multilineTextAlignment(.leading)
                                            Text(source.host).font(CSFont.small).foregroundStyle(Color.csTextSecondary).lineLimit(1)
                                        }
                                        Spacer(minLength: 0)
                                        Image(systemName: "arrow.up.right.square").font(.system(size: 20, weight: .semibold))
                                            .foregroundStyle(Color.csBlue)
                                    }
                                    .padding(EdgeInsets(top: 14, leading: 20, bottom: 14, trailing: 20))
                                    .frame(minHeight: 64)
                                    .contentShape(Rectangle())
                                }
                                .accessibilityHint(Text("Mở trong Safari"))
                            }
                            if index < sources.count - 1 { Divider().overlay(Color.csLine) }
                        }
                    }
                    .csCard(padding: 0)
                }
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
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text(p.display).font(CSFont.subheading).monospacedDigit().lineLimit(1)
                                    Spacer()
                                    Text("\(p.expandedCount.formatted()) số").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).monospacedDigit()
                                }
                                if let stat = detail?.patternStats[p.raw] {
                                    VerificationLine(stats: stat, font: CSFont.small, iconSize: 13)
                                }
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
                } else if let spaceError {
                    Text(spaceError).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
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
                Button(isBusy ? "Đang tải…" : blocked ? "Không tải được" : "Tải về và dùng") { Task { await install() } }
                    .buttonStyle(LargeButtonStyle(tone: blocked ? .gray : .blue))
                    .disabled(isBusy || blocked || patterns == nil)
            }
        }
        .task { await load() }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func load() async {
        error = nil
        if Demo.isEnabled {
            detail = Demo.communityDetails[summary.id]
            patterns = detail?.patterns ?? installed?.patterns ?? []
            return
        }
        do {
            let detail = try await CommunityAPI.shared.list(id: summary.id, preview: true)
            self.detail = detail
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
