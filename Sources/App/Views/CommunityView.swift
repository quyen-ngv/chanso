import SwiftUI

struct CommunityView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var lists: [CommunityListSummary] = []
    @State private var isLoading = false
    @State private var error: String?
    @State private var busyID: String?
    /// Lọc theo nhóm (trên máy); nil = Tất cả.
    @State private var filter: CommunityTag?

    private var country: Country { store.country }
    /// Chỉ hiện các nhóm có trong danh sách đang tải về; máy chủ cũ không có tag thì ẩn cả hàng lọc.
    private var availableTags: [CommunityTag] { CommunityTag.allCases.filter { tag in lists.contains { $0.tags.contains(tag) } } }
    private func matches(_ tags: [CommunityTag]) -> Bool { filter.map(tags.contains) ?? true }
    private var shownInstalled: [InstalledCommunityList] {
        store.communityLists.filter { installed in matches(lists.first { $0.id == installed.id }?.tags ?? []) }
    }
    private var shownAvailable: [CommunityListSummary] {
        lists.filter { store.installedList(id: $0.id) == nil && matches($0.tags) }
    }

    var body: some View {
        ScreenScaffold {
            BackLink(title: L("Trang chính")) { router.pop() }
            ScreenTitle(text: L("Danh sách cộng đồng"))
            HStack(spacing: 12) {
                Text("Người dùng khác chia sẻ, đã được duyệt.").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                Spacer(minLength: 0)
                Button { router.push(.countryPicker) } label: {
                    HStack(spacing: 6) {
                        Text(country.localizedName)
                        Image(systemName: "chevron.down").font(.system(size: 16, weight: .semibold))
                    }
                }
                .buttonStyle(SmallButtonStyle(tone: .blueTint))
                .accessibilityLabel(Text("Đổi quốc gia, hiện là \(country.localizedName)"))
            }

            if !availableTags.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        TagChip(title: L("Tất cả"), isOn: filter == nil) { filter = nil }
                        ForEach(availableTags) { tag in
                            TagChip(title: tag.label, symbol: tag.symbol, isOn: filter == tag) { filter = filter == tag ? nil : tag }
                        }
                    }
                    .padding(.horizontal, CSSpacing.screenPadding)
                    .padding(.vertical, 2)
                }
                .padding(.horizontal, -CSSpacing.screenPadding)
            }

            if isLoading && lists.isEmpty {
                HStack(spacing: 14) {
                    ProgressView().tint(.csBlue)
                    Text("Đang tải danh sách…").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                }
                .csCard()
            }

            if let error {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Chưa tải được").font(CSFont.subheading).foregroundStyle(Color.csRed)
                    Text(error).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    Button("Thử lại") { Task { await load() } }.buttonStyle(MediumButtonStyle(tone: .blue))
                }
                .csCard(border: .csRed)
            }

            // Danh sách đã cài luôn hiện trước, kể cả khi không có mạng.
            ForEach(shownInstalled) { installed in
                installedCard(installed, remote: lists.first { $0.id == installed.id })
            }
            ForEach(shownAvailable) { summary in
                availableCard(summary)
            }

            if let filter, shownInstalled.isEmpty, shownAvailable.isEmpty, !lists.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Chưa có danh sách nhóm \(filter.label)").font(CSFont.subheading)
                    Button("Xem tất cả") { self.filter = nil }.buttonStyle(TextLinkStyle())
                }
                .csCard()
            }

            if !isLoading && error == nil && lists.isEmpty && store.communityLists.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Chưa có danh sách cho \(country.localizedName)").font(CSFont.subheading)
                    Text("Bạn có thể là người đầu tiên chia sẻ.").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                }
                .csCard()
            }
        } footer: {
            Button {
                router.push(.share)
            } label: {
                HStack(spacing: 10) {
                    Image(systemName: "square.and.arrow.up").font(.system(size: 24, weight: .semibold))
                    Text("Chia sẻ danh sách của tôi")
                }
            }
            .buttonStyle(LargeButtonStyle(tone: .outline))
        }
        .task(id: country.code) { await load() }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func installedCard(_ installed: InstalledCommunityList, remote: CommunityListSummary?) -> some View {
        let hasUpdate = (remote?.version ?? installed.version) > installed.version
        return VStack(alignment: .leading, spacing: 10) {
            Button {
                router.push(.communityDetail(remote ?? CommunityListSummary(id: installed.id, name: installed.name, countryCode: installed.countryCode, patternCount: installed.patterns.count, numberCount: 0, userCount: 0, version: installed.version, updatedAt: installed.updatedAt)))
            } label: {
                HStack(spacing: 12) {
                    Text(installed.name).font(CSFont.subheading).foregroundStyle(Color.csText).lineLimit(1)
                    ChevronIcon()
                    Spacer()
                    CSBadge(text: L("Đang dùng"), tone: .green)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Text(hasUpdate
                 ? "\(installed.patterns.count) dãy số · có bản mới"
                 : "\(installed.patterns.count) dãy số · cập nhật \(installed.updatedAt.formatted(date: .numeric, time: .omitted))")
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).monospacedDigit()
            if let remote { TagLabels(tags: remote.tags) }
            HStack(spacing: 10) {
                if hasUpdate {
                    Button {
                        Task { await install(id: installed.id) }
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: "arrow.clockwise").font(.system(size: 20, weight: .semibold))
                            Text("Cập nhật")
                        }
                    }
                    .buttonStyle(MediumButtonStyle(tone: .blue))
                    .disabled(busyID == installed.id)
                    Button("Gỡ") { store.removeCommunity(id: installed.id) }
                        .buttonStyle(MediumButtonStyle(tone: .redTint)).frame(width: 110)
                } else {
                    Button("Gỡ") { store.removeCommunity(id: installed.id) }
                        .buttonStyle(MediumButtonStyle(tone: .redTint))
                }
            }
        }
        .csCard(padding: 18)
    }

    private func availableCard(_ s: CommunityListSummary) -> some View {
        let tooBig = store.totalCount + s.numberCount > BlockPattern.maxTotalNumbers
        return VStack(alignment: .leading, spacing: 10) {
            Button { router.push(.communityDetail(s)) } label: {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 12) {
                        Text(s.name).font(CSFont.subheading).foregroundStyle(Color.csText).lineLimit(1)
                        ChevronIcon()
                        Spacer()
                    }
                    Text("\(s.patternCount) dãy số · \(s.numberCount.formatted()) số · \(s.userCount.formatted()) người dùng")
                        .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).monospacedDigit().lineLimit(1)
                    VerificationLine(stats: s.stats)
                    TagLabels(tags: s.tags)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if tooBig {
                Text("Quá lớn: cộng với số đang chặn sẽ vượt \(BlockPattern.maxTotalNumbers.formatted()) số iPhone nạp được.")
                    .font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
            }
            Button(busyID == s.id ? "Đang tải…" : tooBig ? "Không tải được" : "Tải về và dùng") { Task { await install(id: s.id) } }
                .buttonStyle(MediumButtonStyle(tone: tooBig ? .gray : .blue))
                .disabled(busyID != nil || tooBig)
        }
        .csCard(padding: 18)
    }

    private func load() async {
        isLoading = true
        error = nil
        defer { isLoading = false }
        if Demo.isEnabled { lists = Demo.communitySummaries; return }
        do {
            lists = try await CommunityAPI.shared.lists(country: country.code)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func install(id: String) async {
        busyID = id
        defer { busyID = nil }
        do {
            let detail = try await CommunityAPI.shared.list(id: id)
            let valid = detail.patterns.filter { BlockPattern.validate($0, country: country) == nil }
            let list = InstalledCommunityList(id: detail.id, name: detail.name, countryCode: detail.countryCode,
                                              version: detail.version, patterns: valid.map(BlockPattern.normalize),
                                              updatedAt: detail.updatedAt)
            try store.install(list: list)
            router.push(.reload(ReloadJob(summary: L("Danh sách \(detail.name)"))))
        } catch {
            self.error = error.localizedDescription
        }
    }
}
