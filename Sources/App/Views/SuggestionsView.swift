import SwiftUI

struct SuggestionsView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    var numbers: [OCRNumber]

    @State private var pending: [Suggestion] = []
    @State private var blocked: [Suggestion] = []
    @State private var dismissed: Set<String> = []
    @State private var error: String?
    @State private var covered: [CoveredGroup] = []
    /// Số chỉ gọi 1 lần, không thuộc nhóm gợi ý nào và chưa bị chặn — để người dùng tự tích chọn.
    @State private var singles: [OCRNumber] = []
    @State private var selectedSingles: Set<String> = []
    @State private var blockedSinglesCount = 0

    /// Số trong ảnh đã nằm trong danh sách chặn, gom theo dãy đang chặn chúng.
    struct CoveredGroup: Identifiable {
        var id: String { raw }
        var raw: String
        var source: String
        var count: Int
    }

    private var coveredCount: Int { covered.reduce(0) { $0 + $1.count } }

    private var country: Country { store.country }

    var body: some View {
        ScreenScaffold {
            BackLink(title: L("Quay lại")) { router.pop() }
            if pending.isEmpty && blocked.isEmpty && !covered.isEmpty {
                ScreenTitle(text: L("Đã chặn sẵn"))
                VStack(alignment: .leading, spacing: 12) {
                    Text("\(coveredCount)/\(numbers.count) số trong ảnh đã nằm trong danh sách chặn của bạn.")
                        .font(CSFont.body).foregroundStyle(Color.csText)
                    coveredRows
                    if coveredCount < numbers.count {
                        Text("Các số còn lại chưa gọi từ 2 lần hay cùng kiểu số.")
                            .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    }
                }
                .csCard()
            } else if pending.isEmpty && blocked.isEmpty {
                ScreenTitle(text: L("Không thấy số lặp lại"))
                VStack(alignment: .leading, spacing: 8) {
                    Text("Đọc được \(numbers.count) số, nhưng chưa số nào gọi từ 2 lần hay cùng kiểu số.")
                        .font(CSFont.body).foregroundStyle(Color.csText)
                    if singles.isEmpty {
                        Text("Bạn vẫn có thể chặn tay từng số ở Trang chính → Chặn một số.")
                            .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    }
                }
                .csCard()
            } else {
                ScreenTitle(text: L("\(pending.count + blocked.count) nhóm gọi lặp lại"))
                ForEach(blocked) { s in card(s, done: true) }
                ForEach(pending) { s in card(s, done: false) }
                if !covered.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("\(coveredCount) số khác trong ảnh đã được chặn sẵn.")
                            .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                        coveredRows
                    }
                    .csCard(padding: 18)
                }
            }
            if !singles.isEmpty {
                singlesCard
            }
            if let error {
                Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
            }
        } footer: {
            if !pending.isEmpty {
                Button(blockAllTitle) { blockAll() }
                    .buttonStyle(LargeButtonStyle())
            } else if blocked.isEmpty && !selectedSingles.isEmpty {
                Button(selectedSingles.count == 1 ? "Chặn số đã chọn" : "Chặn \(selectedSingles.count) số đã chọn") { blockAll() }
                    .buttonStyle(LargeButtonStyle())
            } else if blocked.isEmpty {
                Button("Về trang chính") { router.popToRoot() }.buttonStyle(LargeButtonStyle())
            } else {
                Button("Đưa vào iPhone") { blockAll() }.buttonStyle(LargeButtonStyle())
            }
        }
        .onAppear {
            if pending.isEmpty && blocked.isEmpty {
                pending = SuggestionEngine.suggest(from: numbers, country: country, isBlocked: store.isBlocked(typed:))
                covered = findCovered()
                let grouped = Set(pending.flatMap(\.members))
                singles = numbers
                    .filter { $0.count < 2 && !grouped.contains($0.typed) && !store.isBlocked(typed: $0.typed) }
                    .sorted { $0.typed < $1.typed }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func card(_ s: Suggestion, done: Bool) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(s.display(country: country)).font(CSFont.heading).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                Spacer()
                if done {
                    CSBadge(text: L("Đã chặn"), tone: .green)
                } else {
                    CSBadge(text: L("Gọi \(s.totalCalls) lần"), tone: s.totalCalls >= 3 ? .red : .orange)
                }
            }
            Text(description(s)).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).lineLimit(2)
            if !done {
                HStack(spacing: 10) {
                    Button("Chặn") { block(s) }.buttonStyle(MediumButtonStyle(tone: .green)).frame(maxWidth: .infinity)
                    Button("Bỏ qua") { skip(s) }.buttonStyle(MediumButtonStyle(tone: .gray)).frame(width: 110)
                }
            }
        }
        .csCard(padding: 18)
    }

    /// Nút chặn khi còn nhóm gợi ý: nói rõ cả số gọi 1 lần đã tích sẽ bị chặn cùng.
    private var blockAllTitle: String {
        switch (pending.count, selectedSingles.count) {
        case (1, 0): return L("Chặn nhóm này")
        case (let g, 0): return L("Chặn cả \(g) nhóm")
        case (let g, let n): return L("Chặn \(g) nhóm và \(n) số")
        }
    }

    private var singlesCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text("\(singles.count) số chỉ gọi 1 lần. Muốn chặn số nào thì tích chọn.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                Spacer(minLength: 8)
                let allOn = selectedSingles.count == singles.count
                Button(allOn ? "Bỏ chọn tất cả" : "Chọn tất cả") {
                    selectedSingles = allOn ? [] : Set(singles.map(\.typed))
                }
                .font(CSFont.secondarySemibold).foregroundStyle(Color.csBlue)
            }
            ForEach(singles) { n in
                let on = selectedSingles.contains(n.typed)
                Button {
                    if on { selectedSingles.remove(n.typed) } else { selectedSingles.insert(n.typed) }
                } label: {
                    HStack(spacing: 14) {
                        Image(systemName: on ? "checkmark.circle.fill" : "circle")
                            .font(.system(size: 28, weight: .regular))
                            .foregroundStyle(on ? Color.csBlue : Color.csSwitchOff)
                            .frame(width: 30)
                        Text(country.format(n.typed)).font(CSFont.subheading).foregroundStyle(Color.csText)
                            .monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                        Spacer(minLength: 0)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .csCard(padding: 18)
    }

    private var coveredRows: some View {
        ForEach(covered) { g in
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(country.format(g.raw)).font(CSFont.subheading).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                    Text(g.source).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).lineLimit(1)
                }
                Spacer()
                CSBadge(text: g.count == 1 ? L("1 số") : L("\(g.count) số"), tone: .green)
            }
        }
    }

    private func findCovered() -> [CoveredGroup] {
        let all = store.data.allPatterns
        var groups: [String: CoveredGroup] = [:]
        for n in numbers {
            guard let p = all.first(where: { $0.matches(typed: n.typed) }) else { continue }
            groups[p.raw, default: CoveredGroup(raw: p.raw, source: sourceName(p), count: 0)].count += 1
        }
        return groups.values.sorted { $0.count != $1.count ? $0.count > $1.count : $0.raw < $1.raw }
    }

    private func sourceName(_ p: BlockPattern) -> String {
        if case .community(let id) = p.source, let list = store.data.communityLists.first(where: { $0.id == id }) {
            return L("Danh sách \(list.name)")
        }
        return L("Bạn tự thêm")
    }

    private func description(_ s: Suggestion) -> String {
        switch s.kind {
        case .exact: return L("Cùng một số gọi \(s.totalCalls) lần")
        case .prefix:
            let prefix = BlockPattern(raw: s.raw, countryCode: country.code).displayPrefix
            return L("\(s.members.count) số khác nhau cùng đầu \(prefix)")
        case .shape:
            let total = BlockPattern(raw: s.raw, countryCode: country.code).expandedCount
            return L("\(s.members.count) số khác nhau cùng kiểu, sẽ chặn \(total.formatted()) số")
        }
    }

    private func block(_ s: Suggestion) {
        do {
            try store.add(raw: s.raw, source: .suggestion)
            pending.removeAll { $0.id == s.id }
            blocked.append(s)
            error = nil
        } catch BlockStore.StoreError.duplicate {
            pending.removeAll { $0.id == s.id }
            blocked.append(s)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func skip(_ s: Suggestion) {
        pending.removeAll { $0.id == s.id }
        dismissed.insert(s.id)
    }

    private func blockAll() {
        for s in pending { block(s) }
        guard pending.isEmpty, blockSelectedSingles() else { return }
        finish()
    }

    /// Chặn các số gọi 1 lần đã tích; trả về false nếu có lỗi để giữ người dùng ở lại màn này.
    private func blockSelectedSingles() -> Bool {
        for n in singles where selectedSingles.contains(n.typed) {
            do {
                try store.add(raw: n.typed, source: .suggestion)
            } catch BlockStore.StoreError.duplicate {
                // Đã có sẵn thì coi như đã chặn.
            } catch {
                self.error = error.localizedDescription
                return false
            }
            selectedSingles.remove(n.typed)
            singles.removeAll { $0.typed == n.typed }
            blockedSinglesCount += 1
        }
        return true
    }

    private func finish() {
        let groups = blocked.count
        let summary: String
        switch (groups, blockedSinglesCount) {
        case (_, 0): summary = L("\(groups) nhóm số làm phiền")
        case (0, let n): summary = L("\(n) số làm phiền")
        case (_, let n): summary = L("\(groups) nhóm và \(n) số làm phiền")
        }
        router.push(.reload(ReloadJob(summary: summary)))
    }
}
