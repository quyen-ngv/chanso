import SwiftUI

struct AddBlockView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var isPattern = true
    @State private var raw = ""
    @State private var error: String?

    private var country: Country { store.country }

    enum HintTone { case normal, warning, blocked }

    /// Ngưỡng cảnh báo "dãy rộng": từ 100.000 số trở lên gợi ý thu hẹp.
    private static let wideThreshold = 100_000

    private var hint: (title: String, detail: String, tone: HintTone) {
        let s = BlockPattern.normalize(raw)
        guard !s.isEmpty else {
            return isPattern
                ? (L("Ví dụ: 0241 234 xxx"), L("Chặn mọi số bắt đầu bằng 0241 234, tổng 1.000 số."), .normal)
                : (L("Ví dụ: 0111 123 456"), L("Chặn đúng một số."), .normal)
        }
        if let e = BlockPattern.validate(s, country: country) {
            switch e {
            case .badLength(let allowed):
                return (L("Gõ tiếp cho đủ số"), L("Số thường dài \(allowed.lowerBound) đến \(allowed.upperBound) chữ số."), .normal)
            case .tooManyWildcards:
                return (L("Nhiều x quá"), L("Nhiều nhất 7 chữ x. Hãy gõ thêm số đầu."), .blocked)
            default:
                return (L("Chỉ gõ chữ số và x"), "", .blocked)
            }
        }
        let p = BlockPattern(raw: s, countryCode: country.code)
        guard p.isPattern else {
            return (L("Sẽ chặn đúng số này"), L("Cuộc gọi từ \(p.display) sẽ không đổ chuông."), .normal)
        }
        let count = p.expandedCount
        let total = store.totalCount + count
        if total > BlockPattern.maxTotalNumbers {
            let room = max(0, BlockPattern.maxTotalNumbers - store.totalCount)
            return (L("Quá nhiều: \(count.formatted()) số"),
                    L("iPhone chỉ còn nạp được \(room.formatted()) số. Gõ thêm số đầu, mỗi số đầu giảm 10 lần."), .blocked)
        }
        if case .notEnoughSpace(let needed, let available) = store.spaceError(forTotal: total) {
            return (L("Không đủ dung lượng trống"),
                    L("Cần khoảng \(needed.formatted(.byteCount(style: .file))), iPhone còn \(available.formatted(.byteCount(style: .file))). Hãy dọn bớt máy hoặc gõ thêm số đầu."), .blocked)
        }
        if count >= Self.wideThreshold {
            return (L("Dãy rộng: \(count.formatted()) số, dễ chặn nhầm"),
                    L("Gõ thêm 1 số đầu để còn \((count / 10).formatted()) số."), .warning)
        }
        return (L("Sẽ chặn mọi số bắt đầu bằng \(p.displayPrefix)"), L("Tổng cộng \(count.formatted()) số."), .normal)
    }

    private var isValid: Bool {
        let s = BlockPattern.normalize(raw)
        return !s.isEmpty && BlockPattern.validate(s, country: country) == nil && hint.tone != .blocked
    }

    var body: some View {
        ScreenScaffold {
            BackLink(title: L("Trang chính")) { router.pop() }
            ScreenTitle(text: L("Chặn số mới"))

            segmented

            Text(isPattern ? "Gõ số đầu, số bất kỳ thì gõ **x**" : "Gõ đủ số điện thoại")
                .font(CSFont.body).foregroundStyle(Color.csTextSecondary)

            inputField

            // Ô gợi ý luôn chiếm chỗ cố định để bàn phím không nhảy.
            Group {
                if let error {
                    Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed).lineLimit(2)
                        .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
                        .frame(maxWidth: .infinity, minHeight: 84, alignment: .leading)
                        .background(Color.csRedTint).clipShape(RoundedRectangle(cornerRadius: 16))
                } else {
                    let h = hint
                    let titleColor: Color = h.tone == .blocked ? .csRed : h.tone == .warning ? .csOrangeText : .csBlue
                    let background: Color = h.tone == .blocked ? .csRedTint : h.tone == .warning ? .csOrangeTint : .csBlueTint
                    VStack(alignment: .leading, spacing: 4) {
                        Text(h.title).font(CSFont.bodySemibold).foregroundStyle(titleColor).lineLimit(1).minimumScaleFactor(0.8)
                        Text(h.detail).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).lineLimit(2).minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
                    .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
                    .background(background)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                }
            }
            .animation(nil, value: raw)

            Keypad(allowX: isPattern) { key in
                error = nil
                switch key {
                case .digit(let d): if raw.count < 16 { raw.append(d) }
                case .x: if raw.count < 16 { raw.append("x") }
                case .delete: if !raw.isEmpty { raw.removeLast() }
                }
            }
        } footer: {
            Button(isPattern ? "Chặn dãy số này" : "Chặn số này") { submit() }
                .buttonStyle(LargeButtonStyle())
                .disabled(!isValid)
                .opacity(isValid ? 1 : 0.5)
        }
        .toolbar(.hidden, for: .navigationBar)
        .onAppear { if Demo.isEnabled, Demo.route == "addBlock", raw.isEmpty { raw = "0241234xxx" } }
    }

    private var segmented: some View {
        HStack(spacing: 4) {
            segment("Một số", selected: !isPattern) { isPattern = false; raw = raw.replacingOccurrences(of: "x", with: "") }
            segment("Dãy số", selected: isPattern) { isPattern = true }
        }
        .padding(4)
        .frame(height: 52)
        .background(Color.csLine)
        .clipShape(RoundedRectangle(cornerRadius: CSRadius.mediumButton))
    }

    private func segment(_ title: LocalizedStringKey, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(selected ? CSFont.size(20, .bold) : CSFont.bodySemibold)
                .lineLimit(1)
                .foregroundStyle(selected ? Color.csBlue : Color.csText)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(selected ? Color.csCard : Color.csLine)
                .clipShape(RoundedRectangle(cornerRadius: 11))
                .shadow(color: selected ? .black.opacity(0.12) : .clear, radius: 2, y: 1)
                .contentShape(Rectangle())   // ấn vào chỗ trống của ô cũng chuyển được
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private var inputField: some View {
        HStack {
            Text(raw.isEmpty ? (isPattern ? "0241 234 xxx" : "0111 123 456") : country.format(raw))
                .font(CSFont.size(30, .bold))
                .monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.6)
                .foregroundStyle(raw.isEmpty ? Color.csSwitchOff : Color.csText)
            Spacer()
        }
        .padding(.horizontal, 20)
        .frame(height: 64)
        .background(Color.csCard)
        .overlay(RoundedRectangle(cornerRadius: CSRadius.input).stroke(raw.isEmpty ? Color.csSwitchOff : Color.csBlue, lineWidth: 2))
        .clipShape(RoundedRectangle(cornerRadius: CSRadius.input))
        .accessibilityLabel(Text("Số đang gõ"))
        .accessibilityValue(Text(raw.isEmpty ? "trống" : country.format(raw)))
    }

    private func submit() {
        do {
            let p = try store.add(raw: raw)
            let summary: String
            if p.isPattern {
                summary = L("\(p.expandedCount.formatted()) số bắt đầu bằng \(p.displayPrefix)")
            } else {
                summary = L("Số \(p.display)")
            }
            raw = ""
            router.push(.reload(ReloadJob(summary: summary)))
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Bàn phím số có phím x, theo bảng quy tắc: phím 52, bo 12, chữ 26/500.
struct Keypad: View {
    enum Key { case digit(Character), x, delete }
    var allowX: Bool
    var onKey: (Key) -> Void

    private let rows: [[String]] = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["x", "0", "⌫"]]

    var body: some View {
        VStack(spacing: 8) {
            ForEach(rows, id: \.self) { row in
                HStack(spacing: 8) {
                    ForEach(row, id: \.self) { k in key(k) }
                }
            }
        }
    }

    @ViewBuilder
    private func key(_ k: String) -> some View {
        if k == "⌫" {
            Button { onKey(.delete) } label: {
                Image(systemName: "delete.left").font(.system(size: 26, weight: .medium)).foregroundStyle(Color.csText)
                    .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
                    .background(Color.csLine).clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("Xoá một số"))
        } else if k == "x" {
            Button { onKey(.x) } label: {
                Text("x").font(CSFont.size(26, .bold)).foregroundStyle(allowX ? Color.csBlue : Color.csChevron)
                    .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
                    .background(allowX ? Color.csKeyX : Color.csLine).clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            }
            .buttonStyle(.plain)
            .disabled(!allowX)
            .accessibilityLabel(Text("Số bất kỳ"))
        } else {
            Button { onKey(.digit(k.first!)) } label: {
                Text(k).font(CSFont.size(26, .medium)).foregroundStyle(Color.csText)
                    .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
                    .background(Color.csCard).clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            }
            .buttonStyle(.plain)
        }
    }
}
